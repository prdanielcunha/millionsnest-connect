import { createConnectUsageProxy, CONNECT_USAGE_PROXY_PATH, CONNECT_USAGE_SCOPE_PROXY_PATH, CONNECT_USAGE_HISTORY_PROXY_PATH } from '../core/runtime/connectUsageProxy';
import { WhatsAppIdleSessionSweep } from '../core/routing/whatsappSessionLifecycle';
import { MusicScaleAttendanceHttpTool } from '../core/runtime/musicScaleAttendanceHttpTool';
import { HubLumeviaPricingStore } from '../core/routing/hubLumeviaPricingStore';
import { type LumeviaCatalog } from '../core/routing/lumeviaPricing';
import { createPublicSupportContactHttpHandler } from '../core/routing/publicSupportContactHttpHandler';
import { resolveExecutionSecretBundle } from './executionSecretBundle';
import { createNestFinanceCountAssistHttpHandler,createNestFinanceCountSessionsHttpHandler } from '../core/runtime/nestFinanceCountAssistHttpHandler';
import { createNestFinancePendingDocumentsHttpHandler, createNestFinanceEntitiesHttpHandler, createNestFinanceCertifiedBalanceHttpHandler } from '../core/runtime/nestFinancePendingDocumentsHttpHandler';
import { homologationReadOnly } from './homologationReadOnly';
import { createSupportOriginHttpHandler } from '../core/routing/supportOriginHttpHandler';
import { createSupportDraftHttpHandler } from '../core/routing/supportDraftHttpHandler';
import { FirestoreAutomationJobStore, InternalAutomationWorker, validateAutomationEvent } from '../core/automations/eventJobs';
import { createJourneyEventAuthority } from '../core/automations/journeyEventAuthority';
import { createInternalAlertExecutor } from '../core/automations/internalAlertExecutor';
import { FirestoreInboundAlertCatchup } from '../core/automations/inboundAlertOutbox';
import { createAutomationEventHandler, createAutomationWorkerHandler, createAutomationJobsReadHandler } from '../core/automations/automationEventHttp';
import { createAssistantCaseHandler } from '../core/support/assistantCaseHttp';
import { createMessageEvidenceRef, createConversationIdFromChannelIdentity, createProviderMessageIndexId } from '../core/inbox/messageContentStore';
import { FirestoreProductRouteStore } from '../core/routing/firestoreProductRouteStore';
import { WhatsAppProductRouting } from '../core/routing/whatsappProductRouting';
import { parseProductSupportOwners } from '../core/routing/productRouting';
import { createProductAgentProfilesHandler, createProductAgentSettingsHandler } from '../core/agents/productAgentProfilesHttp';
import { FirestoreProductAgentSettingsStore } from '../core/agents/firestoreProductAgentSettingsStore';
import { FirestorePushStore } from '../core/push/firestorePushStore';
import { InboxFollowUpSweep } from '../core/push/inboxFollowUpSweep';
import { InboxPushService, createWebPushSender } from '../core/push/inboxPushService';
import { createPushRouter } from '../core/push/pushHttpRouter';
import express from 'express';
import {
  ConnectCoreService,
  type CanonicalContextProvider,
} from '../core/runtime/connectCore';
import { createConnectCoreHttpHandler } from '../core/runtime/connectCoreHttpHandler';
import { MusicScaleHistoryHttpTool } from '../core/runtime/musicScaleHistoryHttpTool';
import { createConnectCoreRuntime } from '../core/runtime/connectCoreRuntimeFactory';
import { createConnectSessionHttpHandler } from '../core/runtime/connectSessionHttpHandler';
import { HubSessionContextHttpProvider } from '../core/runtime/hubSessionContextHttpProvider';
import { createOutboundDeliveryHttpHandler } from '../core/runtime/outboundDeliveryHttpHandler';
import { createNestJourneyFollowupContextHttpHandler } from '../core/runtime/nestJourneyFollowupContextHttpHandler';
import { createJourneyTemplateDispatchHandler,createJourneyTemplateReadinessHandler,isJourneyTemplateDispatchConfigured } from '../core/runtime/nestJourneyTemplateDispatchHttpHandler';
import { createConnectChannelReadinessHttpHandler } from '../core/runtime/connectChannelReadinessHttpHandler';
import {
  createWhatsAppWebhookIngressHandler,
  createWhatsAppWebhookVerificationHandler,
} from '../core/runtime/whatsappOfficialWebhookHttpHandler';
import {
  probeConnectRuntimeFirestoreReadiness,
  type ConnectRuntimeFirestoreReadiness,
} from '../core/runtime/firestoreRuntimeReadiness';
import {
  createConnectInboxThreadCommandHttpHandler,
  createConnectInboxThreadReadHttpHandler,
} from '../core/runtime/connectInboxThreadHttpHandler';
import { createConnectInboxReadinessHttpHandler } from '../core/runtime/connectInboxReadinessHttpHandler';
import {
  createConnectInboxConversationListHttpHandler,
  createConnectInboxContactSearchHttpHandler,
  createConnectInboxMessageListHttpHandler,
  createConnectInboxMediaHttpHandler,
} from '../core/runtime/connectInboxQueryHttpHandler';
import { createConnectInboxHumanReplyHttpHandler } from '../core/runtime/connectInboxHumanReplyHttpHandler';
import { createConnectOperationalReadinessHttpHandler } from '../core/runtime/connectOperationalReadinessHttpHandler';
import { FirestoreConnectThreadStore } from '../core/inbox/firestoreThreadStore';
import { ReadinessGatedConnectThreadStore } from '../core/inbox/readinessGatedThreadStore';
import type { ConnectThreadStore } from '../core/inbox/threadStore';
import {
  FirestoreMessageContentStore,
} from '../core/inbox/firestoreMessageContentStore';
import type { ConnectMessageContentStore } from '../core/inbox/messageContentStore';
import type { InboxContactProfileStore } from '../core/inbox/inboxContactProfileStore';
import { FirestoreInboxContactProfileStore } from '../core/inbox/firestoreInboxContactProfileStore';
import type { InboxInternalNoteStore } from '../core/inbox/inboxInternalNoteStore';
import { FirestoreInboxInternalNoteStore } from '../core/inbox/firestoreInboxInternalNoteStore';
import { HubFirestoreInboxOperatorDirectory, type ConnectInboxOperatorDirectory } from '../core/inbox/hubFirestoreInboxOperatorDirectory';
import { createConnectInboxOperatorDirectoryHttpHandler } from '../core/runtime/connectInboxOperatorDirectoryHttpHandler';
import { createInboxInternalNoteHttpHandler } from '../core/runtime/connectInboxInternalNoteHttpHandler';
import {createInboxKnowledgeHandler} from '../core/runtime/connectInboxKnowledgeHttpHandler';
import {FirestoreInboxKnowledgeStore} from '../core/inbox/firestoreInboxKnowledgeStore';
import { WhatsAppInboxIngestor } from '../core/inbox/whatsappInboxIngestor';
import { readTelegramConfig,createTelegramWebhook,createTelegramReplyChannel } from '../core/channels/telegram';
import { createInstagramHumanReplyChannel } from '../core/channels/instagramReply';
import { createInstagramDirectHandlers, readInstagramDirectConfig } from '../core/channels/instagramDirect';
import { HumanReplyService } from '../core/inbox/humanReplyService';
import { FirestoreHumanReplyDispatchStore } from '../core/inbox/firestoreHumanReplyDispatchStore';
import {
  createMetaWhatsAppProviderFromEnv,
  isWhatsAppHumanReplyConfigured,
} from '../core/channels/metaWhatsAppProvider';
import {
  WhatsAppConnectionRegistry,
  parseWhatsAppConnectionBindings,
} from '../core/channels/whatsappConnectionRegistry';
import { FirestoreWhatsAppChannelIdentityBindingStore } from '../core/channels/firestoreWhatsAppChannelIdentityBindingStore';
import { FirestoreAssistReplyDispatchStore } from '../core/inbox/firestoreAssistReplyDispatchStore';
import { WhatsAppAssistReplyService } from '../core/inbox/whatsappAssistReplyService';
import {
  FirebaseCustomTokenExchanger,
  HubChannelGrantHttpClient,
} from '../core/runtime/hubChannelGrantHttpClient';
import { createLocalWhatsAppVoiceTranscriber } from '../core/runtime/localWhatsAppVoiceTranscriber';
import { WhatsAppAssistOrchestrator } from '../core/runtime/whatsappAssistOrchestrator';
import { createConnectChannelLinkConfirmHttpHandler } from '../core/runtime/connectChannelLinkHttpHandler';
import { FirestorePersonalVault } from '../personal/storage/firestorePersonalVault';
import { PersonalRadarService } from '../personal/radar/personalRadarService';
import { createPersonalRadarRouter } from '../personal/radar/personalRadarHttp';
import { RadarCloudSyncService } from '../personal/radar/radarCloudSyncService';
import { createRadarCloudSyncRouter } from '../personal/radar/radarCloudSyncHttp';
import { PersonalSourcesService } from '../personal/sources/personalSourcesService';
import { createPersonalSourcesRouter } from '../personal/sources/personalSourcesHttp';
import { PersonalIntelligenceService } from '../personal/intelligence/personalIntelligenceService';
import { createPersonalIntelligenceRouter } from '../personal/intelligence/personalIntelligenceHttp';

export interface CreateConnectServerOptions {
  core?: ConnectCoreService;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  inboxContextProvider?: CanonicalContextProvider;
  inboxStore?: ConnectThreadStore;
  inboxMessageContentStore?: ConnectMessageContentStore;
  inboxContactProfileStore?: InboxContactProfileStore;
  inboxInternalNoteStore?: InboxInternalNoteStore;
  inboxOperatorDirectory?: ConnectInboxOperatorDirectory;
  whatsappConnectionRegistry?: WhatsAppConnectionRegistry;
  inboxStorageReadinessProbe?: () => Promise<ConnectRuntimeFirestoreReadiness>;
  logger?: {
    info(message: string, meta?: Record<string, unknown>): void;
    warn?(message: string, meta?: Record<string, unknown>): void;
    error?(message: string, meta?: Record<string, unknown>): void;
  };
}

/**
 * MillionsNest Connect server composition root.
 *
 * Hub remains the identity/RBAC authority, MusicScale revalidates its own reads,
 * and Personal Sources use the caller's Firebase bearer against owner-scoped
 * Firestore Rules. Relationship Intelligence stays inside that same owner-only
 * vault and never auto-promotes personal contacts into an organization CRM.
 */
export function createConnectServer(options: CreateConnectServerOptions = {}) {
  const app = express();
  const logger = options.logger ?? console;
  const env = resolveExecutionSecretBundle(options.env ?? process.env);
  if (env.CONNECT_HOMOLOGATION_READ_ONLY === 'true') app.use(homologationReadOnly);
  const releaseSha = env.CONNECT_RELEASE_SHA?.trim();
  const storageReadinessProbeEnabled =
    env.CONNECT_STORAGE_READINESS_PROBE_ENABLED?.trim().toLowerCase() === 'true';
  const durableInboxEnabled =
    env.CONNECT_INBOX_DURABLE_ENABLED?.trim().toLowerCase() === 'true';
  const messageContentEnabled =
    env.CONNECT_INBOX_MESSAGE_CONTENT_ENABLED?.trim().toLowerCase() === 'true';
  const whatsappIngestionEnabled =
    env.CONNECT_WHATSAPP_INGESTION_ENABLED?.trim().toLowerCase() === 'true';
  const whatsappAssistEnabled =
    env.CONNECT_WHATSAPP_ASSIST_ENABLED?.trim().toLowerCase() === 'true';
  let core = options.core ?? null;
  let handler: ReturnType<typeof createConnectCoreHttpHandler> | null = core
    ? createConnectCoreHttpHandler(core)
    : null;

  let sessionHandler: ReturnType<typeof createConnectSessionHttpHandler> | null = null;
  let outboundValidationHandler: ReturnType<typeof createOutboundDeliveryHttpHandler> | null = null;
  let journeyFollowupHandler: ReturnType<typeof createNestJourneyFollowupContextHttpHandler> | null = null;
  let journeyTemplateHandler: ReturnType<typeof createJourneyTemplateDispatchHandler> | null = null;
  let journeyTemplateReadinessHandler: ReturnType<typeof createJourneyTemplateReadinessHandler> | null = null;
  let channelReadinessHandler: ReturnType<typeof createConnectChannelReadinessHttpHandler> | null = null;
  const whatsappWebhookVerificationHandler = createWhatsAppWebhookVerificationHandler({ env, logger });
  let whatsappWebhookIngressHandler = createWhatsAppWebhookIngressHandler({ env, logger });
  let telegramWebhook: ReturnType<typeof createTelegramWebhook> | null = null;
  let instagramDirect: ReturnType<typeof createInstagramDirectHandlers> | null = null;
  let whatsappIngestor: WhatsAppInboxIngestor | null = null;
  let lumeviaPricingStatus: 'disabled' | 'pending' | 'verified' | 'unavailable' = 'disabled';
  let lumeviaPricingStore: HubLumeviaPricingStore | null = null;
  let lumeviaPricingVersion:string|undefined;
  let lumeviaPricingBoot: Promise<LumeviaCatalog | null> | null = null;
  let inboundPush: InboxPushService | null = null;
  let inboxPush: InboxPushService | null = null;
  let productRouting: WhatsAppProductRouting | null = null;
  let productAgentProfilesHandler: ReturnType<typeof createProductAgentProfilesHandler> | null = null;
  let productAgentSettingsHandler: ReturnType<typeof createProductAgentSettingsHandler> | null = null;
  let supportOriginHandler: ReturnType<typeof createSupportOriginHttpHandler> | null = null;
  let publicSupportContactHandler: ReturnType<typeof createPublicSupportContactHttpHandler> | null = null;
  let supportDraftHandler: ReturnType<typeof createSupportDraftHttpHandler> | null = null;
  let automationJobs: FirestoreAutomationJobStore | null = null;
  let automationWorker: InternalAutomationWorker | null = null;
  let automationEventHandler: ReturnType<typeof createAutomationEventHandler> | null = null;
  let automationJobsReadHandler: ReturnType<typeof createAutomationJobsReadHandler> | null = null;
  let automationWorkerHandler: ReturnType<typeof createAutomationWorkerHandler> | null = null;
  let assistantCaseHandler: ReturnType<typeof createAssistantCaseHandler> | null = null;
  let pushRouter: express.Router | null = null;
  let whatsappAssistOrchestrator: WhatsAppAssistOrchestrator | null = null;
  let channelLinkConfirmHandler: ReturnType<typeof createConnectChannelLinkConfirmHttpHandler> | null = null;
  let radarCloudSyncRouter: ReturnType<typeof createRadarCloudSyncRouter> | null = null;
  let personalRadarRouter: ReturnType<typeof createPersonalRadarRouter> | null = null;
  let personalSourcesRouter: ReturnType<typeof createPersonalSourcesRouter> | null = null;
  let personalIntelligenceRouter: ReturnType<typeof createPersonalIntelligenceRouter> | null = null;
  let inboxReadHandler: ReturnType<typeof createConnectInboxThreadReadHttpHandler> | null = null;
  let inboxCommandHandler: ReturnType<typeof createConnectInboxThreadCommandHttpHandler> | null = null;
  let inboxConversationListHandler: ReturnType<typeof createConnectInboxConversationListHttpHandler> | null = null;
  let inboxContactSearchHandler: ReturnType<typeof createConnectInboxContactSearchHttpHandler> | null = null;
  let inboxMediaHandler: ReturnType<typeof createConnectInboxMediaHttpHandler> | null = null;
  let inboxAttachmentReplyHandler: ReturnType<typeof createConnectInboxHumanReplyHttpHandler> | null = null;
  let inboxAttachmentPreviewHandler: ReturnType<typeof createConnectInboxHumanReplyHttpHandler> | null = null;
  let inboxMessageListHandler: ReturnType<typeof createConnectInboxMessageListHttpHandler> | null = null;
  let inboxHumanReplyHandler: ReturnType<typeof createConnectInboxHumanReplyHttpHandler> | null = null;
  let inboxKnowledgeHandler:ReturnType<typeof createInboxKnowledgeHandler>|null=null;
  let inboxNoteHandler: ReturnType<typeof createInboxInternalNoteHttpHandler> | null = null;
  let inboxOperatorDirectoryHandler: ReturnType<typeof createConnectInboxOperatorDirectoryHttpHandler> | null = null;
  let inboxReadinessHandler: ReturnType<typeof createConnectInboxReadinessHttpHandler> | null = null;
  let operationalReadinessHandler: ReturnType<typeof createConnectOperationalReadinessHttpHandler> | null = null;
  let inboxContextProvider = options.inboxContextProvider ?? null;
  const hubOrigin = env.MILLIONSNEST_HUB_ORIGIN?.trim();
  if (hubOrigin) {
    try {
      sessionHandler = createConnectSessionHttpHandler({
        hubOrigin,
        fetchImpl: options.fetchImpl,
      });

      const personalContextProvider = new HubSessionContextHttpProvider({
        hubOrigin,
        fetchImpl: options.fetchImpl
          ? ((input: string, init: any) => options.fetchImpl!(input, init) as any)
          : undefined,
      });
      if (!inboxContextProvider) {
        inboxContextProvider = personalContextProvider;
      }
      inboxReadinessHandler = createConnectInboxReadinessHttpHandler({
        contextProvider: personalContextProvider,
        env,
        storageReadinessProbe: options.inboxStorageReadinessProbe,
      });
      operationalReadinessHandler = createConnectOperationalReadinessHttpHandler({
        contextProvider: personalContextProvider,
        env,
        storageReadinessProbe: options.inboxStorageReadinessProbe,
      });
      outboundValidationHandler = createOutboundDeliveryHttpHandler({
        contextProvider: personalContextProvider,
        env,
        logger,
      });
      journeyFollowupHandler = createNestJourneyFollowupContextHttpHandler({
        contextProvider: personalContextProvider,
        hubOrigin,
        fetchImpl: options.fetchImpl,
      });
      channelReadinessHandler = createConnectChannelReadinessHttpHandler({
        contextProvider: personalContextProvider,
        env,
        storageReadinessProbe: options.inboxStorageReadinessProbe,
      });
      const vault = new FirestorePersonalVault({
        projectId: env.FIREBASE_PROJECT_ID || env.GOOGLE_CLOUD_PROJECT || 'millionsnest',
        fetchImpl: options.fetchImpl,
      });
      const personalRadar = new PersonalRadarService(
        personalContextProvider,
        vault,
        Date.now,
        logger,
      );
      const radarCloudSync = new RadarCloudSyncService(
        personalContextProvider,
        vault,
        Date.now,
        logger,
      );
      const personalSources = new PersonalSourcesService(
        personalContextProvider,
        vault,
        personalRadar,
        Date.now,
        logger,
      );
      const personalIntelligence = new PersonalIntelligenceService(
        personalContextProvider,
        vault,
        personalSources,
        env,
        Date.now,
      );
      radarCloudSyncRouter = createRadarCloudSyncRouter(radarCloudSync, personalRadar);
      personalRadarRouter = createPersonalRadarRouter(personalRadar);
      personalSourcesRouter = createPersonalSourcesRouter(personalSources);
      personalIntelligenceRouter = createPersonalIntelligenceRouter(personalIntelligence);
    } catch (error) {
      logger.error?.('CONNECT_SESSION_CONFIGURATION_ERROR', {
        error: error instanceof Error ? error.message : 'unknown_error',
      });
    }
  }

  if (durableInboxEnabled && inboxContextProvider) {
    try {
      const projectId =
        env.FIREBASE_PROJECT_ID || env.GOOGLE_CLOUD_PROJECT || 'millionsnest';
      const durableStore = options.inboxStore ?? new FirestoreConnectThreadStore({
        projectId,
        fetchImpl: options.fetchImpl,
      });
      const readinessProbe = options.inboxStorageReadinessProbe ?? (() =>
        probeConnectRuntimeFirestoreReadiness({
          projectId,
          fetchImpl: options.fetchImpl,
        }));
      const gatedStore = new ReadinessGatedConnectThreadStore(
        durableStore,
        readinessProbe,
      );
      const operatorDirectory = options.inboxOperatorDirectory
        ?? new HubFirestoreInboxOperatorDirectory({ projectId, fetchImpl: options.fetchImpl });
      inboxOperatorDirectoryHandler = createConnectInboxOperatorDirectoryHttpHandler({
        contextProvider: inboxContextProvider, directory: operatorDirectory, threads: gatedStore,
      });
      inboxReadHandler = createConnectInboxThreadReadHttpHandler({
        contextProvider: inboxContextProvider,
        store: gatedStore,
      });
      inboxCommandHandler = createConnectInboxThreadCommandHttpHandler({
        contextProvider: inboxContextProvider,
        store: gatedStore,
        operatorDirectory,
      });

      const messageStore = messageContentEnabled
        ? options.inboxMessageContentStore
          ?? new FirestoreMessageContentStore({
            projectId,
            fetchImpl: options.fetchImpl,
          })
        : null;

      if (messageStore) {
        const telegramConfig=readTelegramConfig(env);
        if(telegramConfig)telegramWebhook=createTelegramWebhook(telegramConfig,messageStore,gatedStore);
        const instagramConfig = readInstagramDirectConfig(env);
        if (instagramConfig) instagramDirect = createInstagramDirectHandlers(instagramConfig, messageStore, gatedStore);
        const knowledgeStore=new FirestoreInboxKnowledgeStore({projectId,fetchImpl:options.fetchImpl});
        inboxKnowledgeHandler=createInboxKnowledgeHandler({contextProvider:inboxContextProvider,threadStore:gatedStore,messageStore,store:knowledgeStore});
        // Default-off privacy gate. The operator must first configure Firestore
        // TTL on expiresAt and explicitly confirm retention before enabling.
        const contactProfilesEnabled =
          env.CONNECT_INBOX_CONTACT_PROFILE_ENABLED?.trim().toLowerCase() === 'true' &&
          env.CONNECT_INBOX_CONTACT_TTL_CONFIRMED?.trim().toLowerCase() === 'true';
        const internalNotesEnabled =
          env.CONNECT_INBOX_INTERNAL_NOTES_ENABLED?.trim().toLowerCase() === 'true' &&
          env.CONNECT_INBOX_INTERNAL_NOTES_TTL_CONFIRMED?.trim().toLowerCase() === 'true';
        const internalNoteStore = internalNotesEnabled
          ? options.inboxInternalNoteStore
            ?? new FirestoreInboxInternalNoteStore({ projectId, fetchImpl: options.fetchImpl })
          : null;
        inboxNoteHandler = internalNoteStore
          ? createInboxInternalNoteHttpHandler({
              contextProvider: inboxContextProvider,
              threadStore: gatedStore,
              noteStore: internalNoteStore,
            })
          : null;

        // Caso direto do assistente MusicScale: default OFF. So compoe com
        // flag ligada, segredo proprio >=32 distinto dos demais segredos de
        // servico e notas internas habilitadas (resumo mascarado mora la).
        // Sem isso a rota responde 404 e o WhatsApp oficial continua o caminho.
        const assistantCaseSecret = env.CONNECT_SUPPORT_CASE_SECRET || '';
        if (env.CONNECT_SUPPORT_CASES_ENABLED === 'true' && internalNoteStore
          && assistantCaseSecret.length >= 32) {
          let otherSecrets: string[] = [
            env.CONNECT_SUPPORT_ORIGIN_SECRET || '',
            env.CONNECT_AUTOMATION_WORKER_SECRET || '',
          ];
          try {
            const keys = JSON.parse(env.CONNECT_AUTOMATION_SOURCE_KEYS_JSON || '{}');
            if (keys && typeof keys === 'object' && !Array.isArray(keys)) {
              otherSecrets = [...otherSecrets, ...Object.values(keys).filter((v) => typeof v === 'string') as string[]];
            }
          } catch { /* chaves de automacao invalidas nao habilitam reuso */ }
          if (otherSecrets.includes(assistantCaseSecret)) {
            logger.warn?.('CONNECT_SUPPORT_CASE_SECRET_NOT_DISTINCT');
          } else {
            assistantCaseHandler = createAssistantCaseHandler({
              threadStore: gatedStore,
              noteStore: internalNoteStore,
              secret: assistantCaseSecret,
            });
          }
        }

        const contactProfileStore = contactProfilesEnabled
          ? options.inboxContactProfileStore
            ?? new FirestoreInboxContactProfileStore({
              projectId,
              fetchImpl: options.fetchImpl,
            })
          : undefined;
        inboxConversationListHandler = createConnectInboxConversationListHttpHandler({
          contextProvider: inboxContextProvider,
          threadStore: gatedStore,
          messageStore,
          contactProfileStore,
        });
        inboxContactSearchHandler = createConnectInboxContactSearchHttpHandler({
          contextProvider: inboxContextProvider,
          threadStore: gatedStore,
          messageStore,
          contactProfileStore,
        });
        inboxMessageListHandler = createConnectInboxMessageListHttpHandler({
          contextProvider: inboxContextProvider,
          threadStore: gatedStore,
          messageStore,
        });

        let registry: WhatsAppConnectionRegistry | null = null;
        if (whatsappIngestionEnabled || isWhatsAppHumanReplyConfigured(env) || isJourneyTemplateDispatchConfigured(env)) {
          registry = options.whatsappConnectionRegistry
            ?? new WhatsAppConnectionRegistry(parseWhatsAppConnectionBindings(env));
        }

        const notifyInbound = env.CONNECT_INBOUND_PUSH_ENABLED === 'true' || env.CONNECT_WEB_PUSH_ENABLED === 'true';
        if (registry && (notifyInbound || env.CONNECT_WEB_PUSH_TEST_MODE === 'true') && env.CONNECT_WEB_PUSH_TTL_CONFIRMED === 'true' && env.CONNECT_WEB_PUSH_STORAGE_PRIVATE_CONFIRMED === 'true') {
          try {
            const publicKey = env.CONNECT_WEB_PUSH_PUBLIC_KEY || '';
            const sender = createWebPushSender(publicKey, env.CONNECT_WEB_PUSH_PRIVATE_KEY || '', env.CONNECT_WEB_PUSH_SUBJECT || '');
            const pushStore = new FirestorePushStore(projectId, options.fetchImpl);
            if (notifyInbound) inboundPush = new InboxPushService(pushStore, gatedStore, operatorDirectory, sender, registry, undefined, logger);
            if (env.CONNECT_WEB_PUSH_ENABLED === 'true') inboxPush = inboundPush;
            pushRouter = createPushRouter(inboxContextProvider, pushStore, publicKey, gatedStore, { sender, deliveryMode: notifyInbound ? 'live' : 'test', verifyOperator: input => operatorDirectory.verify(input) });
          } catch {
            logger.warn?.('CONNECT_WEB_PUSH_CONFIGURATION_INVALID');
          }
        }

        const officialWhatsAppProvider =
          registry && registry.size > 0 && isWhatsAppHumanReplyConfigured(env)
            ? createMetaWhatsAppProviderFromEnv(env, options.fetchImpl)
            : null;

        if (registry && officialWhatsAppProvider) {
          inboxMediaHandler = createConnectInboxMediaHttpHandler({
            contextProvider: inboxContextProvider, threadStore: gatedStore, messageStore,
            registry, provider: officialWhatsAppProvider,
          });
        }

        const assistReplyService = officialWhatsAppProvider ? new WhatsAppAssistReplyService({
          messageStore,
          dispatchStore: new FirestoreAssistReplyDispatchStore({ projectId, fetchImpl: options.fetchImpl }),
          provider: officialWhatsAppProvider,
        }) : null;

        if (registry && whatsappIngestionEnabled) {
          if (registry.size > 0) {
            // Only the already-authorized, unambiguous official channel scope.
            const binding = registry.singleActiveBinding();
            if (binding && assistReplyService && env.CONNECT_SUPPORT_DRAFT_ENABLED === 'true' && env.NODE_ENV === 'production' && env.CONNECT_HOMOLOGATION_READ_ONLY !== 'true' && releaseSha) {
              lumeviaPricingStore = new HubLumeviaPricingStore(options.fetchImpl);
              lumeviaPricingStatus = 'pending';
              lumeviaPricingBoot = lumeviaPricingStore.initialize().then(catalog => {
                lumeviaPricingStatus = 'verified';
                lumeviaPricingVersion=catalog.version;
                logger.info('CONNECT_LUMEVIA_PRICING_HUB_VERIFIED', { version: catalog.version });
                return catalog;
              }).catch(() => {
                lumeviaPricingStatus = 'unavailable';
                logger.warn?.('CONNECT_LUMEVIA_PRICING_HUB_UNAVAILABLE');
                return null;
              });
            }
            whatsappIngestor = new WhatsAppInboxIngestor(
              registry,
              messageStore,
              gatedStore,
              undefined,
              contactProfileStore,
              assistReplyService && env.CONNECT_SUPPORT_DRAFT_ENABLED === 'true' ? {
                replies: assistReplyService,
                interactiveMenus: true,
                findApprovedAutomatic:(scope,question)=>knowledgeStore.findAutomatic(scope,question),
                onFailure: reason => logger.warn?.('CONNECT_LUMEVIA_SALES_REPLY_FAILED', { reason }),
                onSent: () => logger.info('CONNECT_LUMEVIA_SALES_REPLY_SENT'),
                onSkipped: reason => logger.info('CONNECT_LUMEVIA_SALES_REPLY_SKIPPED', { reason }),
                ...(env.NODE_ENV==='production' ? {readPricing: async () => {
                  if(!lumeviaPricingStore)return null;
                  await lumeviaPricingBoot;
                  try { const catalog = await lumeviaPricingStore!.readVerified(); lumeviaPricingStatus = 'verified'; lumeviaPricingVersion=catalog.version; return catalog; }
                  catch { lumeviaPricingStatus = 'unavailable'; logger.warn?.('CONNECT_LUMEVIA_PRICING_READ_UNAVAILABLE'); return null; }
                }} : {}),
              } : undefined,
            );
          } else {
            logger.warn?.('CONNECT_WHATSAPP_INGESTION_BINDING_MISSING');
          }
        }

        if(hubOrigin && registry && registry.size>0 && inboxContextProvider
          && isJourneyTemplateDispatchConfigured(env)){
          try{
            const templateOptions={
              contextProvider:inboxContextProvider,
              hubOrigin,registry,
              provider:createMetaWhatsAppProviderFromEnv(env,options.fetchImpl),
              dispatchStore:new FirestoreHumanReplyDispatchStore({
                projectId,fetchImpl:options.fetchImpl,
              }),
              messageStore,
              env,fetchImpl:options.fetchImpl,
            };
            journeyTemplateHandler=createJourneyTemplateDispatchHandler(templateOptions);
            journeyTemplateReadinessHandler=createJourneyTemplateReadinessHandler(templateOptions);
          }catch(error){
            logger.warn?.('NESTJOURNEY_TEMPLATE_DISPATCH_NOT_READY',{
              code:error instanceof Error?error.message:'CONFIGURATION_ERROR',
            });
            journeyTemplateHandler=null;
            journeyTemplateReadinessHandler=null;
          }
        }


        let humanReplyService: HumanReplyService | undefined;
        if (officialWhatsAppProvider && env.CONNECT_SUPPORT_DRAFT_ENABLED === 'true' && env.CONNECT_SUPPORT_ORIGIN_SECRET && env.CONNECT_SUPPORT_ORIGIN_SECRET.length >= 32) {
          publicSupportContactHandler = createPublicSupportContactHttpHandler({ bindings: parseWhatsAppConnectionBindings(env), provider: officialWhatsAppProvider });
          supportDraftHandler = createSupportDraftHttpHandler({ contextProvider: inboxContextProvider, secret: env.CONNECT_SUPPORT_ORIGIN_SECRET,
            bindings: parseWhatsAppConnectionBindings(env), provider: officialWhatsAppProvider });
        }
        const instagramReply = createInstagramHumanReplyChannel(env, options.fetchImpl as typeof fetch | undefined);
        const telegramReply=createTelegramReplyChannel(env,options.fetchImpl as typeof fetch|undefined);
        if ((registry && registry.size > 0 && officialWhatsAppProvider) || instagramReply || telegramReply) {
          humanReplyService = new HumanReplyService({
            registry: registry ?? undefined,
            instagram: instagramReply,
            telegram:telegramReply,
            messageStore,
            dispatchStore: new FirestoreHumanReplyDispatchStore({
              projectId,
              fetchImpl: options.fetchImpl,
            }),
            threadStore: gatedStore,
            provider: officialWhatsAppProvider ?? undefined,
          });
        }

        if (whatsappAssistEnabled && registry && registry.size > 0 && officialWhatsAppProvider && assistReplyService) {
          const firebaseApiKey = env.CONNECT_FIREBASE_API_KEY?.trim();
          // The Meta webhook verify token is an operator-chosen challenge value and
          // is not guaranteed to have cryptographic length/entropy. Use the Meta
          // app secret as the root material; downstream HMAC purposes separate
          // channel identity, link signing and binding encryption keys.
          const linkRootSecret = env.CONNECT_WHATSAPP_APP_SECRET?.trim();
          const publicOrigin = env.CONNECT_PUBLIC_ORIGIN?.trim() || 'https://connect.millionsnest.com';

          if (!hubOrigin || !firebaseApiKey || !linkRootSecret) {
            logger.warn?.('CONNECT_WHATSAPP_ASSIST_CONFIGURATION_MISSING', {
              hubOrigin: Boolean(hubOrigin),
              firebaseApiKey: Boolean(firebaseApiKey),
              linkRootSecret: Boolean(linkRootSecret),
            });
          } else {
            try {
              if (!core) {
                core = createConnectCoreRuntime({
                  env,
                  logger,
                  fetchImpl: options.fetchImpl,
                });
                handler = createConnectCoreHttpHandler(core);
              }

              let musicDialogue: FirestoreProductRouteStore | undefined;
              if (env.CONNECT_PRODUCT_ROUTING_ENABLED === 'true' && env.CONNECT_PRODUCT_ROUTING_STORAGE_PRIVATE_CONFIRMED === 'true' && env.CONNECT_PRODUCT_ROUTING_TTL_CONFIRMED === 'true') {
                if (!env.CONNECT_SUPPORT_ORIGIN_SECRET || env.CONNECT_SUPPORT_ORIGIN_SECRET.length < 32) throw new Error('PRODUCT_ROUTING_ORIGIN_SECRET_REQUIRED');
                const owners = parseProductSupportOwners(env.CONNECT_PRODUCT_SUPPORT_OWNERS_JSON);
                if (env.CONNECT_PRODUCT_AGENT_SETTINGS_ENABLED === 'true' && env.CONNECT_PRODUCT_AGENT_SETTINGS_PRIVATE_CONFIRMED !== 'true') throw new Error('PRODUCT_AGENT_SETTINGS_PRIVATE_STORAGE_REQUIRED');
                const settingsStore = env.CONNECT_PRODUCT_AGENT_SETTINGS_ENABLED === 'true' && env.CONNECT_PRODUCT_AGENT_SETTINGS_PRIVATE_CONFIRMED === 'true'
                  ? new FirestoreProductAgentSettingsStore(projectId, options.fetchImpl, undefined, undefined, env.CONNECT_SUPPORT_ORIGIN_SECRET) : undefined;
                const agentOptions = { contextProvider: inboxContextProvider, directory: operatorDirectory, owners, settingsStore,
                  settingsEditable: env.CONNECT_PRODUCT_AGENT_SETTINGS_EDITING_ENABLED === 'true' };
                productAgentProfilesHandler = createProductAgentProfilesHandler(agentOptions);
                productAgentSettingsHandler = createProductAgentSettingsHandler(agentOptions);
                musicDialogue = new FirestoreProductRouteStore(projectId, options.fetchImpl);
                productRouting = new WhatsAppProductRouting({
                  registry, routes: musicDialogue, musicDialogueEnabled: true,
                  financeContextualIntakeEnabled: env.CONNECT_NESTFINANCE_CONTEXTUAL_INTAKE_ENABLED === 'true',
                  financeCountPreview: env.CONNECT_NESTFINANCE_WHATSAPP_COUNT_ADVISORY_ENABLED === 'true' ? async event => whatsappAssistOrchestrator?.previewOwnFinanceCount(event) ?? null : undefined,
                  messages: messageStore, threads: gatedStore, replies: assistReplyService,
                  directory: operatorDirectory, owners, settingsStore, findApprovedAutomatic:(scope,question)=>knowledgeStore.findAutomatic(scope,question), originSecret: env.CONNECT_SUPPORT_ORIGIN_SECRET,
                });
                if (env.CONNECT_SUPPORT_ORIGIN_SECRET && env.CONNECT_SUPPORT_ORIGIN_SECRET.length >= 32) {
                  supportOriginHandler = createSupportOriginHttpHandler(inboxContextProvider, env.CONNECT_SUPPORT_ORIGIN_SECRET);
                }
              }

              const transcribeVoice = musicDialogue ? createLocalWhatsAppVoiceTranscriber(env) : undefined;
              whatsappAssistOrchestrator = new WhatsAppAssistOrchestrator({
                registry,
                musicDialogue,
                financeCountAdvisory: env.CONNECT_NESTFINANCE_WHATSAPP_COUNT_ADVISORY_ENABLED === 'true' && env.CONNECT_NESTFINANCE_COUNT_ASSIST_PREVIEW_ENABLED === 'true' ? {contextProvider:inboxContextProvider,fetchImpl:options.fetchImpl} : undefined,
                attendance: musicDialogue && env.MUSICSCALE_ORIGIN?.trim()
                  ? new MusicScaleAttendanceHttpTool(env.MUSICSCALE_ORIGIN.trim(),
                    new HubSessionContextHttpProvider({ hubOrigin, fetchImpl: options.fetchImpl }), options.fetchImpl)
                  : undefined,
                scaleHistory: musicDialogue && env.MUSICSCALE_ORIGIN?.trim()
                  ? new MusicScaleHistoryHttpTool(env.MUSICSCALE_ORIGIN.trim(),
                    new HubSessionContextHttpProvider({ hubOrigin, fetchImpl: options.fetchImpl }), options.fetchImpl)
                  : undefined,
                voice: transcribeVoice ? {
                  download: (phoneNumberId, mediaId) => officialWhatsAppProvider.downloadVoiceMessage(phoneNumberId, mediaId),
                  transcribe: transcribeVoice,
                } : undefined,
                bindingStore: new FirestoreWhatsAppChannelIdentityBindingStore({
                  projectId,
                  encryptionRootSecret: linkRootSecret,
                  fetchImpl: options.fetchImpl,
                }),
                messageStore,
                hubClient: new HubChannelGrantHttpClient({
                  hubOrigin,
                  fetchImpl: options.fetchImpl,
                }),
                tokenExchanger: new FirebaseCustomTokenExchanger({
                  apiKey: firebaseApiKey,
                  fetchImpl: options.fetchImpl,
                }),
                core,
                replyService: assistReplyService,
                responseGuard: async event => {
                  const connection = registry!.resolve(event.phoneNumberId);
                  if (!connection) return false;
                  const thread = await gatedStore.load({ organizationId: connection.organizationId,
                    conversationId: createConversationIdFromChannelIdentity({ organizationId: connection.organizationId,
                      connectionRef: connection.connectionRef, channel: 'whatsapp', channelUserId: event.from }) });
                  return Boolean(thread && thread.mode !== 'human' && thread.assignedTo?.type !== 'user' &&
                    !['resolved', 'archived'].includes(thread.status) &&
                    thread.lastEvidenceRef === createMessageEvidenceRef('whatsapp', event.providerMessageId));
                },
                resumeGuard: productRouting ? async event => (await productRouting!.route([event])).length === 1 : undefined,
                linkRootSecret,
                publicOrigin,
                logger,
              });
              channelLinkConfirmHandler = createConnectChannelLinkConfirmHttpHandler({
                orchestrator: whatsappAssistOrchestrator,
                logger,
              });
            } catch (error) {
              logger.error?.('CONNECT_WHATSAPP_ASSIST_CONFIGURATION_ERROR', {
                error: error instanceof Error ? error.message : 'unknown_error',
              });
              whatsappAssistOrchestrator = null;
              productRouting = null;
              productAgentProfilesHandler = null;
              productAgentSettingsHandler = null;
              supportOriginHandler = null;
              channelLinkConfirmHandler = null;
            }
          }
        }

        if ((env.CONNECT_INTERNAL_ALERT_QUEUE_ENABLED === 'true' || env.CONNECT_AUTOMATION_EXECUTION_ENABLED === 'true') && env.CONNECT_AUTOMATION_STORAGE_PRIVATE_CONFIRMED === 'true' && env.CONNECT_AUTOMATION_TTL_CONFIRMED === 'true') {
          try {
            const workerSecret = env.CONNECT_AUTOMATION_WORKER_SECRET || '';
            if (workerSecret.length < 32) throw new Error('AUTOMATION_WORKER_SECRET_REQUIRED');
            const keys = JSON.parse(env.CONNECT_AUTOMATION_SOURCE_KEYS_JSON || '{}');
            if (!keys || typeof keys !== 'object' || Array.isArray(keys) || Object.entries(keys).some(([k, v]) => !['musicscale', 'nestfinance', 'nestjourney'].includes(k) || typeof v !== 'string' || v.length < 32)) throw new Error('AUTOMATION_SOURCE_KEYS_INVALID');
            const sourceSecrets = Object.values(keys);
            if (sourceSecrets.includes(workerSecret) || new Set(sourceSecrets).size !== sourceSecrets.length) throw new Error('AUTOMATION_SOURCE_KEYS_NOT_DISTINCT');
            automationJobs = new FirestoreAutomationJobStore(projectId, options.fetchImpl);
            automationWorker = new InternalAutomationWorker(automationJobs, createInternalAlertExecutor({
              threads: gatedStore, messages: messageStore, directory: operatorDirectory, push: inboxPush,
              verifyJourneyEvent: createJourneyEventAuthority({ hubOrigin, signingSecret: keys.nestjourney, fetchImpl: options.fetchImpl }),
            }));
            automationEventHandler = createAutomationEventHandler(automationJobs, keys);

            // Signed app-only automation ingress must keep working even when
            // this instance has no configured WhatsApp binding.
            const catchup = registry && registry.size > 0 && whatsappIngestor
              ? new FirestoreInboundAlertCatchup({
                  projectId, messages: messageStore, registry, jobs: automationJobs, fetchImpl: options.fetchImpl,
                })
              : undefined;
            automationJobsReadHandler = createAutomationJobsReadHandler(automationJobs, inboxContextProvider, catchup);
            automationWorkerHandler = createAutomationWorkerHandler(automationWorker, workerSecret, undefined, catchup,
              registry&&assistReplyService&&productRouting&&env.CONNECT_SUPPORT_DRAFT_ENABLED==='true'&&env.CONNECT_HOMOLOGATION_READ_ONLY!=='true' ? new WhatsAppIdleSessionSweep({registry,threads:gatedStore,messages:messageStore,replies:assistReplyService,checkpoint:automationJobs}) : undefined,
              env.CONNECT_FOLLOWUP_PUSH_ENABLED==='true'&&env.CONNECT_HOMOLOGATION_READ_ONLY!=='true'&&inboundPush&&registry?.singleActiveBinding()
                ?new InboxFollowUpSweep({organizationId:registry.singleActiveBinding()!.organizationId,threads:gatedStore,push:inboundPush}):undefined);
          } catch {
            automationJobs = null; automationWorker = null; automationEventHandler = null; automationWorkerHandler = null; automationJobsReadHandler = null;
            logger.warn?.('CONNECT_AUTOMATION_CONFIGURATION_INVALID');
          }
        }

        if (whatsappIngestor) {
          whatsappWebhookIngressHandler = createWhatsAppWebhookIngressHandler({
            env,
            logger,
            ingestor: whatsappIngestor,
            afterIngest: async (events) => {
              // Assist runs first so a resolved conversation never produces a stale alert.
              if (whatsappAssistOrchestrator) {
                try {
                  const prepared = await whatsappAssistOrchestrator.prepareVoiceEvents(events);
                  const routed = productRouting ? await productRouting.route(prepared) : prepared;
                  await whatsappAssistOrchestrator.afterIngest(routed);
                }
                catch { logger.warn?.('CONNECT_WHATSAPP_ASSIST_POST_INGEST_FAILED'); }
              }
              if (automationJobs && automationWorker || inboundPush) {
                try {
                  if (automationJobs && automationWorker && registry) {
                    for (const event of events) {
                      if (event.kind !== 'message') continue;
                      const binding = registry.resolve(event.phoneNumberId); if (!binding) continue;
                      const conversationId = createConversationIdFromChannelIdentity({ organizationId: binding.organizationId, connectionRef: binding.connectionRef, channel: 'whatsapp', channelUserId: event.from });
                      const messageId = createProviderMessageIndexId('whatsapp', event.providerMessageId);
                      await automationJobs.enqueue(validateAutomationEvent({ schemaVersion: 1, sourceApp: 'whatsapp', trigger: 'inbox.message_received', eventId: messageId, organizationId: binding.organizationId, conversationId, messageId, occurredAt: new Date(Number(event.timestamp) * 1000).toISOString() }, 'whatsapp', Date.now()), new Date());
                    }
                    await automationWorker.run(10);
                  }
                } catch { logger.warn?.('CONNECT_AUTOMATION_POST_INGEST_FAILED'); }
                if (inboundPush && !(inboxPush && automationWorker && automationJobs)) {
                  try { await inboundPush.afterIngest(events); }
                  catch { logger.warn?.('CONNECT_WEB_PUSH_POST_INGEST_FAILED'); }
                }
              }
            },
          });
        }

        inboxHumanReplyHandler = createConnectInboxHumanReplyHttpHandler({
          contextProvider: inboxContextProvider,
          service: humanReplyService,
          env,
          logger,
        });
        inboxAttachmentPreviewHandler = createConnectInboxHumanReplyHttpHandler({contextProvider:inboxContextProvider,attachment:true,preview:true,service:humanReplyService,env,logger});
        inboxAttachmentReplyHandler = createConnectInboxHumanReplyHttpHandler({
          contextProvider: inboxContextProvider,
          attachment: true,
          service: humanReplyService,
          env,
          logger,
        });
      }
    } catch (error) {
      logger.error?.('CONNECT_INBOX_CONFIGURATION_ERROR', {
        error: error instanceof Error ? error.message : 'unknown_error',
      });
    }
  }

  app.disable('x-powered-by');

  if (personalSourcesRouter) {
    app.use('/api/personal/v2', personalSourcesRouter);
  }
  if (personalIntelligenceRouter) {
    app.use('/api/personal/intelligence', personalIntelligenceRouter);
  }
  if (radarCloudSyncRouter) {
    app.use('/api/personal', radarCloudSyncRouter);
  }
  if (personalRadarRouter) {
    app.use('/api/personal', personalRadarRouter);
  }

  // Meta webhook signature validation must receive the exact raw request bytes.
  // Keep these routes ahead of the global JSON parser.
  if(telegramWebhook)app.post('/api/channels/telegram/webhook',express.raw({type:'application/json',limit:'256kb',inflate:false}),telegramWebhook);
  if (instagramDirect) {
    app.get('/api/channels/instagram/webhook', instagramDirect.verify);
    app.post('/api/channels/instagram/webhook', express.raw({ type: 'application/json', limit: '256kb', inflate: false }), instagramDirect.receive);
  }
  app.get('/api/channels/whatsapp/webhook', whatsappWebhookVerificationHandler);
  app.post(
    '/api/channels/whatsapp/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    whatsappWebhookIngressHandler,
  );

  app.get('/api/core/automations/jobs', (req, res) => {
    if (!automationJobsReadHandler) { res.status(404).json({ code: 'AUTOMATION_EXECUTION_DISABLED' }); return; }
    return automationJobsReadHandler(req, res);
  });
  app.post('/api/core/automations/events/:sourceApp', express.raw({ type: 'application/json', limit: '16kb' }), (req, res) => {
    if (!automationEventHandler) { res.status(404).json({ code: 'AUTOMATION_EXECUTION_DISABLED' }); return; }
    return automationEventHandler(req, res);
  });
  app.post('/api/core/automations/worker', express.raw({ type: 'application/json', limit: '1kb' }), (req, res) => {
    if (!automationWorkerHandler) { res.status(404).json({ code: 'AUTOMATION_EXECUTION_DISABLED' }); return; }
    return automationWorkerHandler(req, res);
  });
  app.post('/api/core/support/cases', express.raw({ type: 'application/json', limit: '16kb' }), (req, res) => {
    if (!assistantCaseHandler) { res.status(404).json({ code: 'SUPPORT_CASES_DISABLED' }); return; }
    return assistantCaseHandler(req, res);
  });

  app.post('/api/core/inbox/threads/:conversationId/preview-attachment', (req, res) => {
    if(!inboxAttachmentPreviewHandler)return res.status(503).json({code:'INBOX_RUNTIME_CONFIGURATION_MISSING'});
    return inboxAttachmentPreviewHandler(req,res);
  });

  app.post('/api/core/inbox/threads/:conversationId/reply-attachment', (req, res) => {
    if (!inboxAttachmentReplyHandler) return res.status(503).json({ code: 'INBOX_RUNTIME_CONFIGURATION_MISSING' });
    return inboxAttachmentReplyHandler(req, res);
  });

  app.get('/api/core/inbox/threads/:conversationId/messages/:messageId/media', (req, res) => {
    if (!inboxMediaHandler) return res.status(503).json({ code: 'INBOX_RUNTIME_CONFIGURATION_MISSING' });
    return inboxMediaHandler(req, res);
  });

  app.use(express.json({ limit: '32kb' }));
  const financePendingDocuments = inboxContextProvider && env.CONNECT_NESTFINANCE_PENDING_DOCUMENTS_ENABLED === 'true'
    ? createNestFinancePendingDocumentsHttpHandler({ contextProvider: inboxContextProvider, fetchImpl: options.fetchImpl as typeof fetch,
      audit: event => logger.info?.('CONNECT_FINANCE_TOOL_AUDIT', event) }) : null;
  const financeEntities = inboxContextProvider && env.CONNECT_NESTFINANCE_PENDING_DOCUMENTS_ENABLED === 'true'
    ? createNestFinanceEntitiesHttpHandler({ contextProvider: inboxContextProvider, fetchImpl: options.fetchImpl as typeof fetch,
      audit: event => logger.info?.('CONNECT_FINANCE_TOOL_AUDIT', event) }) : null;
  const financeCertifiedBalance = financeEntities && inboxContextProvider && env.CONNECT_NESTFINANCE_CERTIFIED_BALANCE_ENABLED === 'true'
    ? createNestFinanceCertifiedBalanceHttpHandler({ contextProvider: inboxContextProvider, fetchImpl: options.fetchImpl as typeof fetch,
      audit: event => logger.info?.('CONNECT_FINANCE_TOOL_AUDIT', event) }) : null;
  const financeCountAssist = inboxContextProvider && env.CONNECT_NESTFINANCE_COUNT_ASSIST_PREVIEW_ENABLED === 'true'
    ? createNestFinanceCountAssistHttpHandler({contextProvider:inboxContextProvider,fetchImpl:options.fetchImpl as typeof fetch,audit:event=>logger.info?.('CONNECT_FINANCE_TOOL_AUDIT',event)}) : null;
  const financeCountSessions=inboxContextProvider&&env.CONNECT_NESTFINANCE_COUNT_ASSIST_PREVIEW_ENABLED==='true'?createNestFinanceCountSessionsHttpHandler({contextProvider:inboxContextProvider,fetchImpl:options.fetchImpl as typeof fetch}):null;
  app.post('/api/core/tools/nestfinance/count-sessions',(req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    if(!financeCountSessions)return res.status(404).json({code:'FINANCE_TOOL_DISABLED'});
    return financeCountSessions(req,res);
  });
  app.post('/api/core/tools/nestfinance/count-assist-preview',(req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    if(!financeCountAssist)return res.status(404).json({code:'FINANCE_TOOL_DISABLED'});
    return financeCountAssist(req,res);
  });
  app.post('/api/core/tools/nestfinance/certified-balance', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!financeCertifiedBalance) return res.status(404).json({ code: 'FINANCE_TOOL_DISABLED' });
    return financeCertifiedBalance(req, res);
  });
  app.post('/api/core/tools/nestfinance/entities', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!financeEntities) return res.status(404).json({ code: 'FINANCE_TOOL_DISABLED' });
    return financeEntities(req, res);
  });
  app.post('/api/core/tools/nestfinance/pending-documents', (req, res) => {
    if (!financePendingDocuments) { res.status(404).json({ code: 'FINANCE_TOOL_DISABLED' }); return; }
    return financePendingDocuments(req, res);
  });
  app.get('/api/core/support/contact', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!publicSupportContactHandler) return res.status(503).type('text/plain').send('WhatsApp indisponível / unavailable / no disponible.');
    return publicSupportContactHandler(req, res);
  });
  app.post('/api/core/support/draft', (req, res) => {
    if (!supportDraftHandler) { res.status(404).json({ code: 'SUPPORT_DRAFT_DISABLED' }); return; }
    return supportDraftHandler(req, res);
  });
  app.get('/api/core/agents/product-profiles', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!productAgentProfilesHandler) return res.status(404).json({ code: 'PRODUCT_AGENTS_DISABLED' });
    return productAgentProfilesHandler(req, res);
  });
  app.put('/api/core/agents/product-profiles/:product', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!productAgentSettingsHandler) return res.status(404).json({ code: 'AGENT_SETTINGS_DISABLED' });
    return productAgentSettingsHandler(req, res);
  });
  app.post('/api/core/support/origin', (req, res) => {
    if (!supportOriginHandler) { res.status(404).json({ code: 'SUPPORT_ORIGIN_DISABLED' }); return; }
    return supportOriginHandler(req, res);
  });
  app.use('/api/core/inbox/push', (req, res, next) => {
    if (!pushRouter) { res.status(404).json({ code: 'PUSH_DISABLED' }); return; }
    return pushRouter(req, res, next);
  });

  app.post('/api/core/channel-link/confirm', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!whatsappAssistEnabled) {
      return res.status(404).json({
        success: false,
        code: 'WHATSAPP_ASSIST_DISABLED',
      });
    }
    if (!channelLinkConfirmHandler) {
      return res.status(503).json({
        success: false,
        code: 'WHATSAPP_ASSIST_CONFIGURATION_MISSING',
      });
    }
    return channelLinkConfirmHandler(req, res);
  });

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      success: true,
      service: 'millionsnest-connect-core',
      protocolVersion: '1.0.0',
      releaseSha: releaseSha || undefined,
      lumeviaPricing: {state: lumeviaPricingStatus, source:'hub', ...(lumeviaPricingStatus === 'verified' ? {version:lumeviaPricingVersion}: {})},
      productRouting: {
        requested: env.CONNECT_PRODUCT_ROUTING_ENABLED === 'true',
        mounted: productRouting !== null,
      },
    });
  });

  app.get('/api/health/storage-readiness', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');

    if (!storageReadinessProbeEnabled) {
      return res.status(404).json({
        success: false,
        code: 'STORAGE_READINESS_PROBE_DISABLED',
      });
    }

    const readiness = await probeConnectRuntimeFirestoreReadiness({
      projectId: env.FIREBASE_PROJECT_ID || env.GOOGLE_CLOUD_PROJECT || 'millionsnest',
      fetchImpl: options.fetchImpl,
    });

    return res.status(200).json({
      success: true,
      service: 'millionsnest-connect-core',
      storageReadiness: readiness.state,
      source: readiness.source,
    });
  });

  app.get('/api/core/operations/readiness', async (req, res) => {
    if (!operationalReadinessHandler) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(503).json({
        success: false,
        code: 'CORE_CONFIGURATION_MISSING',
      });
    }
    return operationalReadinessHandler(req, res);
  });

  app.get('/api/core/inbox/readiness', async (req, res) => {
    if (!inboxReadinessHandler) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(503).json({
        success: false,
        code: 'CORE_CONFIGURATION_MISSING',
      });
    }
    return inboxReadinessHandler(req, res);
  });

  app.get('/api/core/inbox/operators', async (req, res) => {
    if (!inboxOperatorDirectoryHandler) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(503).json({ success: false, code: 'INBOX_DIRECTORY_UNAVAILABLE' });
    }
    return inboxOperatorDirectoryHandler(req, res);
  });

  app.get('/api/core/inbox/conversations/search', async (req, res) => {
    if (!inboxContactSearchHandler) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(503).json({ success: false, code: 'INBOX_SEARCH_UNAVAILABLE' });
    }
    return inboxContactSearchHandler(req, res);
  });

  app.get('/api/core/inbox/conversations', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!durableInboxEnabled || !messageContentEnabled) {
      return res.status(404).json({
        success: false,
        code: 'INBOX_QUERY_DISABLED',
      });
    }
    if (!inboxConversationListHandler) {
      return res.status(503).json({
        success: false,
        code: 'INBOX_RUNTIME_CONFIGURATION_MISSING',
      });
    }
    return inboxConversationListHandler(req, res);
  });

  // Private notes have no provider dispatch path, ever. Both IAM and
  // retention gates must be explicitly activated before these routes exist.
  app.get('/api/core/inbox/threads/:conversationId/notes', async (req, res) => {
    if (!inboxNoteHandler) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(404).json({ success: false, code: 'INBOX_INTERNAL_NOTES_DISABLED' });
    }
    return inboxNoteHandler(req, res);
  });
  app.post('/api/core/inbox/threads/:conversationId/notes', async (req, res) => {
    if (!inboxNoteHandler) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(404).json({ success: false, code: 'INBOX_INTERNAL_NOTES_DISABLED' });
    }
    return inboxNoteHandler(req, res);
  });

  app.get('/api/core/inbox/threads/:conversationId/knowledge',(req,res)=>inboxKnowledgeHandler?inboxKnowledgeHandler(req,res):res.status(503).json({success:false,code:'KNOWLEDGE_UNAVAILABLE'}));
  app.post('/api/core/inbox/threads/:conversationId/knowledge',(req,res)=>inboxKnowledgeHandler?inboxKnowledgeHandler(req,res):res.status(503).json({success:false,code:'KNOWLEDGE_UNAVAILABLE'}));

  app.post('/api/core/inbox/threads/:conversationId/reply', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!durableInboxEnabled || !messageContentEnabled) {
      return res.status(404).json({
        success: false,
        code: 'INBOX_QUERY_DISABLED',
      });
    }
    if (!inboxHumanReplyHandler) {
      return res.status(503).json({
        success: false,
        code: 'INBOX_RUNTIME_CONFIGURATION_MISSING',
      });
    }
    return inboxHumanReplyHandler(req, res);
  });

  app.get('/api/core/inbox/threads/:conversationId/messages', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!durableInboxEnabled || !messageContentEnabled) {
      return res.status(404).json({
        success: false,
        code: 'INBOX_QUERY_DISABLED',
      });
    }
    if (!inboxMessageListHandler) {
      return res.status(503).json({
        success: false,
        code: 'INBOX_RUNTIME_CONFIGURATION_MISSING',
      });
    }
    return inboxMessageListHandler(req, res);
  });

  app.get('/api/core/inbox/threads/:conversationId', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!durableInboxEnabled) {
      return res.status(404).json({
        success: false,
        code: 'INBOX_DURABLE_DISABLED',
      });
    }
    if (!inboxReadHandler) {
      return res.status(503).json({
        success: false,
        code: 'INBOX_RUNTIME_CONFIGURATION_MISSING',
      });
    }
    return inboxReadHandler(req, res);
  });

  app.post('/api/core/inbox/threads/:conversationId/actions', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!durableInboxEnabled) {
      return res.status(404).json({
        success: false,
        code: 'INBOX_DURABLE_DISABLED',
      });
    }
    if (!inboxCommandHandler) {
      return res.status(503).json({
        success: false,
        code: 'INBOX_RUNTIME_CONFIGURATION_MISSING',
      });
    }
    return inboxCommandHandler(req, res);
  });

  // Both services remain off by default. The Hub still owns every authorization decision.
  const allowOrganizationUsage=env.CONNECT_ORGANIZATION_USAGE_READ_ENABLED==='true';
  const allowNestBalanceUsage=env.CONNECT_NESTBALANCE_USAGE_READ_ENABLED==='true';
  if((allowOrganizationUsage||allowNestBalanceUsage)&&hubOrigin){
    try{
      const usageProxyOptions={hubOrigin,fetchImpl:options.fetchImpl,allowOrganization:allowOrganizationUsage,allowNestBalance:allowNestBalanceUsage};
      app.post(CONNECT_USAGE_PROXY_PATH,createConnectUsageProxy(usageProxyOptions));
      app.post(CONNECT_USAGE_SCOPE_PROXY_PATH,createConnectUsageProxy({...usageProxyOptions,mode:'scope'}));
      if(env.CONNECT_USAGE_HISTORY_READ_ENABLED==='true')app.post(CONNECT_USAGE_HISTORY_PROXY_PATH,createConnectUsageProxy({...usageProxyOptions,mode:'history'}));
    }catch{logger.warn?.('CONNECT_USAGE_PROXY_CONFIGURATION_INVALID');}
  }

  app.get('/api/core/session', async (req, res) => {
    if (!sessionHandler) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(503).json({
        success: false,
        code: 'CORE_CONFIGURATION_MISSING',
        humanSummary: 'O Connect Core ainda não está configurado neste ambiente.',
      });
    }
    return sessionHandler(req, res);
  });

  app.get('/api/core/channels/readiness', async (req, res) => {
    if (!channelReadinessHandler) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(503).json({
        success: false,
        code: 'CORE_CONFIGURATION_MISSING',
      });
    }
    return channelReadinessHandler(req, res);
  });

  app.get('/api/core/nestjourney/followup', async (req, res) => {
    if (!journeyFollowupHandler) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(503).json({
        success: false,
        code: 'CORE_CONFIGURATION_MISSING',
      });
    }
    return journeyFollowupHandler(req, res);
  });

  app.get('/api/core/nestjourney/followup/template-readiness',async (req,res)=>{
    if(!journeyTemplateReadinessHandler){
      res.setHeader('Cache-Control','no-store');
      return res.status(200).json({success:true,ready:false});
    }
    return journeyTemplateReadinessHandler(req,res);
  });

  app.post('/api/core/nestjourney/followup/send-template',async (req,res)=>{
    if(!journeyTemplateHandler){
      res.setHeader('Cache-Control','no-store');
      return res.status(409).json({success:false,code:'OFFICIAL_TEMPLATE_NOT_CONFIGURED'});
    }
    return journeyTemplateHandler(req,res);
  });

  app.post('/api/core/outbound/validate', async (req, res) => {
    if (!outboundValidationHandler) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(503).json({
        status: 'blocked',
        code: 'CORE_CONFIGURATION_MISSING',
        dispatch: 'not_implemented',
      });
    }
    return outboundValidationHandler(req, res);
  });

  app.post('/api/core/message', async (req, res) => {
    if (!handler) {
      try {
        core = createConnectCoreRuntime({
          env,
          logger,
          fetchImpl: options.fetchImpl,
        });
        handler = createConnectCoreHttpHandler(core);
      } catch (error) {
        logger.error?.('CONNECT_CORE_CONFIGURATION_ERROR', {
          error: error instanceof Error ? error.message : 'unknown_error',
        });
        res.setHeader('Cache-Control', 'no-store');
        return res.status(503).json({
          status: 'failed',
          code: 'CORE_CONFIGURATION_MISSING',
          humanSummary: 'O Connect Core ainda não está configurado neste ambiente.',
        });
      }
    }

    return handler(req, res);
  });

  app.use((error: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    if (error?.type === 'entity.too.large') {
      return res.status(413).json({
        status: 'failed',
        code: 'PAYLOAD_TOO_LARGE',
        humanSummary: 'A mensagem enviada é grande demais.',
      });
    }
    if (error instanceof SyntaxError) {
      return res.status(400).json({
        status: 'failed',
        code: 'INVALID_JSON_BODY',
        humanSummary: 'O corpo da requisição é inválido.',
      });
    }

    logger.error?.('CONNECT_CORE_HTTP_ERROR', {
      error: error instanceof Error ? error.message : 'unknown_error',
    });
    return res.status(500).json({
      status: 'failed',
      code: 'INTERNAL_ERROR',
      humanSummary: 'O Connect encontrou um erro inesperado.',
    });
  });

  return app;
}
