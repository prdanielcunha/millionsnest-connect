import type { WhatsAppMediaUpload } from '../channels/whatsappMedia';
import {normalizeWhatsAppAttachment} from '../channels/normalizeWhatsAppAttachment';
import {inboxQueueAllowed} from './inboxAuthority';
import { createHash } from 'node:crypto';
import type { TelegramReplyChannel } from '../channels/telegram';
import type { InstagramHumanReplyChannel } from '../channels/instagramReply';
import type { WhatsAppProvider } from '../channels/metaWhatsAppProvider';
import type { WhatsAppConnectionRegistry } from '../channels/whatsappConnectionRegistry';
import {
  createMessageEvidenceRef,
  createProviderMessageIndexId,
  type ConnectMessageContentStore,
} from './messageContentStore';
import {
  fingerprintReplyBody,
  type HumanReplyDispatchRecord,
  type HumanReplyDispatchStore,
} from './humanReplyDispatchStore';
import { ConnectThreadCommandService } from './threadService';
import type { ConnectThreadStore } from './threadStore';

export type HumanReplyResult = {
  kind: 'sent' | 'duplicate';
  conversationId: string;
  messageId: string;
  providerMessageId: string;
  deliveryStatus: 'sent';
};

export interface HumanReplyServiceOptions {
  registry?: WhatsAppConnectionRegistry;
  messageStore: ConnectMessageContentStore;
  dispatchStore: HumanReplyDispatchStore;
  threadStore: ConnectThreadStore;
  provider?: WhatsAppProvider;
  instagram?: InstagramHumanReplyChannel;
  telegram?:TelegramReplyChannel;
  now?: () => Date;
  normalizeAttachment?: typeof normalizeWhatsAppAttachment;
}

function safeRequestId(value: string): string {
  const clean = value.trim();
  if (!clean || clean.length > 180 || clean.includes('/') || clean.includes('\\')) {
    throw new Error('HUMAN_REPLY_REQUEST_ID_INVALID');
  }
  return clean;
}

function safeText(value: string): string {
  const clean = value.replace(/\u0000/g, '').trim();
  if (!clean || clean.length > 4096) throw new Error('WHATSAPP_REPLY_TEXT_INVALID');
  return clean;
}

function eventRequestId(requestId: string): string {
  const digest = createHash('sha256').update(requestId).digest('hex').slice(0, 32);
  return `human-reply-${digest}`;
}

function errorCode(error: unknown): string {
  if (!(error instanceof Error) || !error.message) return 'UNKNOWN_PROVIDER_ERROR';
  return error.message.replace(/[^a-zA-Z0-9._:-]/g, '_').slice(0, 180);
}

/**
 * Human Inbox reply orchestration.
 *
 * A durable dispatch record is written before provider I/O. If Meta accepts a
 * message but local persistence cannot complete, the dispatch becomes
 * ambiguous_after_provider_accept and automatic retry is refused. This favors
 * no duplicate external messages over optimistic retry.
 */
export class HumanReplyService {
  private readonly now: () => Date;
  private readonly threadService: ConnectThreadCommandService;

  constructor(private readonly options: HumanReplyServiceOptions) {
    this.now = options.now ?? (() => new Date());
    this.threadService = new ConnectThreadCommandService(options.threadStore, this.now);
  }

  /** Preview is read-only: no dispatch record, WhatsApp call or conversation event. */
  async previewAttachment(input:{organizationId:string;conversationId:string;actorUid:string;queueScope:ReadonlySet<string>|null;file:WhatsAppMediaUpload}):Promise<WhatsAppMediaUpload>{
    const thread=await this.threadService.getThread({organizationId:input.organizationId,conversationId:input.conversationId});
    if(!thread||thread.organizationId!==input.organizationId||!inboxQueueAllowed(input.queueScope,thread.supportContext?.product))throw Error('THREAD_NOT_FOUND');
    if(thread.status==='resolved'||thread.status==='archived')throw Error('THREAD_MUST_REOPEN');
    if(thread.assignedTo?.type!=='user'||thread.assignedTo.ref!==input.actorUid)throw Error('THREAD_CLAIM_REQUIRED');
    if(input.conversationId.startsWith('instagram_'))throw Error('INSTAGRAM_TEXT_ONLY');
    if(input.conversationId.startsWith('telegram_'))throw Error('TELEGRAM_TEXT_ONLY');
    if(input.file.kind==='document')throw Error('WHATSAPP_MEDIA_FORMAT_UNSUPPORTED');
    return (this.options.normalizeAttachment??normalizeWhatsAppAttachment)(input.file);
  }

  async send(input: {
    organizationId: string;
    conversationId: string;
    requestId: string;
    actorUid?:string;
    queueScope?:ReadonlySet<string>|null;
    text?: string;
    replyToMessageId?: string;
    reaction?: string;
    file?: WhatsAppMediaUpload;
  }): Promise<HumanReplyResult> {
    let file = input.file;
    const reacting=input.reaction!==undefined;
    if(reacting && (file || !input.replyToMessageId || !['👍','❤️','😂','😮','😢','🙏',''].includes(input.reaction!))) throw new Error('WHATSAPP_REACTION_INVALID');
    if(file && input.replyToMessageId) throw new Error('WHATSAPP_REPLY_TARGET_INVALID');
    const text = file ? undefined : reacting ? input.reaction : safeText(input.text ?? '');
    const fingerprint = file
      ? createHash('sha256').update(JSON.stringify([file.mime, file.filename])).update(file.bytes).digest('hex')
      : input.replyToMessageId ? fingerprintReplyBody(JSON.stringify([reacting?'reaction':'reply',input.replyToMessageId,text])) : fingerprintReplyBody(text!);
    const requestId = safeRequestId(input.requestId);
    const thread = await this.threadService.getThread({
      organizationId: input.organizationId,
      conversationId: input.conversationId,
    });
    if (!thread) throw new Error('THREAD_NOT_FOUND');
    if (thread.status === 'resolved' || thread.status === 'archived') {
      throw new Error('THREAD_MUST_REOPEN');
    }

    if(input.queueScope!==undefined&&!inboxQueueAllowed(input.queueScope,thread.supportContext?.product))throw Error('THREAD_NOT_FOUND');
    if(input.actorUid&&(thread.assignedTo?.type!=='user'||thread.assignedTo.ref!==input.actorUid))throw Error('THREAD_CLAIM_REQUIRED');
    const messages = await this.options.messageStore.listConversation({
      organizationId: input.organizationId,
      conversationId: input.conversationId,
      limit: 200,
    });
    const channel = input.conversationId.startsWith('instagram_') ? 'instagram' : input.conversationId.startsWith('telegram_')?'telegram':'whatsapp';
    if(channel==='instagram'&&(file||reacting||input.replyToMessageId))throw Error('INSTAGRAM_TEXT_ONLY');
    if(channel==='telegram'&&(file||reacting||input.replyToMessageId))throw Error('TELEGRAM_TEXT_ONLY');
    const latestInbound = [...messages]
      .reverse()
      .find((message) =>
        message.channel === channel &&
        message.organizationId === input.organizationId && message.conversationId === input.conversationId &&
        message.direction === 'inbound' &&
        Boolean(message.senderRef) &&
        Boolean(message.recipientRef));

    if (!latestInbound?.recipientRef) {
      throw new Error(channel.toUpperCase()+'_RECIPIENT_CONTEXT_MISSING');
    }

    const provider=this.options.provider;
    const instagram=this.options.instagram;
    const telegram=this.options.telegram;
    if(channel==='telegram'){
      if(!telegram||telegram.organizationId!==input.organizationId||telegram.botId!==latestInbound.recipientRef)throw Error('TELEGRAM_CONNECTION_NOT_MAPPED');
    }else if(channel==='instagram'){
      if(!instagram||instagram.organizationId!==input.organizationId||instagram.accountId!==latestInbound.recipientRef)throw Error('INSTAGRAM_CONNECTION_NOT_MAPPED');
      const age=+this.now()-Date.parse(latestInbound.occurredAt);
      if(!(age>=0&&age<24*60*60_000))throw Error('INSTAGRAM_REPLY_WINDOW_CLOSED');
    }else{
      const binding=this.options.registry?.resolve(latestInbound.recipientRef);
      if(!provider||!binding||binding.organizationId!==input.organizationId)throw Error('WHATSAPP_CONNECTION_NOT_MAPPED');
    }

    let targetProviderId:string|undefined;
    if(input.replyToMessageId){
      const target=await this.options.messageStore.get({organizationId:input.organizationId,conversationId:input.conversationId,messageId:input.replyToMessageId});
      if(!target || target.organizationId!==input.organizationId || target.conversationId!==input.conversationId || target.channel!=='whatsapp' || target.messageType==='reaction' || target.deliveryStatus==='failed' || target.deliveryStatus==='queued' ||
        (target.direction==='inbound' ? target.senderRef!==latestInbound.senderRef||target.recipientRef!==latestInbound.recipientRef : target.senderRef!==latestInbound.recipientRef||target.recipientRef!==latestInbound.senderRef)) throw new Error('WHATSAPP_REPLY_TARGET_INVALID');
      targetProviderId=target.providerMessageId;
    }
    // Prepare before opening the dispatch: a conversion failure has not sent anything and can be retried with the same request ID. Fingerprint remains tied to the original bytes.
    if(file)file=await (this.options.normalizeAttachment??normalizeWhatsAppAttachment)(file);
    const now = this.now().toISOString();
    const begun = await this.options.dispatchStore.begin({
      organizationId: input.organizationId,
      conversationId: input.conversationId,
      requestId,
      bodyFingerprint: fingerprint,
      now,
    });

    if (begun.kind === 'existing') {
      const existing = begun.record;
      if (existing.status === 'sent' && existing.providerMessageId) {
        return {
          kind: 'duplicate',
          conversationId: input.conversationId,
          messageId: createProviderMessageIndexId(channel, existing.providerMessageId),
          providerMessageId: existing.providerMessageId,
          deliveryStatus: 'sent',
        };
      }
      if (existing.status === 'ambiguous_after_provider_accept') {
        throw new Error('HUMAN_REPLY_REQUIRES_REVIEW');
      }
      if (existing.status === 'dispatching') {
        throw new Error('HUMAN_REPLY_DISPATCH_IN_PROGRESS');
      }
      throw new Error('HUMAN_REPLY_PREVIOUSLY_FAILED');
    }

    const dispatchRecord = begun.record;
    let providerMessageId = '';
    let mediaId: string | undefined;

    try {
      const phoneNumberId = latestInbound.recipientRef;
      const recipientPhone = latestInbound.senderRef;
      if(channel==='telegram'){
        if(!telegram)throw Error('HUMAN_REPLY_NOT_READY');
        providerMessageId=(await telegram.sendText({recipientId:recipientPhone,text:text!})).providerMessageId;
      }else if(channel==='instagram') {
        if(!instagram)throw Error('HUMAN_REPLY_NOT_READY');
        const age=+this.now()-Date.parse(latestInbound.occurredAt);
        if(!(age>=0&&age<24*60*60_000))throw Error('INSTAGRAM_REPLY_WINDOW_CLOSED');
        providerMessageId=(await instagram.sendText({recipientId:recipientPhone,text:text!})).providerMessageId;
      } else if (!provider)throw Error('HUMAN_REPLY_NOT_READY');
      else if (file) {
        if (!provider.uploadMedia || !provider.sendMedia) throw new Error('WHATSAPP_MEDIA_UPLOAD_UNAVAILABLE');
        mediaId = await provider.uploadMedia(phoneNumberId, file);
        const result = await provider.sendMedia({ phoneNumberId, recipientPhone, mediaId, file });
        providerMessageId = result.providerMessageId;
      } else if(reacting) {
        if(!provider.sendReaction||!targetProviderId)throw new Error('WHATSAPP_REACTION_UNAVAILABLE');
        const result=await provider.sendReaction({phoneNumberId,recipientPhone,targetProviderId,emoji:input.reaction!});
        providerMessageId=result.providerMessageId;
      } else {
        const result = await provider.sendText({ phoneNumberId, recipientPhone, text: text!, ...(targetProviderId ? {replyToProviderId:targetProviderId}: {}) });
        providerMessageId = result.providerMessageId;
      }
    } catch (error) {
      await this.safeMarkFailed(dispatchRecord, errorCode(error));
      throw error;
    }

    const messageId = createProviderMessageIndexId(channel, providerMessageId);
    const evidenceRef = createMessageEvidenceRef(channel, providerMessageId);
    const sentAt = this.now().toISOString();

    try {
      await this.options.messageStore.put({
        schemaVersion: 1,
        organizationId: input.organizationId,
        conversationId: input.conversationId,
        messageId,
        channel,
        direction: 'outbound',
        providerMessageId,
        senderRef: latestInbound.recipientRef,
        recipientRef: latestInbound.senderRef,
        messageType: reacting ? 'reaction' : file?.kind ?? 'text',
        body: text,
        ...(input.replyToMessageId ? {replyToMessageId:input.replyToMessageId}: {}),
        ...(file && mediaId ? { media: { id: mediaId, filename: file.filename } } : {}),
        occurredAt: sentAt,
        recordedAt: sentAt,
        deliveryStatus: 'sent',
        deliveryUpdatedAt: sentAt,
        evidenceRef,
      });

      if(!reacting) await this.threadService.recordHumanReplySent({
        requestId: eventRequestId(requestId),
        organizationId: input.organizationId,
        conversationId: input.conversationId,
        evidenceRef,
        occurredAt: new Date(sentAt),
      });

      await this.options.dispatchStore.markSent({
        record: dispatchRecord,
        providerMessageId,
        now: this.now().toISOString(),
      });
    } catch (error) {
      await this.safeMarkAmbiguous(
        dispatchRecord,
        providerMessageId,
        errorCode(error),
      );
      throw new Error('HUMAN_REPLY_ACCEPTED_PERSISTENCE_INCOMPLETE');
    }

    return {
      kind: 'sent',
      conversationId: input.conversationId,
      messageId,
      providerMessageId,
      deliveryStatus: 'sent',
    };
  }

  private async safeMarkFailed(record: HumanReplyDispatchRecord, code: string) {
    try {
      await this.options.dispatchStore.markFailed({
        record,
        errorCode: code,
        now: this.now().toISOString(),
      });
    } catch {
      // Provider did not confirm acceptance. The original provider error wins.
    }
  }

  private async safeMarkAmbiguous(
    record: HumanReplyDispatchRecord,
    providerMessageId: string,
    code: string,
  ) {
    try {
      await this.options.dispatchStore.markAmbiguous({
        record,
        providerMessageId,
        errorCode: code,
        now: this.now().toISOString(),
      });
    } catch {
      // The caller still receives the explicit ambiguous-after-provider error.
    }
  }
}
