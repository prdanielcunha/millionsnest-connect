import { isCloseCommand } from '../routing/whatsappSessionLifecycle';
import { isEcosystemNavigation, isBareGreeting } from '../routing/connectProductMenu';
import { lumeviaActionChoice, lumeviaActionLabel, lumeviaInteractiveAction, lumeviaInteractiveReply, storedLumeviaMenu } from '../routing/lumeviaInteractive';
import { LUMEVIA_HUMAN_REVIEW_REASON, lumeviaContinuationAllowed, lumeviaMenuChoice, lumeviaNeedsPricing, lumeviaSalesReply, lumeviaSupportContext } from '../routing/lumeviaSales';
import { LUMEVIA_CATALOG, type LumeviaCatalog } from '../routing/lumeviaPricing';
import type {InboxKnowledgeEntry} from '../knowledge/inboxKnowledge';
import {supportTeamName} from '../routing/supportIntake';
import type { WhatsAppAssistReplyService } from './whatsappAssistReplyService';
import { additionalPublicSupportContext, parseSupportContext, supportQueueReply } from '../routing/supportIntake';
import { createHash } from 'node:crypto';
import {
  asWhatsAppConversationInput, type WhatsAppNormalizedEvent,
} from '../channels/whatsappOfficial';
import type { WhatsAppConnectionRegistry } from '../channels/whatsappConnectionRegistry';
import type { WhatsAppWebhookIngestor } from '../runtime/whatsappOfficialWebhookHttpHandler';
import {
  createConversationIdFromChannelIdentity,
  createMessageEvidenceRef,
  createProviderMessageIndexId,
  type ConnectMessageContentStore,
  type ConnectMessageDeliveryStatus,
} from './messageContentStore';
import { ConnectThreadCommandService } from './threadService';
import type { ConnectThreadStore } from './threadStore';
import type { InboxContactProfileStore } from './inboxContactProfileStore';
import { sanitizeInboxContactName } from './inboxContactProfileStore';

function providerTimestampToIso(raw: string, fallback: Date): string {
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds > 0) {
    const date = new Date(seconds * 1000);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  return fallback.toISOString();
}

function requestKey(prefix: string, providerMessageId: string): string {
  const digest = createHash('sha256')
    .update(providerMessageId)
    .digest('hex')
    .slice(0, 32);
  return `${prefix}-${digest}`;
}

function deliveryStatus(raw: string): ConnectMessageDeliveryStatus | null {
  if (raw === 'sent' || raw === 'delivered' || raw === 'read' || raw === 'failed') {
    return raw;
  }
  return null;
}

/**
 * Official WhatsApp -> canonical Inbox bridge.
 *
 * This service is deliberately provider-specific at the edge and provider-
 * neutral after normalization. Organization routing comes only from the
 * server-side phone-number binding registry; no tenant value from the webhook
 * is trusted. Provider retries converge through deterministic message/event IDs.
 */
export class WhatsAppInboxIngestor implements WhatsAppWebhookIngestor {
  private readonly threadService: ConnectThreadCommandService;

  constructor(
    private readonly registry: WhatsAppConnectionRegistry,
    private readonly contentStore: ConnectMessageContentStore,
    private readonly threadStore: ConnectThreadStore,
    private readonly now: () => Date = () => new Date(),
    private readonly contactProfiles?: InboxContactProfileStore,
    private readonly lumevia?: {
      replies: Pick<WhatsAppAssistReplyService, 'send'>;
      onFailure: (reason: string) => void;
      onSent?: () => void;
      onSkipped?: (reason: 'human_owner' | 'human_requested' | 'thread_status' | 'service_window') => void;
      interactiveMenus?: boolean;
      readPricing?: () => Promise<LumeviaCatalog | null>;
      findApprovedAutomatic?: (scope:{organizationId:string;product:string},question:string)=>Promise<InboxKnowledgeEntry|null>;
    },
  ) {
    this.threadService = new ConnectThreadCommandService(threadStore, now);
  }

  async ingest(events: WhatsAppNormalizedEvent[]): Promise<void> {
    for (const event of events) {
      if (event.kind === 'message') {
        await this.ingestMessage(event);
      } else {
        await this.ingestStatus(event);
      }
    }
  }

  private async ingestMessage(
    rawEvent: Extract<WhatsAppNormalizedEvent, { kind: 'message' }>,
  ): Promise<void> {
    const event = asWhatsAppConversationInput(rawEvent);
    const binding = this.registry.resolve(event.phoneNumberId);
    if (!binding) throw new Error('WHATSAPP_CONNECTION_NOT_MAPPED');

    const conversationId = createConversationIdFromChannelIdentity({
      organizationId: binding.organizationId,
      channel: 'whatsapp',
      connectionRef: binding.connectionRef,
      channelUserId: event.from,
    });
    const messageId = createProviderMessageIndexId('whatsapp', event.providerMessageId);
    const evidenceRef = createMessageEvidenceRef('whatsapp', event.providerMessageId);
    const occurredAt = providerTimestampToIso(event.timestamp, this.now());

    const scope = { organizationId: binding.organizationId, conversationId };
    let current = await this.threadService.getThread(scope);
    const useMenus = this.lumevia?.interactiveMenus === true && this.registry.size === 1;
    const incomingText = event.text ?? '';
    const adEntry = event.lumeviaAd === true;
    const trackedGreeting = !adEntry && event.messageType==='text' && isBareGreeting(incomingText) &&
      !!current?.supportContext && ['ad','website','app','hub'].includes(current.supportContext.source) &&
      current.status!=='resolved' && current.status!=='archived';
    const brandedGreeting = trackedGreeting && current?.supportContext?.product==='lumevia';
    const ecosystemNavigation = !adEntry && !trackedGreeting && event.messageType === 'text' && isEcosystemNavigation(incomingText);
    const selection = useMenus && event.interactiveReply?.id.startsWith('lum:') ? event.interactiveReply : undefined;
    const closing = event.messageType==='text'&&isCloseCommand(incomingText)||event.interactiveReply?.id.endsWith(':close');
    const usePrevious = !closing && !ecosystemNavigation && useMenus && current?.supportContext?.product === 'lumevia' &&
      (Boolean(selection) || event.messageType === 'text' && lumeviaContinuationAllowed(incomingText));
    const history = usePrevious ? [...await this.contentStore.listConversation({ ...scope, limit: 20 })].reverse() : [];
    const lastOutbound = history.find(message => message.direction === 'outbound' &&
      message.channel === 'whatsapp' && message.senderRef === event.phoneNumberId && message.recipientRef === event.from);
    const recentQuote = history.find(message => message.direction === 'inbound' && message.body &&
      message.senderRef === event.from && message.recipientRef === event.phoneNumberId &&
      lumeviaSupportContext(message.body)?.source === 'website');

    const activeMenu = lastOutbound && this.now().getTime() - Date.parse(lastOutbound.occurredAt) < 24 * 3600_000
      ? storedLumeviaMenu(lastOutbound.messageType) : undefined;
    const dynamicMenu=!!activeMenu&&activeMenu.startsWith('formats-r');
    const selectionCatalog=dynamicMenu&&this.lumevia?.readPricing?await this.lumevia.readPricing():undefined;
    const action = activeMenu && (!selection || selection.parentMessageId === lastOutbound?.providerMessageId)
      ? lumeviaInteractiveAction(activeMenu, selection?.id ?? incomingText, Boolean(selection), selectionCatalog)
      : undefined;
    const staleSelection = Boolean(usePrevious && (selection?.id.startsWith('lum:') && !action ||
      activeMenu && !action && /^([1-9]|10)[.)]?$/.test(incomingText.trim())));

    await this.contentStore.put({
      schemaVersion: 1,
      organizationId: binding.organizationId,
      conversationId,
      messageId,
      channel: 'whatsapp',
      direction: 'inbound',
      providerMessageId: event.providerMessageId,
      senderRef: event.from,
      recipientRef: event.phoneNumberId,
      messageType: rawEvent.messageType,
      ...(rawEvent.replyToProviderId?{replyToMessageId:createProviderMessageIndexId('whatsapp',rawEvent.replyToProviderId)}:{}),
      ...(rawEvent.media ? { media: rawEvent.media } : {}),
      ...(rawEvent.contentIssue ? { contentIssue: rawEvent.contentIssue } : {}),
      body: action && activeMenu && selection ? lumeviaActionLabel(action, activeMenu, selectionCatalog) : event.text || event.interactiveReply?.title || event.displayBody,
      occurredAt,
      recordedAt: this.now().toISOString(),
      deliveryStatus: 'received',
      evidenceRef,
    });

    const displayName = sanitizeInboxContactName(event.senderDisplayName);
    if (displayName && this.contactProfiles) {
      // Optional identity enrichment must never block an actual WhatsApp
      // message or force the provider into unnecessary duplicate retries.
      try {
        await this.contactProfiles.upsert({
          organizationId: binding.organizationId,
          conversationId,
          displayName,
          observedAt: occurredAt,
        });
      } catch {
        // No fallback to personal CRM, raw sender reference or guessed name.
      }
    }

    if (!current) {
      await this.threadService.open({
        requestId: requestKey('wa-00-open', event.providerMessageId),
        organizationId: binding.organizationId,
        conversationId,
        evidenceRef,
        channel: 'whatsapp',
        occurredAt: new Date(occurredAt),
      });
    }

    // Re-read after persisting inbound content to catch a concurrent inactivity sweep.
    if(current)current=await this.threadService.getThread(scope);
    const legacyHumanIdle=current?.status==='resolved'&&current.automatedSessionClosedAt&&current.mode==='human'
      ? (await this.threadStore.readEvents(scope)).some(e=>e.eventId===current?.lastEventId&&e.payload.reasonCode==='human_session_idle') : false;
    const humanIdleAt=current?.humanIdleClosedAt||(legacyHumanIdle?current?.automatedSessionClosedAt:undefined);
    if(current?.status==='resolved'&&humanIdleAt){
      if(closing||event.messageType==='reaction'||current.lastEvidenceRef===evidenceRef)return;
      if(Date.parse(occurredAt)<Math.floor(Date.parse(humanIdleAt)/1000)*1000){
        const events=await this.threadStore.readEvents(scope);
        const latestHumanReply=events.filter(e=>e.eventType==='HUMAN_REPLY_SENT').map(e=>e.occurredAt).sort().at(-1);
        if(!latestHumanReply||Date.parse(occurredAt)<Math.floor(Date.parse(latestHumanReply)/1000)*1000)return;
      }
      const reopened=await this.threadService.reopen({...scope,requestId:requestKey('wa-01-human-idle-reopen',event.providerMessageId),evidenceRef,occurredAt:new Date(Math.max(Date.parse(occurredAt),Date.parse(current.updatedAt)+1)),expectedVersion:current.sourceEventCount});
      await this.threadService.recordPersonReply({...scope,requestId:requestKey('wa-10-in',event.providerMessageId),evidenceRef,occurredAt:new Date(Math.max(Date.parse(occurredAt),Date.parse(reopened.projection.updatedAt)+1))});
      return;
    }
    if(current?.status==='resolved'&&current.automatedSessionClosedAt){
      const age=+this.now()-Number(event.timestamp)*1000;
      // A fresh tracked entry can reopen the conversation even without text.
      const trackedEntry = adEntry || parseSupportContext(incomingText)?.source === 'website' ||
        lumeviaSupportContext(incomingText)?.source === 'website';
      if ((!trackedEntry && (event.messageType !== 'text' || !event.text?.trim())) || closing || !Number.isFinite(age) ||
          age < -30_000 || age >= 24 * 3600_000 || Date.parse(occurredAt) < Math.floor(Date.parse(current.automatedSessionClosedAt) / 1000) * 1000 ||
          current.lastEvidenceRef === evidenceRef) return;
      const reopened=await this.threadService.reopenAutomatedSession({...scope,requestId:requestKey('wa-01-bot-reopen',event.providerMessageId),evidenceRef,occurredAt:new Date(Math.max(Date.parse(occurredAt),Date.parse(current.automatedSessionClosedAt)+1)),reasonCode:'automated_session_reopened'});
      current=reopened.projection;
      if (!trackedEntry) {
        await this.threadService.recordPersonReply({...scope,requestId:requestKey('wa-10-in',event.providerMessageId),evidenceRef,occurredAt:new Date(Math.max(Date.parse(occurredAt),Date.parse(current.updatedAt)))});
        return;
      }
    }
    const body = event.text ?? '';
    const salesContext = adEntry ? { product: 'lumevia', source: 'ad', topic: 'sales' } as const : event.messageType === 'text' && this.registry.size === 1 ? lumeviaSupportContext(body) : null;
    const markedContext = event.messageType === 'text' ? parseSupportContext(body) : null;
    const additionalContext = event.messageType === 'text' && this.registry.size === 1 && !markedContext && !salesContext
      ? additionalPublicSupportContext(body) : null;
    const age = this.now().getTime() - Number(event.timestamp) * 1000;
    const withinServiceWindow = Number.isFinite(age) && age >= -30_000 && age < 24 * 3600_000;
    const newQuote = salesContext?.source === 'website' && salesContext.topic === 'sales';
    const supportContext = adEntry ? salesContext
      : current?.supportContext?.product === 'lumevia' && current.supportContext.source === 'website' && newQuote ? null
      : newQuote ? salesContext : markedContext ?? additionalContext ?? (current?.supportContext?.product === 'lumevia' ? null : salesContext);
    const automatedEntry = !salesContext && markedContext?.topic === 'help' && ['musicscale', 'nestfinance', 'nestjourney'].includes(markedContext.product);
    const supportRequested = !!(supportContext || salesContext) || /^(?:atendente|humano|humana|falar com a equipe|falar com atendente|human|human support|hablar con alguien)[.!?\s]*$/i.test(body.trim()) || /\[mn-support:|\b(?:preciso de (?:suporte|atendimento)|falar com (?:um |uma )?(?:atendente|pessoa)|need (?:support|human support)|necesito (?:soporte|ayuda humana))\b/i.test(event.text ?? '');
    if (supportRequested && current?.status === 'resolved') {
      await this.threadService.reopen({ ...scope, requestId: requestKey('wa-01-reopen', event.providerMessageId), evidenceRef, occurredAt: new Date(occurredAt) });
    }
    const queuedLumevia = current?.status === 'waiting_team' && current.supportContext?.product === 'lumevia';
    const unownedQuote = newQuote && withinServiceWindow && !current?.assignedTo && current?.status !== 'archived' &&
      current?.status !== 'waiting_person';
    let choice = closing || action==='close' || ecosystemNavigation ? null : staleSelection ? 'menu' : lumeviaActionChoice(action) ?? (event.messageType === 'text' && !newQuote && (salesContext || queuedLumevia && !markedContext && lumeviaContinuationAllowed(body))
      ? lumeviaMenuChoice(body) : null);
    // Free-text replies to the short commercial welcome must not become a dead end.
    // Keep explicit other-app navigation, stale selections, acknowledgments and human ownership intact.
    if (!choice && !brandedGreeting && (activeMenu === 'welcome' || activeMenu === 'next' || activeMenu?.startsWith('format-')) && queuedLumevia && usePrevious &&
        event.messageType === 'text' && !closing && !newQuote && !selection &&
        incomingText.trim() && !/^(?:obrigad[oa]|valeu|ok|certo|entendi|beleza|t[aá] bom|👍|🙏)[.!\s]*$/iu.test(incomingText.trim())) {
      choice = 'human';
    }
    if(brandedGreeting&&!choice&&!closing)choice='menu';
    const canCheckHandoff = (unownedQuote || choice) && current?.mode === 'human' && current.status !== 'resolved';
    const humanRequested = canCheckHandoff && await this.humanReviewActive(scope, {
      sameProduct: current?.supportContext?.product === 'lumevia',
      newQuoteAt: unownedQuote ? occurredAt : undefined,
    });
    if (supportContext) {
      await this.threadService.recordSupportContext({ ...scope, requestId: requestKey(adEntry ? 'wa-05-ad-support' : 'wa-05-support', event.providerMessageId), evidenceRef, occurredAt: new Date(occurredAt), supportContext });
    }
    const queueSalesInquiry = !!salesContext && !current?.assignedTo && current?.status === 'resolved';
    const queueWebsiteQuote = unownedQuote && !humanRequested;
    if (supportRequested && (!automatedEntry || current?.mode === 'human') && (current?.mode !== 'human' || queueSalesInquiry) && current?.status !== 'archived') {
      // Use the existing human queue. Never grant tools or interrupt an assigned operator.
      await this.threadService.requestHumanReview({ ...scope, requestId: requestKey('wa-15-support', event.providerMessageId), evidenceRef, occurredAt: new Date(occurredAt), reasonCode: supportContext ? `support_${supportContext.product}_${supportContext.topic}` : 'support_context_needs_clarification' });
    }

    if (queueWebsiteQuote) {
      await this.threadService.requestHumanReview({
        ...scope, requestId: requestKey('wa-16-lumevia-quote', event.providerMessageId), evidenceRef,
        occurredAt: new Date(occurredAt), reasonCode: 'lumevia_website_quote_received',
      });
    }

    await this.threadService.recordPersonReply({
      requestId: requestKey('wa-10-in', event.providerMessageId),
      organizationId: binding.organizationId,
      conversationId,
      evidenceRef,
      occurredAt: new Date(occurredAt),
    });

    // General navigation must reach the ecosystem router, not a previous sales bot.
    if(closing||action==='close')return;
    if (ecosystemNavigation) {
      if (withinServiceWindow && current && !current.assignedTo && current.status !== 'resolved' && current.status !== 'archived') {
        await this.threadService.restartProductNavigation({...scope,requestId:requestKey('wa-11-navigation',event.providerMessageId),evidenceRef,occurredAt:new Date(occurredAt)});
      }
      return;
    }

    // Acknowledge a newly queued public request, without interrupting humans.
    if (this.lumevia && this.registry.size === 1 && event.messageType === 'text' && !salesContext && !automatedEntry && supportRequested &&
        withinServiceWindow && current?.mode !== 'human' && !current?.assignedTo && current?.status !== 'archived') {
      try {
        const latest = await this.threadService.getThread(scope);
        if (latest?.status === 'waiting_team' && !latest.assignedTo && latest.lastEvidenceRef === evidenceRef) {
          await this.lumevia.replies.send({ ...scope, requestId: requestKey('support-ack', event.providerMessageId),
            phoneNumberId: event.phoneNumberId, recipientPhone: event.from,
            text: supportQueueReply(supportContext, body, displayName ?? undefined) });
        }
      } catch (error) {
        this.lumevia.onFailure(error instanceof Error && /^[A-Z0-9_]{1,100}$/.test(error.message) ? error.message : 'UNKNOWN');
      }
      return;
    }

    if (adEntry && !rawEvent.text && !rawEvent.displayBody && !rawEvent.media) return;
    const replyContext = salesContext ?? (choice ? current?.supportContext : null);
    if (!this.lumevia || !replyContext) return;
    if (current?.assignedTo) return this.lumevia.onSkipped?.('human_owner');
    if (humanRequested) return this.lumevia.onSkipped?.('human_requested');
    if (!(current?.mode !== 'human' || queueSalesInquiry || queueWebsiteQuote || queuedLumevia && (choice || newQuote))) {
      return this.lumevia.onSkipped?.('thread_status');
    }
    if (!withinServiceWindow) return this.lumevia.onSkipped?.('service_window');

    try {
      const thread = await this.threadService.getThread(scope);
      if (thread?.status !== 'waiting_team' || thread.assignedTo) return this.lumevia.onSkipped?.('thread_status');

      if (choice === 'human' || choice === 'order') {
        await this.threadService.requestHumanReview({ ...scope, requestId: requestKey('wa-15-lumevia-human', event.providerMessageId),
          evidenceRef, occurredAt: new Date(occurredAt), reasonCode: LUMEVIA_HUMAN_REVIEW_REASON });
      }
      const needsPricing = useMenus && (newQuote || staleSelection) || lumeviaNeedsPricing(body, replyContext, choice);
      const catalog = dynamicMenu&&selectionCatalog!==undefined?selectionCatalog:needsPricing && this.lumevia.readPricing ? await this.lumevia.readPricing() : LUMEVIA_CATALOG;
      let approved:InboxKnowledgeEntry|null=null;
      if(!choice&&!action&&!newQuote&&!staleSelection&&!adEntry&&!selection&&!needsPricing&&event.messageType==='text'&&replyContext.product==='lumevia'&&replyContext.topic==='help'&&current?.mode!=='human'&&this.lumevia.findApprovedAutomatic){
        try{approved=await this.lumevia.findApprovedAutomatic({organizationId:scope.organizationId,product:'lumevia'},body);}catch{/* Keep existing official fallback. */}
      }
      // Recheck human ownership after I/O; do not interrupt an operator.
      const latest = await this.threadService.getThread(scope);
      if (latest?.status !== 'waiting_team' || latest.assignedTo ||
          useMenus && latest.supportContext?.product !== 'lumevia') return this.lumevia.onSkipped?.('thread_status');
      if(approved&&latest.lastEvidenceRef!==evidenceRef)return this.lumevia.onSkipped?.('thread_status');
      const signature=supportTeamName('lumevia','pt-BR');
      const approvedText=approved?(approved.answer.endsWith(signature)?approved.answer:approved.answer+'\n\n'+signature):null;
      const delivery = await this.lumevia.replies.send({
        ...scope, requestId: requestKey('lumevia-sales', event.providerMessageId),
        phoneNumberId: event.phoneNumberId, recipientPhone: event.from,
        ...(approvedText?{text:approvedText}:useMenus
          ? lumeviaInteractiveReply({ text: body, context: replyContext, choice, action, active: activeMenu,
              stale: staleSelection, newQuote, catalog, recentQuote: recentQuote?.body, welcome:brandedGreeting })
          : { text: lumeviaSalesReply(body, replyContext, choice, catalog) }),
      });
      if (delivery.kind === 'sent') this.lumevia.onSent?.();
    } catch (error) {
      const reason = error instanceof Error && /^[A-Z0-9_]{1,100}$/.test(error.message) ? error.message : 'UNKNOWN';
      this.lumevia.onFailure(reason);
    }
  }

  private async humanReviewActive(
    scope: { organizationId: string; conversationId: string },
    options: { sameProduct: boolean; newQuoteAt?: string },
  ) {
    const history = await this.threadStore.readEvents(scope);
    const pauseBoundary = history.filter(entry => entry.eventType === 'THREAD_REOPENED' ||
      entry.payload.reasonCode === 'lumevia_website_quote_received')
      .map(entry => entry.occurredAt).concat(options.newQuoteAt ?? '').sort().at(-1) ?? '';
    return history.some(entry => entry.occurredAt >= pauseBoundary &&
      (entry.eventType === 'HUMAN_REPLY_SENT' ||
        entry.payload.reasonCode === LUMEVIA_HUMAN_REVIEW_REASON ||
        !options.sameProduct && entry.eventType === 'HANDOFF_CREATED'));
  }

  private async ingestStatus(
    event: Extract<WhatsAppNormalizedEvent, { kind: 'status' }>,
  ): Promise<void> {
    if (!this.registry.resolve(event.phoneNumberId)) {
      throw new Error('WHATSAPP_CONNECTION_NOT_MAPPED');
    }

    const status = deliveryStatus(event.status);
    if (!status) return;

    const existing = await this.contentStore.getByProviderMessageId({
      channel: 'whatsapp',
      providerMessageId: event.providerMessageId,
    });
    if (!existing) return;

    await this.contentStore.updateDeliveryStatus({
      organizationId: existing.organizationId,
      conversationId: existing.conversationId,
      messageId: existing.messageId,
      deliveryStatus: status,
      occurredAt: providerTimestampToIso(event.timestamp, this.now()),
    });
  }
}
