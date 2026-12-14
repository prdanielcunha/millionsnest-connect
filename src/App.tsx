import { readInboxPushLink } from './core/client/connectPushClient';
/**
 * MillionsNest Connect - Main Application Entry
 * Demo and staged live Core remain deliberately separated.
 */

import React, { useEffect, useState } from 'react';
import { Loader2, LockKeyhole, ShieldCheck } from 'lucide-react';
import { Shell } from './components/layout/Shell';
import { EffectiveEcosystemContext, LanguageCode } from './types';
import { mockEcosystemContext } from './demo/mockData';
import {
  bootstrapLiveConnectSession,
  CONNECT_LIVE_MODE_ENABLED,
  LiveConnectSession,
} from './core/client/liveConnectSession';
import { isGlobalGovernanceRole } from './core/roles/systemRoles';
import {
  ExperiencePreviewConfig,
  ExperienceView,
  resolveExperienceProfile,
  resolveRealExperienceProfile,
} from './core/client/liveSurfacePolicy';
import { buildHubConnectLaunchUrl } from './core/client/connectLaunchBridge';
import { startConnectGoogleSignIn, signOutConnectDirectIdentity } from './core/client/connectDirectAuth';
import { ConnectEntryScreen } from './features/auth/ConnectEntryScreen';
import { WhatsAppLinkPage } from './features/auth/WhatsAppLinkPage';
import { AdaptiveHomePage } from './features/live/AdaptiveHomePage';
import { DeveloperPreviewPage } from './features/developer/DeveloperPreviewPage';
import {
  CommercialComposerPage,
  CommercialOpportunitiesPage,
  CommercialPlaybooksPage,
} from './features/commercial/CommercialWorkspacePages';
import { LiveChannelsPage } from './features/channels/LiveChannelsPage';
import { LiveAutomationsPage } from './features/automations/LiveAutomationsPage';
import { LiveInboxPage } from './features/inbox/LiveInboxPage';
import { LiveOperationsPage } from './features/audit/LiveOperationsPage';
import { LiveCorePage } from './features/live/LiveCorePage';
import { LiveProductAgentsPage } from './features/agents/LiveProductAgentsPage';
import { RadarPage } from './features/radar/RadarPage';
import { LivePeoplePage } from './features/contacts/LivePeoplePage';
import { PersonalSourcesPage } from './features/sources/PersonalSourcesPage';
import { RelationshipIntelligencePage } from './features/intelligence/RelationshipIntelligencePage';
import { JourneyFollowupConnectPage } from './features/journey/JourneyFollowupConnectPage';
import { resolveJourneyFollowupId } from './features/journey/journeyFollowup';

// Demo feature pages remain available while the live rollout flag is off.
import { OverviewPage } from './features/overview/OverviewPage';
import { InboxPage } from './features/inbox/InboxPage';
import { ConversationalMenuPage } from './features/menu/ConversationalMenuPage';
import { ContactsPage } from './features/contacts/ContactsPage';
import { AgentsPage } from './features/agents/AgentsPage';
import { KnowledgePage } from './features/knowledge/KnowledgePage';
import { AutomationsPage } from './features/automations/AutomationsPage';
import { ToolsPage } from './features/tools/ToolsPage';
import { ChannelsPage } from './features/channels/ChannelsPage';
import { AnalyticsPage } from './features/analytics/AnalyticsPage';
import { AuditPage } from './features/audit/AuditPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { DocsPage } from './features/docs/DocsPage';

const SAFE_BOOTSTRAP_ERROR_CODES = new Set([
  'HANDOFF_REQUIRED',
  'HANDOFF_INVALID',
  'HANDOFF_EXPIRED',
  'FIREBASE_CONFIG_UNAVAILABLE',
  'HANDOFF_EXCHANGE_FAILED',
  'HANDOFF_IDENTITY_MISMATCH',
  'AUTH_REQUIRED',
  'ORGANIZATION_REQUIRED',
  'ORGANIZATION_CONTEXT_MISMATCH',
  'ORGANIZATION_ACCESS_DENIED',
  'CANONICAL_CONTEXT_UNAVAILABLE',
  'CANONICAL_CONTEXT_MISMATCH',
  'DIRECT_LOGIN_REQUIRED',
  'USER_NOT_FOUND',
  'USER_INACTIVE',
]);

function safeBootstrapErrorCode(error: unknown): string {
  const candidate = error instanceof Error ? error.message.trim() : '';
  return SAFE_BOOTSTRAP_ERROR_CODES.has(candidate) ? candidate : 'LIVE_BOOT_FAILED';
}

function LiveBootScreen({ failed, errorCode }: { failed?: boolean; errorCode?: string | null }) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#08090c] px-6 text-white">
      <section className="w-full max-w-lg rounded-[28px] border border-white/10 bg-white/[0.04] p-7 text-center shadow-2xl backdrop-blur-xl">
        <div className="mx-auto mb-5 grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-white/[0.05]">
          {failed ? <LockKeyhole size={21} /> : <Loader2 size={21} className="animate-spin" />}
        </div>
        <h1 className="text-xl font-semibold tracking-tight">
          {failed ? 'Abra o Connect pelo MillionsNest' : 'Confirmando seu contexto'}
        </h1>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-slate-400">
          {failed
            ? 'A sessão segura não pôde ser confirmada. Volte ao Hub, escolha sua organização e abra o Connect novamente.'
            : 'Validando identidade, organização e permissões antes de liberar o Connect Core.'}
        </p>
        {failed && errorCode && (
          <p className="mx-auto mt-3 w-fit rounded-lg border border-white/10 bg-black/20 px-3 py-1.5 font-mono text-[11px] tracking-wide text-slate-400">
            Diagnóstico: {errorCode}
          </p>
        )}
        {failed && (
          <button
            type="button"
            onClick={() => window.location.assign('https://www.millionsnest.com/dashboard/overview')}
            className="mt-6 rounded-2xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-950"
          >
            Voltar ao MillionsNest
          </button>
        )}
        <div className="mt-6 flex items-center justify-center gap-2 text-[11px] text-slate-500">
          <ShieldCheck size={13} /> Zero Trust Client · contexto validado no servidor
        </div>
      </section>
    </main>
  );
}

function LiveStagedSection({
  title,
  description,
  actionLabel,
  onAction,
  statusLabel,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  statusLabel: string;
}) {
  return (
    <main className="mx-auto flex min-h-[calc(100vh-8rem)] w-full max-w-3xl items-center justify-center px-2 py-8 sm:px-4">
      <section className="connect-surface w-full rounded-[14px] p-6 text-center sm:p-8">
        <div className="mx-auto grid h-10 w-10 place-items-center rounded-xl border border-[#315064] bg-[#163442]/55 text-[#8FE6F3]">
          <ShieldCheck size={18} />
        </div>
        <div className="mx-auto mt-4 w-fit rounded-lg border border-[#F1C77A]/18 bg-[#F1C77A]/[0.06] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.12em] text-[#EACB8D]">
          {statusLabel}
        </div>
        <h2 className="mt-4 text-lg font-semibold tracking-[-0.02em] text-[#F2F5FA] sm:text-xl">{title}</h2>
        <p className="mx-auto mt-2 max-w-xl text-xs leading-5 text-[#8497AA]">{description}</p>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="connect-focus mt-5 rounded-[9px] border border-[#2B3A4D] bg-[#111A27] px-4 py-2.5 text-xs font-semibold text-[#DCE7EF] transition hover:bg-[#172332]"
          >
            {actionLabel}
          </button>
        )}
      </section>
    </main>
  );
}

type StagedLiveItem = { title: string; description: string; actionLabel?: string; actionRoute?: string };

const stagedLiveCopy: Record<LanguageCode, Record<string, StagedLiveItem>> = {
  'pt-BR': {
    agents: { title: 'Agentes', description: 'A autonomia será progressiva, com contexto, políticas e confirmação por risco. Nenhum agente será exibido como ativo antes da conexão real.' },
    knowledge: { title: 'Conhecimento', description: 'A camada contextual será ativada junto aos fluxos reais de suporte e Assist, sem criar um painel técnico antes da hora.' },
    settings: { title: 'Configurações', description: 'Configurações avançadas aparecem conforme capability e somente quando houver uma ação real e segura para administrar.' },
    preferences: { title: 'Preferências', description: 'Idioma, experiência e preferências pessoais serão centralizados aqui sem alterar permissões reais do Hub.' },
    fallback: { title: 'Integração em liberação controlada', description: 'Esta área ainda não está conectada a uma superfície de produção. O Connect mostra esse estado de forma explícita para não confundir fundação técnica com recurso disponível.' },
  },
  'en-US': {
    agents: { title: 'Agents', description: 'Autonomy will be progressive, with context, policies and risk-based confirmation. No agent is shown as active before the real connection exists.' },
    knowledge: { title: 'Knowledge', description: 'Contextual knowledge activates alongside real support and Assist flows instead of becoming a technical panel too early.' },
    settings: { title: 'Settings', description: 'Advanced settings appear by capability only when there is a real, safe action to administer.' },
    preferences: { title: 'Preferences', description: 'Language, experience and personal preferences will live here without changing real Hub permissions.' },
    fallback: { title: 'Controlled integration rollout', description: 'This area is not connected to a production surface yet. Connect exposes that state explicitly so technical foundations are never confused with available features.' },
  },
  'es-ES': {
    agents: { title: 'Agentes', description: 'La autonomía será progresiva, con contexto, políticas y confirmación según riesgo. Ningún agente aparecerá activo antes de la conexión real.' },
    knowledge: { title: 'Conocimiento', description: 'La capa contextual se activará junto a los flujos reales de soporte y Assist, sin crear un panel técnico antes de tiempo.' },
    settings: { title: 'Configuración', description: 'La configuración avanzada aparece por capability y solo cuando exista una acción real y segura para administrar.' },
    preferences: { title: 'Preferencias', description: 'Idioma, experiencia y preferencias personales se centralizarán aquí sin cambiar los permisos reales del Hub.' },
    fallback: { title: 'Integración en liberación controlada', description: 'Esta área todavía no está conectada a una superficie de producción. Connect muestra ese estado de forma explícita para no confundir base técnica con función disponible.' },
  },
};

const controlledLabel: Record<LanguageCode, string> = {
  'pt-BR': 'Ativação controlada',
  'en-US': 'Controlled activation',
  'es-ES': 'Activación controlada',
};

function initialLiveRoute() {
  return resolveJourneyFollowupId(window.location.pathname) ? 'journey-followup' : readInboxPushLink(window.location.href) ? 'inbox' : 'overview';
}

export default function App() {
  const [demoContext, setDemoContext] = useState<EffectiveEcosystemContext>(mockEcosystemContext);
  const [liveSession, setLiveSession] = useState<LiveConnectSession | null>(null);
  const [liveBootState, setLiveBootState] = useState<'idle' | 'loading' | 'failed'>(
    CONNECT_LIVE_MODE_ENABLED ? 'loading' : 'idle',
  );
  const [liveBootErrorCode, setLiveBootErrorCode] = useState<string | null>(null);
  const [activeRoute, setActiveRoute] = useState<string>(initialLiveRoute);
  const [attentionTarget,setAttentionTarget] = useState<{route:string;id:string;organizationId:string}|null>(null);
  const [currentLang, setCurrentLang] = useState<LanguageCode>('pt-BR');
  const [previewConfig, setPreviewConfig] = useState<ExperiencePreviewConfig>({
    view: 'real',
    organizationId: '',
    product: 'auto',
    plan: 'real',
    device: 'auto',
    accountState: 'active',
    dataMode: 'real_permitted',
    capabilities: null,
  });

  useEffect(() => {
    if (!CONNECT_LIVE_MODE_ENABLED) return;
    let mounted = true;
    setLiveBootState('loading');
    setLiveBootErrorCode(null);
    bootstrapLiveConnectSession()
      .then(async (session) => {
        const pushLink = readInboxPushLink(window.location.href);
        if (pushLink && pushLink.organizationId !== session.expectedOrganizationId) {
          session = await session.selectOrganization(pushLink.organizationId);
        }
        if (!mounted) return;
        setLiveSession(session);
        // Everyone lands on the adaptive home. Relationship Intelligence remains
        // an optional capability instead of becoming the identity of Connect.
        setActiveRoute((current) => current === 'journey-followup' || pushLink ? current : 'overview');
        setPreviewConfig({
          view: 'real',
          organizationId: session.context.activeOrganization.id,
          product: 'auto',
          plan: 'real',
          device: 'auto',
          accountState: 'active',
          dataMode: 'real_permitted',
          capabilities: null,
        });
        setLiveBootErrorCode(null);
        setLiveBootState('idle');
      })
      .catch((error) => {
        if (!mounted) return;
        const errorCode = safeBootstrapErrorCode(error);
        setLiveSession(null);
        setLiveBootErrorCode(errorCode);
        setLiveBootState('failed');
      });
    return () => { mounted = false; };
  }, []);

  const handleGoogleEntry = async () => {
    setLiveBootState('loading');
    setLiveBootErrorCode(null);
    try {
      await startConnectGoogleSignIn();
    } catch (error) {
      setLiveBootErrorCode(safeBootstrapErrorCode(error));
      setLiveBootState('failed');
    }
  };

  const handleUseAnotherAccount = async () => {
    setLiveBootState('loading');
    setLiveBootErrorCode(null);
    try {
      await signOutConnectDirectIdentity();
      try { localStorage.removeItem('mn_connect_last_org_id'); } catch {}
      await startConnectGoogleSignIn();
    } catch (error) {
      setLiveBootErrorCode(safeBootstrapErrorCode(error));
      setLiveBootState('failed');
    }
  };

  const handleHubEntry = () => {
    window.location.assign(buildHubConnectLaunchUrl());
  };

  const handleDirectOrganizationSelect = async (organizationId: string) => {
    if (!liveSession) return;
    setLiveBootState('loading');
    try {
      const nextSession = await liveSession.selectOrganization(organizationId);
      setLiveSession(nextSession);
      setPreviewConfig((current) => ({
        ...current,
        organizationId: nextSession.context.activeOrganization.id,
        view: 'real',
      }));
      setLiveBootErrorCode(null);
      setLiveBootState('idle');
    } catch (error) {
      setLiveBootErrorCode(safeBootstrapErrorCode(error));
      setLiveBootState('failed');
    }
  };

  if (CONNECT_LIVE_MODE_ENABLED && liveBootState === 'loading') {
    return <LiveBootScreen />;
  }
  if (CONNECT_LIVE_MODE_ENABLED && liveBootState === 'failed' && !liveSession) {
    return (
      <ConnectEntryScreen
        mode={liveBootErrorCode === 'DIRECT_LOGIN_REQUIRED' ? 'login' : 'error'}
        language={currentLang}
        onLanguageChange={setCurrentLang}
        errorCode={liveBootErrorCode}
        session={liveSession}
        onGoogle={handleGoogleEntry}
        onHub={handleHubEntry}
        onUseAnotherAccount={handleUseAnotherAccount}
        onSelectOrganization={handleDirectOrganizationSelect}
      />
    );
  }
  if (CONNECT_LIVE_MODE_ENABLED && liveSession?.organizationSelectionRequired) {
    return (
      <ConnectEntryScreen
        mode="choose"
        language={currentLang}
        onLanguageChange={setCurrentLang}
        session={liveSession}
        onGoogle={handleGoogleEntry}
        onHub={handleHubEntry}
        onUseAnotherAccount={handleUseAnotherAccount}
        onSelectOrganization={handleDirectOrganizationSelect}
      />
    );
  }
  if (CONNECT_LIVE_MODE_ENABLED && !liveSession) {
    return (
      <ConnectEntryScreen
        mode="login"
        language={currentLang}
        onLanguageChange={setCurrentLang}
        session={liveSession}
        onGoogle={handleGoogleEntry}
        onHub={handleHubEntry}
        onUseAnotherAccount={handleUseAnotherAccount}
        onSelectOrganization={handleDirectOrganizationSelect}
      />
    );
  }

  if (
    CONNECT_LIVE_MODE_ENABLED &&
    liveSession &&
    window.location.pathname === '/link/whatsapp'
  ) {
    return <WhatsAppLinkPage session={liveSession} currentLang={currentLang} />;
  }

  const context = liveSession?.context ?? demoContext;
  const isLive = Boolean(liveSession);
  const showRadar = isLive && isGlobalGovernanceRole(context.user.systemRole);
  const canPreviewExperience = isLive && isGlobalGovernanceRole(context.user.systemRole);
  const activeMembership = context.memberships.find(
    (membership) => membership.organizationId === context.activeOrganization.id,
  );
  const realExperienceProfile = resolveRealExperienceProfile(
    context.user.systemRole,
    activeMembership?.organizationRole,
  );
  const effectiveExperienceProfile = resolveExperienceProfile(
    canPreviewExperience ? previewConfig.view : 'real',
    realExperienceProfile,
  );
  const previewOrganization = context.availableOrganizations.find(
    (organization) => organization.id === previewConfig.organizationId,
  ) || context.activeOrganization;

  const handleExperienceViewChange = (view: ExperienceView) => {
    if (!canPreviewExperience) return;
    setPreviewConfig((current) => ({ ...current, view }));
    setActiveRoute('overview');
  };

  const handleSelectOrg = async (orgId: string) => {
    if (isLive && liveSession) {
      if (orgId === liveSession.context.activeOrganization.id) return;
      setLiveBootState('loading');
      try {
        const nextSession = await liveSession.selectOrganization(orgId);
        setLiveSession(nextSession);
        setPreviewConfig((current) => ({
          ...current,
          view: 'real',
          organizationId: nextSession.context.activeOrganization.id,
        }));
        setActiveRoute('overview');
        setLiveBootErrorCode(null);
        setLiveBootState('idle');
      } catch (error) {
        setLiveBootErrorCode(safeBootstrapErrorCode(error));
        setLiveBootState('failed');
      }
      return;
    }

    const selectedOrg = context.availableOrganizations.find((o) => o.id === orgId);
    if (selectedOrg) {
      setDemoContext((prev) => ({
        ...prev,
        activeOrganization: selectedOrg,
      }));
    }
  };

  const renderDemoPage = () => {
    switch (activeRoute) {
      case 'overview':
        return <OverviewPage context={context} currentLang={currentLang} onNavigate={setActiveRoute} />;
      case 'inbox':
        return <InboxPage context={context} currentLang={currentLang} onNavigate={setActiveRoute} />;
      case 'menu':
        return <ConversationalMenuPage context={context} currentLang={currentLang} />;
      case 'contacts': return <ContactsPage />;
      case 'agents': return <AgentsPage />;
      case 'knowledge': return <KnowledgePage />;
      case 'automations': return <AutomationsPage />;
      case 'tools': return <ToolsPage context={context} currentLang={currentLang} />;
      case 'channels': return <ChannelsPage />;
      case 'analytics': return <AnalyticsPage />;
      case 'audit': return <AuditPage />;
      case 'settings': return <SettingsPage context={context} />;
      case 'docs': return <DocsPage />;
      default: return <OverviewPage context={context} currentLang={currentLang} onNavigate={setActiveRoute} />;
    }
  };

  const renderCurrentPage = () => {
    if (!liveSession) return renderDemoPage();
    if (activeRoute === 'journey-followup') {
      return <JourneyFollowupConnectPage session={liveSession} currentLang={currentLang} />;
    }
    if (activeRoute === 'overview') {
      return (
        <AdaptiveHomePage
          session={liveSession}
          currentLang={currentLang}
          profile={effectiveExperienceProfile}
          onNavigate={(route,targetId)=>{setAttentionTarget(targetId?{route,id:targetId,organizationId:liveSession.expectedOrganizationId}:null);setActiveRoute(route);}}
          showRadar={showRadar}
          previewConfig={canPreviewExperience ? previewConfig : undefined}
          previewOrganizationName={previewOrganization.name}
        />
      );
    }
    if (activeRoute === 'developer' && canPreviewExperience) {
      return (
        <DeveloperPreviewPage
          session={liveSession}
          currentLang={currentLang}
          config={previewConfig}
          showRadar={showRadar}
          onChange={setPreviewConfig}
          onChangeLang={setCurrentLang}
          onOpenHome={() => setActiveRoute('overview')}
        />
      );
    }
    if (activeRoute === 'assist') {
      return <LiveCorePage session={liveSession} currentLang={currentLang} />;
    }
    if (activeRoute === 'inbox') {
      return <LiveInboxPage session={liveSession} currentLang={currentLang} initialConversationId={attentionTarget?.route==='inbox'&&attentionTarget.organizationId===liveSession.expectedOrganizationId?attentionTarget.id:undefined} onNavigate={setActiveRoute} />;
    }
    if (activeRoute === 'radar' && showRadar) {
      return <RadarPage session={liveSession} currentLang={currentLang} initialPersonId={attentionTarget?.route==='radar'&&attentionTarget.organizationId===liveSession.expectedOrganizationId?attentionTarget.id:undefined} />;
    }
    if (activeRoute === 'opportunities' && showRadar) {
      return <CommercialOpportunitiesPage session={liveSession} currentLang={currentLang} onNavigate={setActiveRoute} />;
    }
    if (activeRoute === 'playbooks' && showRadar) {
      return <CommercialPlaybooksPage session={liveSession} currentLang={currentLang} onNavigate={setActiveRoute} />;
    }
    if (activeRoute === 'composer' && showRadar) {
      return <CommercialComposerPage session={liveSession} currentLang={currentLang} onNavigate={setActiveRoute} />;
    }
    if (activeRoute === 'channels') {
      return <LiveChannelsPage session={liveSession} currentLang={currentLang} onNavigate={setActiveRoute} />;
    }
    if (activeRoute === 'audit') {
      return <LiveOperationsPage session={liveSession} currentLang={currentLang} />;
    }
    if (activeRoute === 'automations') {
      return <LiveAutomationsPage session={liveSession} currentLang={currentLang} onNavigate={setActiveRoute} />;
    }
    if (activeRoute === 'agents') {
      return <LiveProductAgentsPage session={liveSession} currentLang={currentLang} onNavigate={setActiveRoute} />;
    }
    if ((activeRoute === 'sources' || activeRoute === 'imports') && showRadar) {
      return <PersonalSourcesPage session={liveSession} currentLang={currentLang} onNavigate={setActiveRoute} />;
    }
    if (activeRoute === 'followups' && showRadar) {
      return <RelationshipIntelligencePage session={liveSession} currentLang={currentLang} initialTab="followups" commercialMode onNavigate={setActiveRoute} />;
    }
    if (activeRoute === 'intelligence' && showRadar) {
      return <RelationshipIntelligencePage session={liveSession} currentLang={currentLang} />;
    }
    if (activeRoute === 'contacts' && showRadar) {
      return <LivePeoplePage session={liveSession} currentLang={currentLang} />;
    }

    const item = stagedLiveCopy[currentLang][activeRoute] || stagedLiveCopy[currentLang].fallback;
    return (
      <LiveStagedSection
        title={item.title}
        description={item.description}
        actionLabel={item.actionLabel}
        onAction={item.actionRoute ? () => setActiveRoute(item.actionRoute!) : undefined}
        statusLabel={controlledLabel[currentLang]}
      />
    );
  };

  return (
    <Shell
      context={context}
      activeRoute={activeRoute}
      currentLang={currentLang}
      onNavigate={(route)=>{setAttentionTarget(null);setActiveRoute(route);}}
      onSelectOrg={handleSelectOrg}
      onChangeLang={setCurrentLang}
      isLive={isLive}
      notificationSession={liveSession ?? undefined}
      showRadar={showRadar}
      experienceProfile={effectiveExperienceProfile}
      experienceView={previewConfig.view}
      canPreviewExperience={canPreviewExperience}
      onExperienceViewChange={handleExperienceViewChange}
    >
      {renderCurrentPage()}
    </Shell>
  );
}
