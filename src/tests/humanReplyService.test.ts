import {
  HumanReplyService,
} from '../core/inbox/humanReplyService';
import {
  WhatsAppConnectionRegistry,
} from '../core/channels/whatsappConnectionRegistry';
import type {
  WhatsAppProvider,
} from '../core/channels/metaWhatsAppProvider';
import {
  InMemoryConnectThreadStore,
} from '../core/inbox/threadStore';
import {
  ConnectThreadCommandService,
} from '../core/inbox/threadService';
import type {
  ConnectMessageContentRecord,
  ConnectMessageContentStore,
  ConnectMessageDeliveryStatus,
} from '../core/inbox/messageContentStore';
import {
  createProviderMessageIndexId,
  normalizeMessageContentRecord,
} from '../core/inbox/messageContentStore';
import type {
  BeginHumanReplyDispatchResult,
  HumanReplyDispatchRecord,
  HumanReplyDispatchStore,
} from '../core/inbox/humanReplyDispatchStore';
import {
  createHumanReplyDispatchId,
} from '../core/inbox/humanReplyDispatchStore';

let total = 0;
let passed = 0;
function equal(actual: unknown, expected: unknown, message: string) {
  total++;
  if (actual !== expected) throw new Error(`${message}: expected ${String(expected)}, got ${String(actual)}`);
  passed++;
}
async function rejects(fn: () => Promise<unknown>, code: string, message: string) {
  total++;
  try {
    await fn();
  } catch (error) {
    if (error instanceof Error && error.message === code) {
      passed++;
      return;
    }
    throw error;
  }
  throw new Error(`${message}: expected ${code}`);
}

class MemoryMessageStore implements ConnectMessageContentStore {
  records: ConnectMessageContentRecord[] = [];
  async put(input: ConnectMessageContentRecord) {
    const record = normalizeMessageContentRecord(input);
    const existing = this.records.find((item) =>
      item.channel === record.channel &&
      item.providerMessageId === record.providerMessageId);
    if (existing) return { kind: 'duplicate' as const, record: existing };
    this.records.push(record);
    return { kind: 'created' as const, record };
  }
  async get(input: { organizationId: string; conversationId: string; messageId: string }) {
    return this.records.find((item) =>
      item.organizationId === input.organizationId &&
      item.conversationId === input.conversationId &&
      item.messageId === input.messageId) ?? null;
  }
  async getByProviderMessageId(input: { channel: string; providerMessageId: string }) {
    return this.records.find((item) =>
      item.channel === input.channel &&
      item.providerMessageId === input.providerMessageId) ?? null;
  }
  async listConversation(input: { organizationId: string; conversationId: string; limit?: number }) {
    return this.records
      .filter((item) =>
        item.organizationId === input.organizationId &&
        item.conversationId === input.conversationId)
      .slice(-(input.limit ?? 100));
  }
  async updateDeliveryStatus(input: {
    organizationId: string;
    conversationId: string;
    messageId: string;
    deliveryStatus: ConnectMessageDeliveryStatus;
    occurredAt: string;
  }) {
    const index = this.records.findIndex((item) =>
      item.organizationId === input.organizationId &&
      item.conversationId === input.conversationId &&
      item.messageId === input.messageId);
    if (index < 0) return null;
    this.records[index] = normalizeMessageContentRecord({
      ...this.records[index],
      deliveryStatus: input.deliveryStatus,
      deliveryUpdatedAt: input.occurredAt,
    });
    return this.records[index];
  }
}

class MemoryDispatchStore implements HumanReplyDispatchStore {
  records = new Map<string, HumanReplyDispatchRecord>();
  async begin(input: {
    organizationId: string;
    conversationId: string;
    requestId: string;
    bodyFingerprint: string;
    now: string;
  }): Promise<BeginHumanReplyDispatchResult> {
    const dispatchId = createHumanReplyDispatchId(input);
    const existing = this.records.get(dispatchId);
    if (existing) {
      if (existing.bodyFingerprint !== input.bodyFingerprint) {
        throw new Error('HUMAN_REPLY_IDEMPOTENCY_COLLISION');
      }
      return { kind: 'existing', record: existing };
    }
    const record: HumanReplyDispatchRecord = {
      schemaVersion: 1,
      organizationId: input.organizationId,
      conversationId: input.conversationId,
      dispatchId,
      requestId: input.requestId,
      bodyFingerprint: input.bodyFingerprint,
      status: 'dispatching',
      createdAt: input.now,
      updatedAt: input.now,
    };
    this.records.set(dispatchId, record);
    return { kind: 'created', record };
  }
  async markSent(input: { record: HumanReplyDispatchRecord; providerMessageId: string; now: string }) {
    const next: HumanReplyDispatchRecord = {
      ...input.record,
      status: 'sent',
      providerMessageId: input.providerMessageId,
      updatedAt: input.now,
    };
    this.records.set(next.dispatchId, next);
    return next;
  }
  async markFailed(input: { record: HumanReplyDispatchRecord; errorCode: string; now: string }) {
    const next: HumanReplyDispatchRecord = {
      ...input.record,
      status: 'failed',
      errorCode: input.errorCode,
      updatedAt: input.now,
    };
    this.records.set(next.dispatchId, next);
    return next;
  }
  async markAmbiguous(input: { record: HumanReplyDispatchRecord; providerMessageId: string; errorCode: string; now: string }) {
    const next: HumanReplyDispatchRecord = {
      ...input.record,
      status: 'ambiguous_after_provider_accept',
      providerMessageId: input.providerMessageId,
      errorCode: input.errorCode,
      updatedAt: input.now,
    };
    this.records.set(next.dispatchId, next);
    return next;
  }
}

class FakeProvider implements WhatsAppProvider {
  calls = 0;
  fail = false;
  async sendText(input: { phoneNumberId: string; recipientPhone: string; text: string }) {
    this.calls++;
    equal(input.phoneNumberId, 'phone-1', 'provider uses mapped business phone id');
    equal(input.recipientPhone, '5543999999999', 'provider uses recipient only from sensitive inbound content');
    if (this.fail) throw new Error('WHATSAPP_PROVIDER_REJECTED:131047');
    return { providerMessageId: 'wamid.out.1' };
  }
}

console.log('--- Running Human Reply Service Tests ---');

const threadStore = new InMemoryConnectThreadStore();
const threadService = new ConnectThreadCommandService(
  threadStore,
  () => new Date('2026-09-20T03:30:00.000Z'),
);
await threadService.open({
  requestId: 'open',
  organizationId: 'org-1',
  conversationId: 'conversation-1',
  evidenceRef: 'connect-message:whatsapp:inbound',
  channel: 'whatsapp',
});
await threadService.recordPersonReply({
  requestId: 'reply',
  organizationId: 'org-1',
  conversationId: 'conversation-1',
  evidenceRef: 'connect-message:whatsapp:inbound',
  occurredAt: new Date('2026-09-20T03:30:01.000Z'),
});

const messageStore = new MemoryMessageStore();
await messageStore.put({
  schemaVersion: 1,
  organizationId: 'org-1',
  conversationId: 'conversation-1',
  messageId: createProviderMessageIndexId('whatsapp', 'wamid.in.1'),
  channel: 'whatsapp',
  direction: 'inbound',
  providerMessageId: 'wamid.in.1',
  senderRef: '5543999999999',
  recipientRef: 'phone-1',
  messageType: 'text',
  body: 'Oi',
  occurredAt: '2026-09-20T03:30:01.000Z',
  recordedAt: '2026-09-20T03:30:01.000Z',
  deliveryStatus: 'received',
  evidenceRef: 'connect-message:whatsapp:inbound',
});

const dispatchStore = new MemoryDispatchStore();
const provider = new FakeProvider();
let nowTick = Date.parse('2026-09-20T03:31:00.000Z');
const service = new HumanReplyService({
  registry: new WhatsAppConnectionRegistry([{
    organizationId: 'org-1',
    phoneNumberId: 'phone-1',
    connectionRef: 'primary',
    enabled: true,
  }]),
  messageStore,
  dispatchStore,
  threadStore,
  provider,
  now: () => new Date(nowTick += 1000),
});

{
  let uploads = 0;
  let sends = 0;
  const fileService = new HumanReplyService({
    normalizeAttachment:async file=>file,
    registry: new WhatsAppConnectionRegistry([{ organizationId: 'org-1', phoneNumberId: 'phone-1', connectionRef: 'primary', enabled: true }]),
    messageStore,
    dispatchStore,
    threadStore,
    provider: {
      sendText: async () => { throw new Error('attachment must not be sent as text'); },
      async uploadMedia(number, file) {
        uploads++;
        equal(number, 'phone-1', 'attachment uploads to the conversation number');
        equal(file.filename, 'voz.mp3', 'upload receives the chosen file');
        return '777';
      },
      async sendMedia({ mediaId, recipientPhone }) {
        sends++;
        equal(mediaId, '777', 'the media uploaded to Meta is used in the send');
        equal(recipientPhone, '5543999999999', 'the stored inbound record fixes the recipient');
        return { providerMessageId: 'wamid.out.attachment' };
      },
    },
    now: () => new Date(nowTick += 1000),
  });
  const request = {
    organizationId: 'org-1', conversationId: 'conversation-1', requestId: 'operator-file',
    file: { kind: 'audio' as const, bytes: Buffer.from('synthetic audio'), mime: 'audio/mpeg', filename: 'voz.mp3' },
  };
  await rejects(()=>fileService.previewAttachment({...request,actorUid:'unassigned-preview',queueScope:null}),'THREAD_CLAIM_REQUIRED','preview respects operator assignment');
  equal(uploads,0,'preview does not upload to WhatsApp');equal(sends,0,'preview does not send to WhatsApp');
  await fileService.send(request);
  equal((await fileService.send(request)).kind, 'duplicate', 'repeated attachment send reuses the recorded result');
  equal(uploads, 1, 'a retry does not reupload');
  equal(sends, 1, 'a retry does not send the file twice');
  const outbound = await messageStore.getByProviderMessageId({ channel: 'whatsapp', providerMessageId: 'wamid.out.attachment' });
  equal(outbound?.media?.id, '777', 'the attachment is available in the timeline after sending');
}

{
  await rejects(()=>service.send({organizationId:'org-1',conversationId:'conversation-1',requestId:'unclaimed',actorUid:'unassigned-operator',text:'Olá'}),'THREAD_CLAIM_REQUIRED','unclaimed canonical actor cannot dispatch');
  equal(provider.calls,0,'ownership denial never reaches provider');
  const sent = await service.send({
    organizationId: 'org-1',
    conversationId: 'conversation-1',
    requestId: 'operator-reply-1',
    text: 'Olá! Posso te ajudar por aqui.',
  });
  equal(sent.kind, 'sent', 'first authorized human reply sends once');
  equal(provider.calls, 1, 'provider called exactly once');
  const outbound = await messageStore.getByProviderMessageId({
    channel: 'whatsapp',
    providerMessageId: 'wamid.out.1',
  });
  equal(outbound?.direction, 'outbound', 'accepted provider reply is persisted as outbound content');
  equal(outbound?.body, 'Olá! Posso te ajudar por aqui.', 'reply body stays in sensitive content store');

  const thread = await threadStore.load({
    organizationId: 'org-1',
    conversationId: 'conversation-1',
  });
  equal(thread?.status, 'waiting_person', 'human reply moves thread to waiting person');
  equal(thread?.mode, 'human', 'human reply makes ownership explicit');
  equal(thread?.automationPaused, true, 'human reply keeps automation paused');
  const serialized = JSON.stringify(await threadStore.readEvents({
    organizationId: 'org-1',
    conversationId: 'conversation-1',
  }));
  equal(serialized.includes('5543999999999'), false, 'canonical event stream excludes recipient phone');
  equal(serialized.includes('Posso te ajudar'), false, 'canonical event stream excludes reply body');
}

{
  const duplicate = await service.send({
    organizationId: 'org-1',
    conversationId: 'conversation-1',
    requestId: 'operator-reply-1',
    text: 'Olá! Posso te ajudar por aqui.',
  });
  equal(duplicate.kind, 'duplicate', 'same request id converges to sent result');
  equal(provider.calls, 1, 'idempotent retry never dispatches twice');
  await rejects(()=>service.send({organizationId:'org-1',conversationId:'conversation-1',requestId:'invalid-target',text:'teste',replyToMessageId:'missing-message'}),'WHATSAPP_REPLY_TARGET_INVALID','unknown quote cannot send');
  equal(provider.calls,1,'invalid quote never reaches the provider');
}

{
  provider.fail = true;
  await rejects(
    () => service.send({
      organizationId: 'org-1',
      conversationId: 'conversation-1',
      requestId: 'operator-reply-provider-failure',
      text: 'Teste de falha',
    }),
    'WHATSAPP_PROVIDER_REJECTED:131047',
    'definitive provider rejection is surfaced',
  );
  equal(provider.calls, 2, 'provider was attempted once for the failed request');
  await rejects(
    () => service.send({
      organizationId: 'org-1',
      conversationId: 'conversation-1',
      requestId: 'operator-reply-provider-failure',
      text: 'Teste de falha',
    }),
    'HUMAN_REPLY_PREVIOUSLY_FAILED',
    'same failed request is not silently retried',
  );
  equal(provider.calls, 2, 'failed idempotency key blocks duplicate provider attempt');
}

{
  const foreignService = new HumanReplyService({
    registry: new WhatsAppConnectionRegistry([{
      organizationId: 'org-other',
      phoneNumberId: 'phone-1',
      connectionRef: 'foreign',
      enabled: true,
    }]),
    messageStore,
    dispatchStore: new MemoryDispatchStore(),
    threadStore,
    provider: new FakeProvider(),
  });
  await rejects(
    () => foreignService.send({
      organizationId: 'org-1',
      conversationId: 'conversation-1',
      requestId: 'foreign-binding',
      text: 'Não deve sair',
    }),
    'WHATSAPP_CONNECTION_NOT_MAPPED',
    'provider number bound to another tenant fails closed',
  );
}

console.log(`✅ Passed ${passed} / ${total} tests.`);


// Instagram uses the same durable dispatch and claim guards, not WhatsApp media.
{
  const scope={organizationId:'instagram-org',conversationId:'instagram_synthetic'};
  const at=new Date('2026-12-17T11:00:00Z');
  const store=new InMemoryConnectThreadStore();
  const commands=new ConnectThreadCommandService(store,()=>at);
  const content=new MemoryMessageStore(),dispatch=new MemoryDispatchStore();
  await commands.open({...scope,requestId:'ig-open',evidenceRef:'ig-evidence',channel:'instagram'});
  await commands.recordPersonReply({...scope,requestId:'ig-inbound',evidenceRef:'ig-evidence'});
  await commands.assign({...scope,requestId:'ig-claim',evidenceRef:'ig-evidence',assigneeType:'user',assigneeRef:'operator'});
  await content.put({...scope,schemaVersion:1,messageId:createProviderMessageIndexId('instagram','ig-in'),channel:'instagram',direction:'inbound',providerMessageId:'ig-in',senderRef:'222',recipientRef:'111',messageType:'text',body:'Oi',occurredAt:at.toISOString(),recordedAt:at.toISOString(),deliveryStatus:'received',evidenceRef:'ig-evidence'});
  let calls=0;
  let tick=+at+1000;
  const instagram={accountId:'111',organizationId:scope.organizationId,async sendText(input:{recipientId:string;text:string}){calls++;equal(input.recipientId,'222','Instagram recipient is fixed by stored evidence');return {providerMessageId:'ig-out'};}};
  const svc=new HumanReplyService({messageStore:content,dispatchStore:dispatch,threadStore:store,instagram,now:()=>new Date(tick)});
  const request={...scope,requestId:'ig-text',text:'Olá!',actorUid:'operator',queueScope:null};
  await rejects(()=>svc.send({...request,actorUid:'other'}),'THREAD_CLAIM_REQUIRED','Instagram claim required');
  await rejects(()=>svc.send({...request,replyToMessageId:'ig-in'}),'INSTAGRAM_TEXT_ONLY','unsupported quoted send is blocked');
  const wrong=new HumanReplyService({messageStore:content,dispatchStore:dispatch,threadStore:store,instagram:{...instagram,organizationId:'wrong'},now:()=>new Date(tick)});
  await rejects(()=>wrong.send(request),'INSTAGRAM_CONNECTION_NOT_MAPPED','Instagram tenant binding required');
  equal((await svc.send(request)).kind,'sent','Instagram reply sends once');
  equal((await svc.send(request)).kind,'duplicate','Instagram repeat converges without dispatch');
  equal(calls,1,'one provider call');
  equal((await content.getByProviderMessageId({channel:'instagram',providerMessageId:'ig-out'}))?.body,'Olá!','outbound persists in Instagram history');
  tick=+at+24*60*60_000;
  await rejects(()=>svc.send({...request,requestId:'ig-expired'}),'INSTAGRAM_REPLY_WINDOW_CLOSED','expired window blocks provider');
  equal(calls,1,'no provider call after expiry');
}


// Telegram private reply uses the canonical actor claim and exact inbound bot/chat binding.
{
 const scope={organizationId:'telegram-org',conversationId:'telegram_synthetic'},at=new Date('2026-12-17T11:00:00Z');
 const store=new InMemoryConnectThreadStore(),commands=new ConnectThreadCommandService(store,()=>at);
 const content=new MemoryMessageStore(),dispatch=new MemoryDispatchStore();
 await commands.open({...scope,requestId:'tg-open',evidenceRef:'tg-evidence',channel:'telegram'});
 await commands.recordPersonReply({...scope,requestId:'tg-in',evidenceRef:'tg-evidence'});
 await commands.assign({...scope,requestId:'tg-claim',evidenceRef:'tg-evidence',assigneeType:'user',assigneeRef:'operator'});
 await content.put({...scope,schemaVersion:1,messageId:createProviderMessageIndexId('telegram','111:222:1'),channel:'telegram',direction:'inbound',providerMessageId:'111:222:1',senderRef:'222',recipientRef:'111',messageType:'text',body:'Oi',occurredAt:at.toISOString(),recordedAt:at.toISOString(),deliveryStatus:'received',evidenceRef:'tg-evidence'});
 let calls=0;
 const telegram={botId:'111',organizationId:scope.organizationId,async sendText(input:{recipientId:string;text:string}){calls++;equal(input.recipientId,'222','Telegram recipient pinned to inbound chat');return {providerMessageId:'111:222:2'};}};
 const svc=new HumanReplyService({messageStore:content,dispatchStore:dispatch,threadStore:store,telegram,now:()=>new Date(+at+1000)});
 const request={...scope,requestId:'tg-reply',text:'Olá!',actorUid:'operator',queueScope:null};
 await rejects(()=>svc.send({...request,actorUid:'other'}),'THREAD_CLAIM_REQUIRED','Telegram operator claim required');
 await rejects(()=>svc.send({...request,replyToMessageId:'111:222:1'}),'TELEGRAM_TEXT_ONLY','unsupported quotes blocked');
 const wrong=new HumanReplyService({messageStore:content,dispatchStore:dispatch,threadStore:store,telegram:{...telegram,botId:'333'},now:()=>at});
 await rejects(()=>wrong.send(request),'TELEGRAM_CONNECTION_NOT_MAPPED','foreign bot blocked');
 equal((await svc.send(request)).kind,'sent','Telegram durable text send');
 equal((await svc.send(request)).kind,'duplicate','Telegram duplicate request converges');
 equal(calls,1,'one Telegram provider call');
 equal((await content.getByProviderMessageId({channel:'telegram',providerMessageId:'111:222:2'}))?.body,'Olá!','Telegram persisted outbound text');
}
