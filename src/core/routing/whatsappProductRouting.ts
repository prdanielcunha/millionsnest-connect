import {parseWhatsAppCreditQuestion,unavailableWhatsAppCredits,type CreditReply} from '../runtime/whatsappConnectCredits';
import { latestFinanceOutbound } from './nestFinanceIntakeContinuation';
import { financeContextualQuestion } from './nestFinanceContextualIntake';
import { SESSION_IDLE_MS, closeCopy, isCloseCommand, matchesCloseSelection, sessionLocale } from './whatsappSessionLifecycle';
import { attendanceIntent } from '../runtime/whatsappAttendance';
import { asWhatsAppConversationInput, type WhatsAppNormalizedEvent } from '../channels/whatsappOfficial';
import type { WhatsAppConnectionRegistry } from '../channels/whatsappConnectionRegistry';
import { createConversationIdFromChannelIdentity, createMessageEvidenceRef, type ConnectMessageContentStore } from '../inbox/messageContentStore';
import type { WhatsAppAssistReplyService } from '../inbox/whatsappAssistReplyService';
import type { ConnectThreadStore } from '../inbox/threadStore';
import { ConnectThreadCommandService } from '../inbox/threadService';
import type { ConnectInboxOperatorDirectory } from '../inbox/hubFirestoreInboxOperatorDirectory';
import { localeFromText } from '../runtime/whatsappAssistOrchestrator';
import { requestsScaleHistory } from '../runtime/whatsappScaleHistory';
import { understandConnectQuestion, questionGuidance, musicScheduleShortcut, requestsWhatsAppLink } from '../runtime/connectQuestionUnderstanding';
import { CONNECT_PRODUCTS, routingId, type ConnectProduct, type ProductRouteStore } from './productRouting';
import { parseSupportContext, supportQueueReply, supportResendReply, supportTeamName, SUPPORT_PRODUCTS, publicSupportOverview, type SupportContext } from './supportIntake';
import { connectProductMenu, isEcosystemNavigation, isBareGreeting, parseConnectMenu, connectMenuChoice, productSupportMenu, parseProductSupportMenu, productSupportChoice, type ProductMenuChoice, type ProductSupportAction } from './connectProductMenu';
import { lumeviaInteractiveReply } from './lumeviaInteractive';
import type { WhatsAppInteractive } from '../channels/metaWhatsAppProvider';
import { publicProductSupportReply } from '../agents/productAgentProfiles';
import type {InboxKnowledgeEntry} from '../knowledge/inboxKnowledge';
import { defaultAgentSettings, type ProductAgentSettings, type ProductAgentSettingsStore } from '../agents/productAgentSettings';

/** Runs only after durable signed-Meta ingestion; route hints cannot authorize domain data. */
export class WhatsAppProductRouting {
  private readonly commands: ConnectThreadCommandService;
  constructor(private readonly options: {
    registry: WhatsAppConnectionRegistry; routes: ProductRouteStore; messages: ConnectMessageContentStore;
    threads: ConnectThreadStore; replies: Pick<WhatsAppAssistReplyService, 'send'>;
    directory: ConnectInboxOperatorDirectory; owners?: Partial<Record<ConnectProduct, string>>;
    settingsStore?: ProductAgentSettingsStore;
    findApprovedAutomatic?: (scope:{organizationId:string;product:string},question:string)=>Promise<InboxKnowledgeEntry|null>;
    originSecret?: string; now?: () => Date; musicDialogueEnabled?: boolean; financeContextualIntakeEnabled?: boolean;
    financeCountPreview?: (event:Extract<WhatsAppNormalizedEvent,{kind:'message'}>)=>Promise<string|null>;
    creditPreview?:(event:Extract<WhatsAppNormalizedEvent,{kind:'message'}>)=>Promise<CreditReply|null>;
  }) { this.commands = new ConnectThreadCommandService(options.threads, options.now); }
  async route(events: WhatsAppNormalizedEvent[]): Promise<WhatsAppNormalizedEvent[]> {
    const pass: WhatsAppNormalizedEvent[] = [];
    for (const rawEvent of events) {
      if (rawEvent.kind !== 'message' || rawEvent.messageType === 'reaction') continue;
      const event = asWhatsAppConversationInput(rawEvent);
      // The Lumévia Inbox owns these selections, including obsolete buttons.
      if (event.interactiveReply?.id.startsWith('lum:') && !event.interactiveReply.id.endsWith(':close')) continue;
      const connection = this.options.registry.resolve(event.phoneNumberId);
      if (!connection) continue;
      const scope = { organizationId: connection.organizationId, conversationId: createConversationIdFromChannelIdentity({
        organizationId: connection.organizationId, connectionRef: connection.connectionRef, channel: 'whatsapp', channelUserId: event.from,
      }) };
      const original = await this.options.messages.getByProviderMessageId({ channel: 'whatsapp', providerMessageId: event.providerMessageId });
      if (!original || original.organizationId !== scope.organizationId || original.conversationId !== scope.conversationId || original.direction !== 'inbound' || original.senderRef !== event.from) throw new Error('PRODUCT_ROUTING_EVIDENCE_MISMATCH');
      const now = (this.options.now ?? (() => new Date()))();
      const age = now.getTime() - Date.parse(original.occurredAt);
      // Old provider retries cannot reopen the Meta service window or produce new outbound replies.
      if (!Number.isFinite(age) || age < -30000 || age >= 24 * 3600000) continue;
      const thread = await this.options.threads.load(scope);
      if (!thread || ['resolved', 'archived'].includes(thread.status)) continue;
      const evidenceRef = createMessageEvidenceRef('whatsapp', event.providerMessageId);
      if (thread.lastEvidenceRef !== evidenceRef) continue;
      const id = routingId(scope.organizationId, event.providerMessageId);
      // Keep the inbound visible if the official provider rejects a reply.
      // An ambiguous external delivery must not cause a second outbound attempt.
      const send = async (requestId: string, text: string, interactive?: WhatsAppInteractive, onSent?: (providerId:string)=>void): Promise<boolean> => {
        try {
          const delivered=await this.options.replies.send({ ...scope, requestId, phoneNumberId: event.phoneNumberId, recipientPhone: event.from, text, ...(interactive ? { interactive } : {}) });
          onSent?.(delivered.providerMessageId);
          return true;
        } catch {
          const latest = await this.options.threads.load(scope);
          if (latest && latest.lastEvidenceRef === evidenceRef && latest.mode !== 'human' &&
              latest.assignedTo?.type !== 'user' && !['resolved', 'archived'].includes(latest.status)) {
            await this.commands.requestHumanReview({ ...scope, requestId: 'wa-20-product-delivery-' + id, evidenceRef, reasonCode: 'automatic_reply_delivery_requires_review' });
          }
          return false;
        }
      };
      const acknowledgeReview = async (requestId: string, text: string) => {
        const latest = await this.options.threads.load(scope);
        if (latest?.lastEvidenceRef === evidenceRef && latest.status === 'waiting_team' && !latest.assignedTo) {
          await send(requestId, text);
        }
      };
      const hasStoredContent = Boolean(original.media || original.body && original.body !== '[unsupported]');
      // Meta 131051 is an unsupported-format notification, not a readable
      // customer utterance. Keep the durable inbox record and any tracked
      // acquisition context, but do not start a bot exchange or force an
      // unassigned thread into human mode. API-to-API notices can otherwise
      // trigger a reply loop. A later valid message can follow normal routing.
      // 131060 is a distinct temporary-unavailability case. A signed ad
      // entry without a provider code also retains the existing branded
      // resend fallback, so a real acquisition lead is not left unanswered.
      const providerIssue = original.contentIssue?.code ?? rawEvent.contentIssue?.code;
      if (!hasStoredContent && (providerIssue === 131051 ||
          (providerIssue === undefined && !event.lumeviaAd && ['unknown', 'unsupported'].includes(original.messageType)))) continue;
      if (event.lumeviaAd && thread.supportContext?.product === 'lumevia' && thread.mode === 'human' && hasStoredContent) continue;
      const closeText=event.messageType==='text'&&isCloseCommand(original.body??'');
      const closeTap=event.interactiveReply?.id.endsWith(':close');
      const numeric=event.messageType==='text'&&/^\d{1,2}[.)]?$/.test((original.body??'').trim());
      if((closeText||closeTap||numeric)&&this.options.messages.listConversation) {
        const history=await this.options.messages.listConversation({...scope,limit:20});
        const parent=[...history].reverse().find(x=>x.direction==='outbound'&&x.channel==='whatsapp'&&x.organizationId===scope.organizationId&&x.conversationId===scope.conversationId&&x.senderRef===event.phoneNumberId&&x.recipientRef===event.from);
        const parentAge=parent?+now-Date.parse(parent.occurredAt):NaN;
        const selectedClose=parent&&Number.isFinite(parentAge)&&parentAge>=-30000&&parentAge<60*60_000&&matchesCloseSelection(parent,event.interactiveReply?.id??original.body??'',Boolean(closeTap),event.interactiveReply?.parentMessageId);
        if(closeText||selectedClose){
          const locale=parent?sessionLocale(parent.body??''):localeFromText(original.body??'');
          const requestId='session-close-'+id;
          const result=await this.commands.closeAutomatedSession({...scope,requestId,evidenceRef,occurredAt:now,reasonCode:'automated_session_manual',expectedVersion:thread.sourceEventCount});
          if(result){
            const fresh=await this.options.threads.load(scope);
            if(fresh?.lastEventId===result.lastEventId)await send(requestId,closeCopy[locale].manual);
          }else if(!thread.assignedTo&&thread.mode==='human'){
            const fresh=await this.options.threads.load(scope);
            if(fresh?.lastEvidenceRef===evidenceRef&&!fresh.assignedTo&&fresh.mode==='human')await send(requestId,closeCopy[locale].pending);
          }
          continue;
        }
        if(closeTap)continue;
      }
      // Explicit Connect credit query is a separate read-only task. It cannot
      // select a wallet from chat context or intercept financial domain balances.
      const creditQuestion=this.options.creditPreview&&original.messageType==='text'&&!event.interactiveReply&&!event.lumeviaAd&&
        original.recipientRef===event.phoneNumberId&&thread.mode!=='human'&&!thread.assignedTo?parseWhatsAppCreditQuestion(original.body):null;
      if(creditQuestion&&(!thread.supportContext||thread.supportContext.product===creditQuestion.appId)){
        let reply:CreditReply|null=null;
        try{reply=await this.options.creditPreview!(rawEvent);}catch{/* generic fallback only */}
        const fresh=await this.options.threads.load(scope),current=+(this.options.now??(()=>new Date()))();
        if(fresh?.lastEvidenceRef!==evidenceRef||fresh.mode==='human'||fresh.assignedTo||['resolved','archived'].includes(fresh.status))continue;
        if(!reply||reply.validUntilMs<=current)reply=unavailableWhatsAppCredits(localeFromText(original.body??''),current);
        if(await send('connect-credit-read-'+id,reply.text))await this.commands.waitForPerson({...scope,requestId:'wa-20-connect-credit-'+id,evidenceRef,reasonCode:'connect_credit_read_only'});
        continue;
      }
      const justReopened=thread.automatedSessionReopenedEvidenceRef===evidenceRef;
      // MESSAGE_REPLIED sets automationPaused on every inbound turn (approval mode).
      // As with the existing product router, a fresh durable reply can start a
      // bounded classification turn; human mode/assignment and exact evidence
      // still block automated replies, including the recheck just before send.
      if(this.options.financeContextualIntakeEnabled && this.options.routes.advanceFinanceIntake &&
        !event.lumeviaAd && !event.interactiveReply && thread.mode!=='human' &&
        !thread.assignedTo && thread.supportContext?.product==='nestfinance' &&
        original.messageType==='text'){
        try{
          const settings=(await this.options.settingsStore?.read({organizationId:scope.organizationId,product:'nestfinance'}))?.settings??defaultAgentSettings('nestfinance',this.options.owners?.nestfinance);
          if(settings.enabled){
            const history=await this.options.messages.listConversation({...scope,limit:40});
            const answer=await this.options.routes.advanceFinanceIntake({...scope,eventId:id,occurredAt:original.occurredAt,
              ...(isEcosystemNavigation(original.body??'')?{kind:'reset' as const}:{kind:'answer' as const,utterance:original.body??'',replyToProviderId:original.replyToMessageId,
                latestOutboundProviderId:latestFinanceOutbound(history,{...scope,senderRef:event.from,recipientRef:event.phoneNumberId},Date.parse(original.occurredAt))})},+now);
            if(answer?.kind==='reply'){
              const latest=await this.options.threads.load(scope);
              if(latest?.lastEvidenceRef!==evidenceRef||latest.mode==='human'||latest.assignedTo||['resolved','archived'].includes(latest.status))continue;
              if(await send('finance-continuation-'+id,answer.text))await this.commands.waitForPerson({...scope,requestId:'wa-20-finance-continuation-'+id,evidenceRef,reasonCode:'finance_intake_topic_acknowledged'});
              continue;
            }
          }
        }catch{/* Never treat an unavailable dialogue store as authorization. */}
      }
      // Financial intake precedes generic media fallback and reopened-session menus.
      // Only signed, durably recorded current inbound and same-contact history
      // inform a question; no domain read, amount disclosure or write is allowed.
      if(this.options.financeContextualIntakeEnabled && !numeric && !event.lumeviaAd && !event.interactiveReply &&
          thread.mode!=='human' && !thread.assignedTo &&
          (!thread.supportContext || thread.supportContext.product==='nestfinance') &&
          !isEcosystemNavigation(original.body??'') &&
          (['image','document','audio'].includes(original.messageType) && original.media ||
            original.messageType==='text' && /[\d]|\b(?:d[ií]zimos?|ofertas?|contagem|comprovantes?|extrato|pagamento|paguei|recebi|gastei|transferi|despesa|receita)\b/i.test(original.body??''))) {
        let question: ReturnType<typeof financeContextualQuestion>=null;
        try {
          const settings=(await this.options.settingsStore?.read({organizationId:scope.organizationId,product:'nestfinance'}))?.settings??defaultAgentSettings('nestfinance',this.options.owners?.nestfinance);
          if(settings.enabled){
            const history=await this.options.messages.listConversation({...scope,limit:40});
            question=financeContextualQuestion({scope:{...scope,senderRef:event.from,recipientRef:event.phoneNumberId},current:original,history,nowMs:+now,locale:localeFromText(original.body??event.text??''),transcript:rawEvent.messageType==='audio'?rawEvent.text:undefined,productHint:thread.supportContext?.product});
          }
        }catch{/* Fail closed to existing routing, never fabricate recognition. */}
        if(question){
          // An explicitly described count may receive an authoritative preview
          // of the sender's own assigned session. Never use a filename/history
          // as amounts, and never submit from this advisory path.
          if(question.intent==='count'&&question.source==='current'&&this.options.financeCountPreview&&
            (original.messageType==='text'||original.messageType==='audio'&&rawEvent.messageType==='audio'&&rawEvent.text)){
            let preview:string|null=null;
            try{preview=await this.options.financeCountPreview({...rawEvent,text:original.messageType==='text'?original.body:rawEvent.text});}catch{/* fall back to topic clarification */}
            if(preview){
              const fresh=await this.options.threads.load(scope);
              if(fresh?.lastEvidenceRef!==evidenceRef||fresh.mode==='human'||fresh.assignedTo||['resolved','archived'].includes(fresh.status))continue;
              if(await send('finance-own-count-preview-'+id,preview)){
                await this.commands.recordSupportContext({...scope,requestId:'wa-20-finance-context-'+id,evidenceRef,supportContext:{product:'nestfinance',source:thread.supportContext?.source??'whatsapp',topic:'help'}});
                await this.commands.waitForPerson({...scope,requestId:'wa-20-finance-preview-'+id,evidenceRef,reasonCode:'finance_count_advisory_review_required'});
              }
              continue;
            }
          }
          const latest=await this.options.threads.load(scope);
          if(latest?.lastEvidenceRef!==evidenceRef||latest.mode==='human'||latest.assignedTo||['resolved','archived'].includes(latest.status))continue;
          let promptProviderId='';
          if(await send('finance-context-'+id,question.text,undefined,value=>{promptProviderId=value;})){
            if(promptProviderId&&this.options.routes.advanceFinanceIntake){
              try{
                await this.options.routes.advanceFinanceIntake({...scope,eventId:id,occurredAt:original.occurredAt,kind:'record',
                  sourceEvidenceRef:evidenceRef,promptProviderId,intent:question.intent,locale:localeFromText(original.body??event.text??'')},+now);
              }catch{/* No confirmation can be bound when persistence fails. */}
            }
            await this.commands.recordSupportContext({...scope,requestId:'wa-20-finance-context-'+id,evidenceRef,supportContext:{product:'nestfinance',source:thread.supportContext?.source??'whatsapp',topic:'help'}});
            await this.commands.waitForPerson({...scope,requestId:'wa-20-finance-question-'+id,evidenceRef,reasonCode:'finance_contextual_intake_clarification'});
          }
          continue;
        }
      }
      const trackedGreeting=!justReopened&&event.messageType==='text'&&isBareGreeting(original.body??'')&&!!thread.supportContext&&['ad','website','app','hub'].includes(thread.supportContext.source);
      // The branded intake owns follow-up greetings from tracked sales leads.
      // Never interrupt it with a generic app picker or a second queue message.
      if(trackedGreeting&&(thread.supportContext?.product==='lumevia'||thread.mode==='human'||thread.assignedTo))continue;
      // An unassigned human queue is not a black hole. Preserve the request
      // while offering an explicit, reversible way to end this chat.
      if(event.messageType==='text'&&isEcosystemNavigation(original.body??'')&&thread.mode==='human'&&!thread.assignedTo){
        await send('session-pending-'+id,closeCopy[localeFromText(original.body??'')].pending);
        continue;
      }
      if(!trackedGreeting&&event.messageType==='text' && (isEcosystemNavigation(original.body??'')||justReopened) && thread.mode!=='human' && !thread.assignedTo) {
        const decision=await this.options.routes.decide({...scope,eventId:id,occurredAt:original.occurredAt,text:justReopened?'menu geral':original.body??''},now.getTime(),this.options.originSecret);
        if(!decision||decision.kind!=='clarify')continue;
        if(justReopened)await this.options.routes.resetMusicDialogue?.({...scope,eventId:id,occurredAt:original.occurredAt},now.getTime());
        const menu=connectProductMenu(id,localeFromText(original.body??''));
        if(await send('product-route-'+id,menu.text,menu.interactive))await this.commands.waitForPerson({...scope,requestId:'wa-20-product-clarify-'+id,evidenceRef,reasonCode:'product_clarification_required'});
        continue;
      }
      const ecosystemSelection = event.interactiveReply?.id.startsWith('cn:');
      let selected: ProductMenuChoice | undefined=trackedGreeting?thread.supportContext?.product:undefined;
      let selectedLocale: ReturnType<typeof localeFromText> | undefined=trackedGreeting?localeFromText(original.body??''):undefined;
      let supportAction: ProductSupportAction | undefined;
      let musicHuman = false;
      // A native reply is a public routing choice only. Bind it to the actual
      // latest outbound menu, same tenant/phone, and a short validity window.
      if ((ecosystemSelection || event.interactiveReply?.id.endsWith(':human') || event.messageType === 'text' && /^(?:[1-8]|12)[.)]?$/.test((original.body ?? '').trim())) &&
          thread.mode !== 'human' && thread.assignedTo?.type !== 'user' && this.options.messages.listConversation) {
        const history = await this.options.messages.listConversation({...scope,limit:20});
        const parent = [...history].reverse().find(message => message.channel === 'whatsapp' && message.direction === 'outbound' &&
          message.organizationId === scope.organizationId && message.conversationId === scope.conversationId &&
          message.senderRef === event.phoneNumberId && message.recipientRef === event.from);
        const menu = parent && parseConnectMenu(parent.messageType);
        const supportMenu = parent && parseProductSupportMenu(parent.messageType);
        const menuAge = parent ? now.getTime() - Date.parse(parent.occurredAt) : NaN;
        if (parent && Number.isFinite(menuAge) && menuAge >= -30000 && menuAge < (menu ? SESSION_IDLE_MS : 15*60000) &&
          (!event.interactiveReply || event.interactiveReply.parentMessageId === parent.providerMessageId)) {
          const value = event.interactiveReply?.id ?? original.body ?? '';
          if (menu) {
            const choice = connectMenuChoice(menu,value,Boolean(event.interactiveReply));
            if (choice === 'human') {
              await this.commands.requestHumanReview({...scope,requestId:'wa-20-general-human-'+id,evidenceRef,reasonCode:'public_menu_human_requested'});
              await acknowledgeReview('product-human-'+id, {
                'pt-BR':'Claro! Encaminhei sua conversa para nossa equipe. Conte por aqui como podemos ajudar você.',
                'en-US':'Of course! I have forwarded your conversation to our team. Tell us how we can help.',
                'es-ES':'¡Claro! He enviado tu conversación a nuestro equipo. Cuéntanos cómo podemos ayudarte.',
              }[menu.locale]);
              continue;
            }
            if (!choice) {
              const freshMenu = connectProductMenu(id,menu.locale);
              if(await send('product-menu-refresh-'+id,freshMenu.text,freshMenu.interactive)) await this.commands.waitForPerson({...scope,requestId:'wa-20-menu-refresh-'+id,evidenceRef,reasonCode:'product_clarification_required'});
              continue;
            }
            selected = choice;
            selectedLocale = menu.locale;
          } else if (supportMenu && thread.supportContext?.product===supportMenu.product) {
            supportAction=productSupportChoice(supportMenu,value,Boolean(event.interactiveReply));
            if(supportAction){selected=supportMenu.product;selectedLocale=supportMenu.locale;}
          } else if (/^ms-menu:ms-[a-f0-9]{32}$/.test(parent.messageType) &&
            /(?:^|\n)12\. (?:Falar com a equipe|Talk to the team|Hablar con el equipo)/.test(parent.body??'') &&
            (value===parent.messageType.replace('ms-menu:ms-','ms:')+':human'||!event.interactiveReply&&/^12[.)]?$/.test(value.trim()))) {
            selected='musicscale';musicHuman=true;supportAction='human';
            selectedLocale=localeFromText(parent.body??'');
          }
        }
        if (menu && !selected && !event.interactiveReply && numeric) {
          const freshMenu = connectProductMenu(id,menu.locale);
          if(await send('product-menu-refresh-'+id,freshMenu.text,freshMenu.interactive)) await this.commands.waitForPerson({...scope,requestId:'wa-20-menu-refresh-'+id,evidenceRef,reasonCode:'product_clarification_required'});
          continue;
        }
      }
      if ((ecosystemSelection || event.interactiveReply?.id.endsWith(':human')) && !selected) continue;
      if (selected && supportAction === 'back') {
        const menu=connectProductMenu(id,selectedLocale??'pt-BR');
        if(await send('product-menu-'+id,menu.text,menu.interactive)) await this.commands.waitForPerson({...scope,requestId:'wa-20-menu-back-'+id,evidenceRef,reasonCode:'product_clarification_required'});
        continue;
      }
      if (selected && supportAction && supportAction!=='back') {
        const locale=selectedLocale??'pt-BR', context:SupportContext={product:selected,source:thread.supportContext?.product===selected?thread.supportContext.source:'whatsapp',topic:supportAction==='error'?'error':supportAction==='billing'?'billing':supportAction==='access'?'access':'help'};
        if (supportAction==='overview'||supportAction==='access') {
          const official:Partial<Record<ProductMenuChoice,string>>={musicscale:'https://musicscale.millionsnest.com',nestfinance:'https://nestfinance.millionsnest.com',nestjourney:'https://nestjourney.millionsnest.com',nestbalance:'https://nestbalance.millionsnest.com',lumevia:'https://lumevia.millionsnest.com',hub:'https://www.millionsnest.com'};
          const url=official[selected]??official.hub!;
          const answer=supportAction==='overview'
            ? (Object.hasOwn(CONNECT_PRODUCTS,selected)?publicProductSupportReply(selected as ConnectProduct,'O que é '+SUPPORT_PRODUCTS[selected],locale):publicSupportOverview(selected,locale))??SUPPORT_PRODUCTS[selected]+' · '+url
            : ({'pt-BR':'Entre com sua conta pelo endereço oficial: ','en-US':'Sign in at the official address: ','es-ES':'Inicia sesión en el sitio oficial: '}[locale])+url;
          const menu=productSupportMenu(id,selected,locale,answer);
          if(await send('product-menu-'+id,menu.text,menu.interactive)) await this.commands.waitForPerson({...scope,requestId:'wa-20-menu-info-'+id,evidenceRef,reasonCode:'public_product_information'});
          continue;
        }
        // A handoff is explicit and includes the selected product and topic.
        // Do not route generic support around the existing verified owner for MusicScale.
        if(!musicHuman) {
          await this.commands.recordSupportContext({...scope,requestId:'wa-20-menu-context-'+id,evidenceRef,supportContext:context});
          await this.commands.requestHumanReview({...scope,requestId:'wa-20-menu-review-'+id,evidenceRef,reasonCode:'support_'+selected+'_'+context.topic});
          const latest=await this.options.threads.load(scope);
          if(latest?.lastEvidenceRef===evidenceRef&&latest.status==='waiting_team'&&!latest.assignedTo) await send('product-menu-'+id,supportQueueReply(context,{'pt-BR':'Olá','en-US':'Hello','es-ES':'Hola'}[locale]));
          continue;
        }
      }
      if (selected && !Object.hasOwn(CONNECT_PRODUCTS, selected)) {
        const locale = selectedLocale ?? 'pt-BR';
        const context: SupportContext = thread.supportContext?.product===selected?thread.supportContext:{ product: selected, source:'whatsapp', topic:'help' };
        if (context) await this.commands.recordSupportContext({...scope,requestId:'wa-20-menu-context-'+id,evidenceRef,supportContext:context});
        if (context.product === 'lumevia' && locale === 'pt-BR' && this.options.registry.size === 1) {
          await this.commands.requestHumanReview({...scope,requestId:'wa-20-menu-review-'+id,evidenceRef,reasonCode:'support_lumevia_help'});
          const latest=await this.options.threads.load(scope);
          if(latest?.lastEvidenceRef!==evidenceRef||latest.status!=='waiting_team'||latest.assignedTo)continue;
          const reply = lumeviaInteractiveReply({text:'Lumévia',context,choice:'menu',stale:false,newQuote:false,catalog:null});
          await send('product-menu-'+id,reply.text,reply.interactive);
        } else {
          const menu=productSupportMenu(id,selected,locale);
          if(await send('product-menu-'+id,menu.text,menu.interactive)) await this.commands.waitForPerson({...scope,requestId:'wa-20-menu-open-'+id,evidenceRef,reasonCode:'product_support_menu'});
        }
        continue;
      }
      const musicSelection = !musicHuman && this.options.musicDialogueEnabled && event.interactiveReply?.id.startsWith('ms:');
      const interpretedAudio = this.options.musicDialogueEnabled && event.messageType === 'audio' && Boolean(event.text);
      if (!selected && !musicSelection && ((event.messageType !== 'text' && !interpretedAudio) || !event.text)) {
        if (thread.mode !== 'human' && thread.assignedTo?.type !== 'user') {
          await this.commands.requestHumanReview({
            ...scope, requestId: `wa-20-product-media-${id}`, evidenceRef,
            reasonCode: hasStoredContent ? 'whatsapp_content_human_review' : 'whatsapp_content_missing',
          });
        }
        if (!hasStoredContent && (thread.mode !== 'human' || event.lumeviaAd && thread.supportContext?.source === 'ad')) {
          await acknowledgeReview(`product-media-${id}`, supportResendReply(thread.supportContext?.product, 'pt-BR'));
        }
        continue;
      }
      const decision = await this.options.routes.decide({ ...scope, eventId: id, occurredAt: original.occurredAt, text: selected ?? (musicSelection ? 'menu' : interpretedAudio ? event.text ?? '' : original.body ?? '') }, now.getTime(), this.options.originSecret);
      if (!decision || thread.mode === 'human' || thread.assignedTo?.type === 'user') continue;
      const body = selected ?? (musicSelection ? 'menu' : interpretedAudio ? event.text ?? '' : original.body ?? '');
      const rawQuestion = body.replace(/\[mn-(?:origin|support):[^\]]*\]/g, '').trim();
      const menuEntry = Boolean(selected) || decision.source === 'menu_selection' || decision.source === 'support_entry' && parseSupportContext(body)?.topic === 'help';
      const locale = selectedLocale ?? localeFromText(rawQuestion);
      const menuQuestion = { 'pt-BR': 'Como você pode me ajudar?', 'en-US': 'How can you help?', 'es-ES': '¿Cómo puedes ayudar?' };
      const clean = musicHuman ? 'falar com atendente' : selected ? (selected === 'musicscale' ? 'menu' : menuQuestion[locale]) : menuEntry && (decision.source === 'menu_selection' || /^(?:ol[aá]! preciso de atendimento sobre|hello! i need support with|¡hola! necesito ayuda con)/i.test(rawQuestion))
        ? menuQuestion[locale] : rawQuestion;
      const product = decision.product;
      if (decision.kind === 'route' && product && thread.supportContext?.product !== product) {
        await this.commands.recordSupportContext({
          ...scope, requestId: 'wa-20-route-context-' + id, evidenceRef,
          supportContext: { product, source: decision.source === 'signed_origin' ? 'app' : 'whatsapp', topic: 'help' },
        });
      }
      let settings: ProductAgentSettings | null = null;
      if (decision.kind === 'route' && product) {
        try {
          settings = (await this.options.settingsStore?.read({ organizationId: scope.organizationId, product }))?.settings ?? defaultAgentSettings(product, this.options.owners?.[product]);
        } catch {
          // An unavailable configuration cannot silently re-enable a disabled
          // agent or forward a private query. Preserve the inbound and queue it.
          await this.commands.requestHumanReview({ ...scope, requestId: `wa-20-product-config-${id}`, evidenceRef, reasonCode: 'product_agent_configuration_unavailable' });
          await acknowledgeReview(`product-config-${id}`, {
            'pt-BR': 'Recebi sua mensagem! Não consegui consultar o atendimento deste aplicativo agora. Deixei a conversa registrada para a equipe continuar com você.',
            'en-US': 'I received your message! This app’s automated support is unavailable right now. I’ve recorded the conversation for our team.',
            'es-ES': '¡Recibí tu mensaje! La atención automática de esta aplicación no está disponible ahora. He registrado la conversación para nuestro equipo.',
          }[locale]);
          continue;
        }
      }
      if (selected && !musicHuman && product && product !== 'musicscale' && settings?.enabled) {
        const menu=productSupportMenu(id,selected,locale);
        if(await send('product-menu-'+id,menu.text,menu.interactive)) await this.commands.waitForPerson({...scope,requestId:'wa-20-menu-open-'+id,evidenceRef,reasonCode:'product_support_menu'});
        continue;
      }
      if (musicSelection) {
        if (settings?.enabled && decision.kind === 'route' && product === 'musicscale') pass.push({ ...event, text: 'menu' });
        continue;
      }
      const musicQuestion = musicScheduleShortcut(clean);
      if (settings?.enabled && product === 'musicscale' && this.options.musicDialogueEnabled
        && !musicHuman && (menuEntry && clean !== rawQuestion || /^(?:oi+|ol[aá]+|opa|bom dia|boa tarde|boa noite|hello|hi|hola|menu|op[cç][oõ]es|music[ -]?scale)[ .!?]*$/i.test(clean))) {
        pass.push({ ...event, text: clean });
        continue;
      }
      const understanding = understandConnectQuestion(musicQuestion, true);
      if (settings?.enabled && decision.kind === 'route' && product === 'musicscale' && understanding.clarification && !this.options.musicDialogueEnabled) {
        if (await send(`product-guidance-${id}`, questionGuidance(understanding.clarification, localeFromText(clean), true))) await this.commands.waitForPerson({ ...scope, requestId: `wa-20-product-guidance-${id}`, evidenceRef, reasonCode: 'music_query_clarification_required' });
        continue;
      }
      if (settings?.enabled && decision.kind === 'route' && product === 'musicscale' &&
          (understanding.intent !== 'unknown' || requestsWhatsAppLink(clean) || this.options.musicDialogueEnabled && (requestsScaleHistory(clean) || attendanceIntent(clean)))) {
        pass.push({ ...event, text: clean });
        continue;
      }
      if (settings?.enabled && decision.kind === 'route' && product) {
        const answer = publicProductSupportReply(product, clean, localeFromText(rawQuestion), settings);
        if (answer) {
          if (await send(`product-agent-${id}`, answer)) await this.commands.waitForPerson({ ...scope, requestId: `wa-20-product-agent-${id}`, evidenceRef, reasonCode: `product_${product}_public_support_v1_answered` });
          continue;
        }
      }
      // Public official/domain answers above always take precedence. Only a separately
      // approved exact FAQ can be sent; do not override human ownership or signed/menu intents.
      if(settings?.enabled&&decision.kind==='route'&&product==='musicscale'&&thread.supportContext?.product==='musicscale'&&thread.supportContext.topic==='help'&&event.messageType==='text'&&!menuEntry&&!selected&&!musicHuman&&!event.interactiveReply&&this.options.findApprovedAutomatic){
        let entry:InboxKnowledgeEntry|null=null;
        try{entry=await this.options.findApprovedAutomatic({organizationId:scope.organizationId,product},clean);}catch{/* Existing fallback remains authoritative. */}
        if(entry){
          const latest=await this.options.threads.load(scope);
          if(latest?.lastEvidenceRef===evidenceRef&&latest.mode!=='human'&&!latest.assignedTo&&latest.supportContext?.product===product&&!['resolved','archived'].includes(latest.status)){
            const signature=supportTeamName(product,locale);
            const answer=entry.answer.endsWith(signature)?entry.answer:entry.answer+'\n\n'+signature;
            if(await send('product-approved-'+id,answer))await this.commands.waitForPerson({...scope,requestId:'wa-20-product-approved-'+id,evidenceRef,reasonCode:'approved_public_faq'});
            continue;
          }
          continue;
        }
      }
      if (settings?.enabled && decision.kind === 'route' && product === 'musicscale' &&
          !/\b(atendente|humano|humana|human|persona|parar|pare|stop|sair|cancelar|unsubscribe)\b/i.test(clean)) {
        if (this.options.musicDialogueEnabled) {
          pass.push({ ...event, text: clean });
          continue;
        }
        if (await send(`product-options-${id}`, questionGuidance('unknown', localeFromText(clean)))) await this.commands.waitForPerson({ ...scope, requestId: `wa-20-product-options-${id}`, evidenceRef, reasonCode: 'music_query_options_offered' });
        continue;
      }
      if (decision.kind === 'route' && product) {
        const owner = settings?.ownerUid;
        let verifiedOwner = false;
        if (owner) {
          try { verifiedOwner = await this.options.directory.verify({ organizationId: scope.organizationId, uid: owner }); }
          catch { /* Unavailable directory cannot authorize an assignee. Queue for human review. */ }
        }
        if (owner && verifiedOwner) {
          await this.commands.handoff({ ...scope, requestId: `wa-20-product-handoff-${id}`, evidenceRef,
            assigneeType: 'user', assigneeRef: owner, reasonCode: `product_${product}_human_required` });
        } else {
          await this.commands.requestHumanReview({ ...scope, requestId: `wa-20-product-review-${id}`, evidenceRef,
            reasonCode: `product_${product}_owner_unavailable` });
        }
      }
      const labels = {
        'pt-BR': { human: 'Entendi! Sua solicitação sobre {product} precisa de atendimento humano e já está registrada para nossa equipe. Pode me contar mais detalhes por aqui, sem enviar senhas ou códigos de acesso.' },
        'en-US': { human: 'Your {product} request needs human support. It is recorded in this conversation for the team to follow up.' },
        'es-ES': { human: 'Tu solicitud de {product} necesita atención humana. Está registrada en esta conversación para que el equipo la atienda.' },
      };
      // Acquisition context is a UX hint only, never a grant to domain data.
      // Ambiguous questions in a tracked app get one focused clarification,
      // not a fresh ecosystem catalogue. Explicit switch commands above still work.
      const tracked=thread.supportContext&&['ad','website','app','hub'].includes(thread.supportContext.source)?thread.supportContext:null;
      if(decision.kind==='clarify'&&tracked){
        const name=SUPPORT_PRODUCTS[tracked.product];
        const clarify={
          'pt-BR':`Só para eu entender direitinho: sua dúvida é sobre ${name}? Pode me contar o que precisa ou dizer se quer falar com a equipe.`,
          'en-US':`Just to make sure: is your question about ${name}? Tell me what you need or ask to speak with our team.`,
          'es-ES':`Solo para entenderte bien: ¿tu consulta es sobre ${name}? Cuéntame qué necesitas o pide hablar con el equipo.`,
        }[locale];
        if(await send(`product-context-clarify-${id}`,clarify+'\n\n'+supportTeamName(tracked.product,locale)))await this.commands.waitForPerson({...scope,requestId:'wa-20-product-clarify-'+id,evidenceRef,reasonCode:'product_context_clarification_required'});
        continue;
      }
      const menu = decision.kind === 'clarify' ? connectProductMenu(id, locale) : null;
      const text = menu?.text ?? labels[locale].human.replace('{product}', CONNECT_PRODUCTS[product!].label) + '\n\n' + supportTeamName(product ?? undefined, locale);
      const delivered = await send(`product-route-${id}`, text, menu?.interactive);
      if (delivered && decision.kind === 'clarify') {
        await this.commands.waitForPerson({ ...scope, requestId: `wa-20-product-clarify-${id}`, evidenceRef, reasonCode: 'product_clarification_required' });
      }
    }
    return pass;
  }
}
