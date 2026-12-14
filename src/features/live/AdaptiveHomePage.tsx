import React, { useEffect, useMemo, useRef, useState } from 'react';
import './adaptive-home-next.css';
import { SUPPORT_PRODUCTS, SUPPORT_COPY } from '../../core/routing/supportIntake';
import {
  ArrowRight,
  BellRing,
  Briefcase,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Clock3,
  CreditCard,
  Inbox,
  MessageSquareText,
  Music2,
  Radio,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
} from 'lucide-react';
import { LiveConnectSession } from '../../core/client/liveConnectSession';
import { ExperiencePreviewConfig, ExperienceProfile } from '../../core/client/liveSurfacePolicy';
import { LiveInboxClient, type LiveInboxConversation } from '../../core/client/liveInboxClient';
import { PersonalRadarClient, type RadarClientPerson } from '../../core/client/personalRadarClient';
import { LiveOperationsClient, type OperationalReadiness } from '../../core/client/liveOperationsClient';
import { LanguageCode } from '../../types';

interface AdaptiveHomePageProps {
  session: LiveConnectSession;
  currentLang: LanguageCode;
  profile: ExperienceProfile;
  onNavigate: (route: string, targetId?: string) => void;
  showRadar: boolean;
  previewConfig?: ExperiencePreviewConfig;
  previewOrganizationName?: string;
}

type AttentionKind = 'conversation' | 'commercial' | 'operation' | 'assist';

type AttentionItem = {
  id: string;
  kind: AttentionKind;
  title: string;
  meta: string;
  badge: string;
  route: string;
  actionLabel: string;
  reason: string;
  nextStep: string;
  timestamp?: string;
  targetId?: string;
  accent: 'cyan' | 'amber' | 'violet' | 'slate';
  sourceLabel?: string;
  personLabel?: string;
};

const copy = {
  'pt-BR': {
    dayEyebrow: 'VISÃO DO ECOSSISTEMA',
    helloMorning: 'Bom dia',
    helloAfternoon: 'Boa tarde',
    helloEvening: 'Boa noite',
    subtitle: 'Conversas, contexto e próximos passos.',
    attention: 'Precisa da sua atenção',
    all: 'Tudo',
    support: 'Atendimento',
    approvals: 'Aprovações',
    followups: 'Follow-ups',
    empty: 'Nenhuma pendência neste filtro',
    emptyDesc: 'Quando houver algo real para resolver, ele aparece aqui — sem contadores inventados.',
    open: 'Abrir',
    context: 'Contexto da seleção',
    noSelection: 'Selecione um item para ver o contexto.',
    organization: 'Organização',
    source: 'Origem',
    owner: 'Responsável',
    next: 'Próximo passo',
    evidence: 'Evidências',
    activity: 'Atividade',
    apps: 'Conversar com seus aplicativos',
    askPlaceholder: 'O que você precisa consultar ou resolver?',
    accessHint: 'Acesso conforme suas permissões.',
    operation: 'Operação',
    operationHint: 'Acesso rápido à operação do ecossistema.',
    channels: 'Canais',
    agents: 'Agentes',
    automations: 'Automações',
    state: 'Consultar estado',
    realData: 'Dados reais',
    controlled: 'Ativação controlada',
    simulated: 'Cenário de pré-visualização',
    simulatedDesc: 'A prévia altera apenas a apresentação. Ações reais ficam bloqueadas em cenários simulados.',
    whatsapp: 'WhatsApp',
    radar: 'Radar',
    musicScale: 'MusicScale',
    musicScaleDesc: 'Escalas e repertório',
    nestJourney: 'NestJourney',
    nestJourneyDesc: 'Acolhimento e acompanhamento',
    nestFinance: 'NestFinance',
    nestFinanceDesc: 'Contagem e pendências',
    appUnavailable: 'Aplicativo não disponível nesta organização',
    conversationNew: 'Responder conversa',
    conversationProgress: 'Continuar atendimento',
    conversationWaitingTeam: 'Equipe precisa agir',
    conversationReason: 'Conversa real persistida na Inbox do Connect.',
    conversationNext: 'Abra a conversa, confira o histórico e responda ou encaminhe com segurança.',
    commercialFollowup: 'Retomar uma conversa',
    commercialReason: 'Follow-up comercial registrado e pronto para acompanhamento.',
    commercialNext: 'Revise o contexto e prepare a próxima mensagem antes de abrir o WhatsApp.',
    commercialSignal: 'Revisar oportunidade',
    commercialSignalReason: 'Sinal explicável do Radar com contexto disponível.',
    commercialSignalNext: 'Confira a evidência, valide a relevância e escolha a próxima ação.',
    operationsAttention: 'Revisar operação',
    operationsReason: 'Há uma área operacional disponível para conferência.',
    operationsNext: 'Abra a área correspondente para consultar o estado real.',
    assistTitle: 'Consultar seus aplicativos',
    assistReason: 'Use o Assist para consultar informações autorizadas sem navegar por cada aplicativo.',
    assistNext: 'Faça uma pergunta. O app de domínio continua validando dados e permissões.',
    profile: {
      ceo: 'Visão CEO',
      musician: 'Músico',
      worship_leader: 'Líder de louvor',
      pastor_leader: 'Pastor ou líder',
      support: 'Atendimento',
      commercial: 'Comercial',
      organization_admin: 'Administrador',
    },
  },
  'en-US': {
    dayEyebrow: 'ECOSYSTEM VIEW',
    helloMorning: 'Good morning',
    helloAfternoon: 'Good afternoon',
    helloEvening: 'Good evening',
    subtitle: 'Conversations, context and next steps.',
    attention: 'Needs your attention',
    all: 'All',
    support: 'Support',
    approvals: 'Approvals',
    followups: 'Follow-ups',
    empty: 'Nothing pending in this filter',
    emptyDesc: 'When something real needs action, it appears here — without invented counters.',
    open: 'Open',
    context: 'Selection context',
    noSelection: 'Select an item to inspect its context.',
    organization: 'Organization',
    source: 'Source',
    owner: 'Owner',
    next: 'Next step',
    evidence: 'Evidence',
    activity: 'Activity',
    apps: 'Talk to your apps',
    askPlaceholder: 'What do you need to check or resolve?',
    accessHint: 'Access follows your permissions.',
    operation: 'Operations',
    operationHint: 'Quick access to ecosystem operations.',
    channels: 'Channels',
    agents: 'Agents',
    automations: 'Automations',
    state: 'Check status',
    realData: 'Real data',
    controlled: 'Controlled activation',
    simulated: 'Preview scenario',
    simulatedDesc: 'Preview changes presentation only. Real actions stay locked in simulated scenarios.',
    whatsapp: 'WhatsApp',
    radar: 'Radar',
    musicScale: 'MusicScale',
    musicScaleDesc: 'Schedules and repertoire',
    nestJourney: 'NestJourney',
    nestJourneyDesc: 'Welcome and follow-up',
    nestFinance: 'NestFinance',
    nestFinanceDesc: 'Count and pending work',
    appUnavailable: 'App unavailable for this organization',
    conversationNew: 'Reply to conversation',
    conversationProgress: 'Continue support',
    conversationWaitingTeam: 'Team action required',
    conversationReason: 'Real conversation persisted in Connect Inbox.',
    conversationNext: 'Open the conversation, review history and reply or hand off safely.',
    commercialFollowup: 'Resume a conversation',
    commercialReason: 'A recorded commercial follow-up is ready for attention.',
    commercialNext: 'Review context and prepare the next message before opening WhatsApp.',
    commercialSignal: 'Review opportunity',
    commercialSignalReason: 'Explainable Radar signal with context available.',
    commercialSignalNext: 'Inspect the evidence, validate relevance and choose the next action.',
    operationsAttention: 'Review operations',
    operationsReason: 'An operational area is available for review.',
    operationsNext: 'Open the relevant area to inspect its real state.',
    assistTitle: 'Ask your apps',
    assistReason: 'Use Assist to query authorized information without navigating every app.',
    assistNext: 'Ask a question. The domain app still validates data and permissions.',
    profile: {
      ceo: 'CEO view',
      musician: 'Musician',
      worship_leader: 'Worship leader',
      pastor_leader: 'Pastor or leader',
      support: 'Support',
      commercial: 'Commercial',
      organization_admin: 'Administrator',
    },
  },
  'es-ES': {
    dayEyebrow: 'VISTA DEL ECOSISTEMA',
    helloMorning: 'Buenos días',
    helloAfternoon: 'Buenas tardes',
    helloEvening: 'Buenas noches',
    subtitle: 'Conversaciones, contexto y próximos pasos.',
    attention: 'Necesita tu atención',
    all: 'Todo',
    support: 'Atención',
    approvals: 'Aprobaciones',
    followups: 'Follow-ups',
    empty: 'No hay pendientes en este filtro',
    emptyDesc: 'Cuando exista algo real para resolver, aparecerá aquí — sin contadores inventados.',
    open: 'Abrir',
    context: 'Contexto de la selección',
    noSelection: 'Selecciona un elemento para ver su contexto.',
    organization: 'Organización',
    source: 'Origen',
    owner: 'Responsable',
    next: 'Próximo paso',
    evidence: 'Evidencias',
    activity: 'Actividad',
    apps: 'Hablar con tus aplicaciones',
    askPlaceholder: '¿Qué necesitas consultar o resolver?',
    accessHint: 'Acceso según tus permisos.',
    operation: 'Operación',
    operationHint: 'Acceso rápido a la operación del ecosistema.',
    channels: 'Canales',
    agents: 'Agentes',
    automations: 'Automatizaciones',
    state: 'Consultar estado',
    realData: 'Datos reales',
    controlled: 'Activación controlada',
    simulated: 'Escenario de vista previa',
    simulatedDesc: 'La vista previa cambia solo la presentación. Las acciones reales quedan bloqueadas en escenarios simulados.',
    whatsapp: 'WhatsApp',
    radar: 'Radar',
    musicScale: 'MusicScale',
    musicScaleDesc: 'Escalas y repertorio',
    nestJourney: 'NestJourney',
    nestJourneyDesc: 'Acogida y seguimiento',
    nestFinance: 'NestFinance',
    nestFinanceDesc: 'Conteo y pendientes',
    appUnavailable: 'Aplicación no disponible en esta organización',
    conversationNew: 'Responder conversación',
    conversationProgress: 'Continuar atención',
    conversationWaitingTeam: 'El equipo debe actuar',
    conversationReason: 'Conversación real persistida en la Inbox de Connect.',
    conversationNext: 'Abre la conversación, revisa el historial y responde o deriva con seguridad.',
    commercialFollowup: 'Retomar una conversación',
    commercialReason: 'Un follow-up comercial registrado está listo para seguimiento.',
    commercialNext: 'Revisa el contexto y prepara el próximo mensaje antes de abrir WhatsApp.',
    commercialSignal: 'Revisar oportunidad',
    commercialSignalReason: 'Señal explicable del Radar con contexto disponible.',
    commercialSignalNext: 'Revisa la evidencia, valida relevancia y elige la próxima acción.',
    operationsAttention: 'Revisar operación',
    operationsReason: 'Hay un área operativa disponible para revisión.',
    operationsNext: 'Abre el área correspondiente para consultar su estado real.',
    assistTitle: 'Consultar tus aplicaciones',
    assistReason: 'Usa Assist para consultar información autorizada sin navegar por cada aplicación.',
    assistNext: 'Haz una pregunta. La aplicación de dominio sigue validando datos y permisos.',
    profile: {
      ceo: 'Vista CEO',
      musician: 'Músico',
      worship_leader: 'Líder de alabanza',
      pastor_leader: 'Pastor o líder',
      support: 'Atención',
      commercial: 'Comercial',
      organization_admin: 'Administrador',
    },
  },
} satisfies Record<LanguageCode, any>;

function greeting(language: LanguageCode, hour: number, firstName: string, t: typeof copy['pt-BR']) {
  const prefix = hour < 12 ? t.helloMorning : hour < 18 ? t.helloAfternoon : t.helloEvening;
  return `${prefix}, ${firstName}.`;
}



function formatDate(language: LanguageCode, date = new Date()) {
  return new Intl.DateTimeFormat(language, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

function formatTime(language: LanguageCode, value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit' }).format(date);
}

function conversationTitle(conversation: LiveInboxConversation, t: typeof copy['pt-BR']) {
  if (conversation.status === 'new') return t.conversationNew;
  if (conversation.status === 'waiting_team') return t.conversationWaitingTeam;
  return t.conversationProgress;
}

function isConversationActionable(conversation: LiveInboxConversation) {
  return ['new', 'in_progress', 'waiting_team'].includes(conversation.status);
}

function realApps(session: LiveConnectSession) {
  return new Set(
    session.context.appAccess
      .filter((item) => item.access)
      .map((item) => item.appId.toLocaleLowerCase('en-US')),
  );
}

export const AdaptiveHomePage: React.FC<AdaptiveHomePageProps> = ({
  session,
  currentLang,
  profile,
  onNavigate,
  showRadar,
  previewConfig,
  previewOrganizationName,
}) => {
  const t = copy[currentLang];
  const inboxClient = useMemo(() => new LiveInboxClient(session), [session]);
  const radarClient = useMemo(() => new PersonalRadarClient(session), [session]);
  const operationsClient = useMemo(() => new LiveOperationsClient(session), [session]);
  const [conversations, setConversations] = useState<LiveInboxConversation[]>([]);
  const [radarPeople, setRadarPeople] = useState<RadarClientPerson[]>([]);
  const [operationalReadiness, setOperationalReadiness] = useState<OperationalReadiness | null>(null);
  const [homeLoading, setHomeLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'support' | 'followups'>('all');
  const [selectedId, setSelectedId] = useState('');
  const [homeNotice, setHomeNotice] = useState('');
  const [homeLoadFailed, setHomeLoadFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [contextExpanded, setContextExpanded] = useState(false);
  const contextRef = useRef<HTMLElement>(null);
  const ui = ({ 'pt-BR': { today:'Seu dia', now:'Para resolver agora', items:'Itens neste painel', next:'A seguir', showAll:'Ver todos', showLess:'Ver menos', details:'Ver contexto', inbox:'Abrir conversas', more:'Mais ações', partial:'Alguns dados não puderam ser carregados.', unknown:'Origem não identificada', ask:'Pergunte ao Connect', loading:'Carregando seu dia', queue:'Conversas', follow:'Oportunidades', other:'Outros', allClear:'Nenhuma pendência encontrada neste painel.' }, 'en-US': {today:'Your day',now:'Needs action now',items:'Items on this screen',next:'Up next',showAll:'Show all',showLess:'Show less',details:'View context',inbox:'Open conversations',more:'More actions',partial:'Some data could not be loaded.',unknown:'Unknown source',ask:'Ask Connect',loading:'Loading your day',queue:'Conversations',follow:'Opportunities',other:'Other',allClear:'No pending items found on this screen.'}, 'es-ES': {today:'Tu día',now:'Para resolver ahora',items:'Elementos en este panel',next:'A continuación',showAll:'Ver todos',showLess:'Ver menos',details:'Ver contexto',inbox:'Abrir conversaciones',more:'Más acciones',partial:'No se pudieron cargar algunos datos.',unknown:'Origen no identificado',ask:'Pregunta a Connect',loading:'Cargando tu día',queue:'Conversaciones',follow:'Oportunidades',other:'Otros',allClear:'No hay pendientes en este panel.'} } as const)[currentLang];

  const syntheticPreview = Boolean(previewConfig && (
    previewConfig.organizationId !== session.context.activeOrganization.id ||
    previewConfig.product !== 'auto' ||
    previewConfig.plan !== 'real' ||
    previewConfig.accountState !== 'active' ||
    previewConfig.dataMode !== 'real_permitted' ||
    previewConfig.capabilities !== null
  ));

  useEffect(() => {
    let cancelled = false;
    setHomeLoading(true);
    setHomeNotice('');
    setHomeLoadFailed(false);

    const load = async () => {
      const inboxPromise = inboxClient.listConversations(20)
        .then((items) => { if (!cancelled) setConversations(items); })
        .catch(() => { if (!cancelled) { setConversations([]); setHomeLoadFailed(true); } });

      const radarPromise = showRadar
        ? radarClient.getRadar()
            .then((result) => { if (!cancelled) setRadarPeople(result.people); })
            .catch(() => { if (!cancelled) { setRadarPeople([]); setHomeLoadFailed(true); } })
        : Promise.resolve();

      const operationsPromise = ['ceo', 'organization_admin'].includes(profile)
        ? operationsClient.getReadiness()
            .then((result) => { if (!cancelled) setOperationalReadiness(result); })
            .catch(() => { if (!cancelled) { setOperationalReadiness(null); setHomeLoadFailed(true); } })
        : Promise.resolve();

      await Promise.all([inboxPromise, radarPromise, operationsPromise]);
      if (!cancelled) setHomeLoading(false);
    };

    void load();
    return () => { cancelled = true; };
  }, [inboxClient, radarClient, operationsClient, profile, showRadar]);

  const attentionItems = useMemo<AttentionItem[]>(() => {
    const items: AttentionItem[] = [];

    conversations
      .filter(isConversationActionable)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 4)
      .forEach((conversation) => {
        items.push({
          id: `conversation:${conversation.conversationId}`,
          kind: 'conversation',
          title: conversationTitle(conversation, t),
          meta: [conversation.contact?.displayName, conversation.contact?.phone].filter(Boolean).join(' · ') || t.whatsapp,
          personLabel: conversation.contact?.displayName || conversation.contact?.phone,
          sourceLabel: conversation.supportContext ? `${SUPPORT_PRODUCTS[conversation.supportContext.product]} · ${SUPPORT_COPY[currentLang].sources[conversation.supportContext.source]}` : undefined,
          targetId: conversation.conversationId,
          badge: t.support,
          route: 'inbox',
          actionLabel: t.open,
          reason: t.conversationReason,
          nextStep: t.conversationNext,
          timestamp: conversation.updatedAt,
          accent: conversation.status === 'waiting_team' ? 'amber' : 'cyan',
        });
      });

    if (showRadar) {
      const due = radarPeople
        .filter((person) => person.followUpAt && new Date(person.followUpAt).getTime() <= Date.now())
        .sort((a, b) => new Date(a.followUpAt || 0).getTime() - new Date(b.followUpAt || 0).getTime())
        .slice(0, 2);

      due.forEach((person) => {
        items.push({
          id: `followup:${person.id}`,
          kind: 'commercial',
          title: t.commercialFollowup,
          meta: person.probableName || person.displayName,
          badge: t.followups,
          route: 'radar',
          targetId: person.id,
          actionLabel: t.open,
          reason: t.commercialReason,
          nextStep: t.commercialNext,
          timestamp: person.followUpAt || undefined,
          accent: 'violet',
        });
      });

      const signaled = radarPeople
        .filter((person) => person.signals?.length && !due.some((item) => item.id === person.id))
        .slice(0, 2);

      signaled.forEach((person) => {
        const signal = person.signals[0];
        items.push({
          id: `radar:${person.id}`,
          kind: 'commercial',
          title: t.commercialSignal,
          meta: person.probableName || person.displayName,
          badge: t.radar,
          route: 'radar',
          targetId: person.id,
          actionLabel: t.open,
          reason: signal?.reason || t.commercialSignalReason,
          nextStep: signal?.nextAction || t.commercialSignalNext,
          timestamp: person.lastDateKey || undefined,
          accent: 'violet',
        });
      });
    }

    if (operationalReadiness && operationalReadiness.overall !== 'ready') {
      const blockedGate = operationalReadiness.gates.find((gate) => gate.status === 'blocked')
        || operationalReadiness.gates.find((gate) => gate.status === 'controlled');
      items.push({
        id: 'operation:readiness',
        kind: 'operation',
        title: t.operationsAttention,
        meta: blockedGate?.id || operationalReadiness.overall,
        badge: t.operation,
        route: 'audit',
        actionLabel: t.open,
        reason: blockedGate?.detail || t.operationsReason,
        nextStep: t.operationsNext,
        timestamp: operationalReadiness.generatedAt,
        accent: operationalReadiness.overall === 'blocked' ? 'amber' : 'slate',
      });
    }

    if (items.length === 0 && ['musician', 'worship_leader', 'pastor_leader'].includes(profile)) {
      items.push({
        id: 'assist:musicscale',
        kind: 'assist',
        title: t.assistTitle,
        meta: t.musicScale,
        badge: 'Assist',
        route: 'assist',
        actionLabel: t.open,
        reason: t.assistReason,
        nextStep: t.assistNext,
        accent: 'cyan',
      });
    }

    return items;
  }, [conversations, radarPeople, operationalReadiness, profile, showRadar, t, currentLang]);

  const filteredItems = attentionItems.filter((item) => {
    if (filter === 'support') return item.kind === 'conversation';
    if (filter === 'followups') return item.kind === 'commercial';
    return true;
  });

  useEffect(() => {
    if (!filteredItems.length) {
      setSelectedId('');
      return;
    }
    if (!filteredItems.some((item) => item.id === selectedId)) {
      setSelectedId(filteredItems[0].id);
    }
  }, [filteredItems, selectedId]);

  const selected = attentionItems.find((item) => item.id === selectedId) || null;
  const apps = realApps(session);
  const firstName = session.context.user.name.trim().split(/\s+/)[0] || session.context.user.name;
  const now = new Date();
  const pageGreeting = greeting(currentLang, now.getHours(), firstName, t);
  const organizationName = previewOrganizationName || session.context.activeOrganization.name;

  const appCards = [
    { id: 'musicscale', label: t.musicScale, description: t.musicScaleDesc, icon: Music2 },
    { id: 'nestjourney', label: t.nestJourney, description: t.nestJourneyDesc, icon: Users },
    { id: 'nestfinance', label: t.nestFinance, description: t.nestFinanceDesc, icon: CreditCard },
  ];

  const activeApps = appCards.filter((app) => apps.has(app.id));
  const shownApps = activeApps;

  const performNavigate = (route: string, targetId?: string) => {
    if (syntheticPreview) {
      setHomeNotice(t.simulatedDesc);
      return;
    }
    onNavigate(route, targetId);
  };

  const counts = { all: attentionItems.length, support: attentionItems.filter(i => i.kind === 'conversation').length, followups: attentionItems.filter(i => i.kind === 'commercial').length };
  const spotlight = filteredItems[0];
  const remaining = filteredItems.slice(1);
  const visibleItems = expanded ? remaining : remaining.slice(0, 3);
  const chooseFilter = (id: typeof filter) => { setFilter(id); setExpanded(false); };
  const viewContext = (item: AttentionItem) => { setSelectedId(item.id); setContextExpanded(true); requestAnimationFrame(() => contextRef.current?.scrollIntoView({ block: 'nearest' })); };
  const itemIcon = (item: AttentionItem) => item.kind === 'conversation' ? MessageSquareText : item.kind === 'commercial' ? Briefcase : item.kind === 'operation' ? Workflow : Sparkles;
  const itemName = (item: AttentionItem) => item.personLabel || item.meta || item.title;
  const itemSource = (item: AttentionItem) => item.kind === 'conversation' ? item.sourceLabel || ui.unknown : item.badge;

  return (
    <main className="cn-day mx-auto w-full max-w-[1280px] pb-8">
      <header className="cn-day-header">
        <div>
          <p className="cn-day-date">{formatDate(currentLang, now)}</p>
          <h1>{pageGreeting}</h1>
        </div>
        <span className="cn-day-profile" title={organizationName}>{t.profile[profile]}</span>
      </header>

      {syntheticPreview && <section className="cn-day-notice"><Sparkles size={18}/><div><strong>{t.simulated}</strong><p>{t.simulatedDesc}</p></div></section>}
      {homeNotice && <div role="status" className="cn-day-notice">{homeNotice}</div>}
      {homeLoadFailed && <div role="status" className="cn-day-notice"><CircleAlert size={18}/>{ui.partial}</div>}

      <section className="cn-apps" aria-label={t.apps}>
        <div className="cn-section-heading"><h2>{t.apps}</h2></div>
        {shownApps.length > 0 ? <div className="cn-app-rail">
          {shownApps.map(app => {
            const Icon = app.icon;
            return <button key={app.id} type="button" disabled={!apps.has(app.id)} onClick={() => performNavigate('assist')} className="cn-app-chip connect-focus" title={app.description}>
              <span className="cn-app-icon"><Icon size={17}/></span><span><strong>{app.label}</strong><small>{app.description}</small></span><ChevronRight size={14}/>
            </button>;
          })}
        </div> : <p className="cn-app-unavailable">{t.appUnavailable}</p>}
        <button type="button" onClick={() => performNavigate('assist')} className="cn-intelligence connect-focus">
          <span className="cn-intelligence-icon"><Sparkles size={22}/></span><span><strong>{ui.ask}</strong><small>{t.askPlaceholder}</small></span><ArrowRight size={18}/>
        </button>
        <p className="cn-access-hint">{t.accessHint}</p>
      </section>
      <section className="cn-overview" aria-label={ui.today}>
        <div className="cn-summary">
          <span>{ui.items}</span>
          <strong>{homeLoading ? '—' : counts.all}</strong>
          <p>{t.attention}</p>
        </div>
        <div className="cn-metrics">
          {([['support', ui.queue, MessageSquareText], ['followups', ui.follow, Briefcase]] as const).map(([id, label, Icon]) => (
            <button key={id} type="button" onClick={() => chooseFilter(id)} aria-pressed={filter === id} className="cn-metric connect-focus">
              <Icon size={18}/><strong>{homeLoading ? '—' : counts[id]}</strong><span>{label}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="cn-workspace">
        <section className="cn-work">
          <div className="cn-section-heading"><h2>{t.attention}</h2><span>{homeLoading ? '—' : filteredItems.length}</span></div>
          <div className="cn-filters" role="group" aria-label={t.attention}>
            {([['all', t.all], ['support', t.support], ['followups', t.followups]] as const).map(([id,label]) => (
              <button key={id} type="button" className="connect-focus" aria-pressed={filter === id} onClick={() => chooseFilter(id)}>{label}</button>
            ))}
          </div>
          {homeLoading ? <div role="status" className="cn-skeleton"><span/><span/><span/><span className="sr-only">{ui.loading}</span></div>
          : !spotlight ? <div className="cn-empty"><CheckCircle2 size={28}/><strong>{homeLoadFailed ? ui.partial : t.empty}</strong><p>{homeLoadFailed ? '' : ui.allClear}</p></div>
          : <>
            <article className="cn-spotlight" data-accent={spotlight.accent}>
              <div className="cn-spotlight-label"><span className="cn-dot"/>{ui.now}<span>{itemSource(spotlight)}</span></div>
              <div className="cn-person">
                <span className="cn-person-avatar">{spotlight.personLabel ? spotlight.personLabel.replace(/^\+/, '').slice(0, 2).toUpperCase() : React.createElement(itemIcon(spotlight), {size:24})}</span>
                <div><h3>{itemName(spotlight)}</h3><p>{spotlight.title}</p></div>
              </div>
              <p className="cn-spotlight-reason">{spotlight.nextStep}</p>
              <div className="cn-spotlight-actions">
                <button type="button" className="cn-primary connect-focus" onClick={() => {setSelectedId(spotlight.id);performNavigate(spotlight.route, spotlight.targetId);}}>{spotlight.actionLabel} <ArrowRight size={18}/></button>
                <button type="button" className="cn-secondary connect-focus" onClick={() => viewContext(spotlight)}>{ui.details}</button>
              </div>
            </article>
            {remaining.length > 0 && <div className="cn-next-list">
              <div className="cn-section-heading"><h3>{ui.next}</h3><span>{remaining.length}</span></div>
              {visibleItems.map(item => {
                const Icon = itemIcon(item);
                return <div className="cn-task" key={item.id}>
                  <button type="button" className="cn-task-main connect-focus" onClick={() => {setSelectedId(item.id);performNavigate(item.route,item.targetId);}}>
                    <span className="cn-task-avatar" data-accent={item.accent}><Icon size={20}/></span>
                    <span className="cn-task-copy"><strong>{itemName(item)}</strong><span>{item.title} · {itemSource(item)}</span></span>
                    {item.timestamp && <time>{formatTime(currentLang,item.timestamp)}</time>}
                    <ChevronRight size={16}/>
                  </button>
                  <button type="button" className="cn-task-detail connect-focus" aria-label={ui.details + ': ' + itemName(item)} onClick={() => viewContext(item)}><CircleAlert size={17}/></button>
                </div>;
              })}
              {remaining.length > 3 && <button type="button" aria-expanded={expanded} className="cn-more connect-focus" onClick={() => setExpanded(v => !v)}>{expanded ? ui.showLess : ui.showAll + ' (' + remaining.length + ')'} <ChevronRight size={16}/></button>}
            </div>}
          </>}
        </section>

        <aside className="cn-context" data-expanded={contextExpanded} ref={contextRef} aria-label={t.context}>
          <div className="cn-context-head"><CircleAlert size={17}/><h2>{t.context}</h2><button type="button" className="cn-context-dismiss connect-focus" onClick={() => setContextExpanded(false)} aria-label={currentLang==='pt-BR'?'Fechar contexto':currentLang==='es-ES'?'Cerrar contexto':'Close context'}>×</button></div>
          {!selected ? <p>{t.noSelection}</p> : <>
            <h3>{selected.title}</h3><p>{selected.meta}</p>
            <dl><div><dt>{t.organization}</dt><dd>{organizationName}</dd></div><div><dt>{t.source}</dt><dd>{itemSource(selected)}</dd></div></dl>
            <div className="cn-context-copy"><strong>{t.evidence}</strong><p>{selected.reason}</p></div>
            <div className="cn-context-copy"><strong>{t.next}</strong><p>{selected.nextStep}</p></div>
            <button type="button" className="cn-primary connect-focus" onClick={() => performNavigate(selected.route, selected.targetId)}>{selected.actionLabel}<ArrowRight size={16}/></button>
          </>}
        </aside>
      </div>

      {['ceo', 'organization_admin'].includes(profile) && <section className="cn-operations">
        <div className="cn-section-heading"><h2>{t.operation}</h2><ShieldCheck size={18}/></div>
        <div className="cn-operation-grid">
          {[{route:'channels',label:t.channels,icon:Radio},{route:'agents',label:t.agents,icon:Users},{route:'automations',label:t.automations,icon:Workflow}].map(item => {
            const Icon = item.icon;
            return <button key={item.route} type="button" onClick={() => performNavigate(item.route)} className="cn-operation-button connect-focus"><Icon size={22}/><strong>{item.label}</strong><small>{t.state}</small></button>;
          })}
        </div>
      </section>}
    </main>
  );
};
