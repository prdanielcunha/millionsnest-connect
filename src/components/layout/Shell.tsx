import React, { useState } from 'react';
import type { LiveConnectSession } from '../../core/client/liveConnectSession';
import { NotificationCenter } from '../common/NotificationCenter';
import {
  Search,
  Bell,
  Sun,
  Moon,
  Building2,
  Globe,
  ChevronDown,
  ChevronUp,
  LayoutDashboard,
  MessageSquare,
  MessageSquareText,
  Wrench,
  Users,
  BrainCircuit,
  Workflow,
  Radio,
  LineChart,
  ShieldCheck,
  Settings,
  BookOpen,
  Radar,
  Database,
  Eye,
  Code2,
  Briefcase,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { EffectiveEcosystemContext, LanguageCode } from '../../types';
import { BrandLogo } from '../common/BrandLogo';
import { DemoBanner } from '../common/DemoBanner';
import { CommandPalette } from './CommandPalette';
import { MobileAppHeader } from './MobileAppHeader';
import { MobileNavigationDrawer } from './MobileNavigationDrawer';
import { getUxText } from '../../i18n/mobileUx';
import {
  EXPERIENCE_PREVIEW_OPTIONS,
  ExperienceProfile,
  ExperienceView,
  getExperienceNavigationRouteIds,
} from '../../core/client/liveSurfacePolicy';

interface ShellProps {
  children: React.ReactNode;
  context: EffectiveEcosystemContext;
  currentLang: LanguageCode;
  onChangeLang: (lang: LanguageCode) => void;
  onSelectOrg: (orgId: string) => void;
  activeRoute: string;
  onNavigate: (route: string) => void;
  isLive?: boolean;
  notificationSession?: LiveConnectSession;
  showRadar?: boolean;
  experienceProfile?: ExperienceProfile;
  experienceView?: ExperienceView;
  canPreviewExperience?: boolean;
  onExperienceViewChange?: (view: ExperienceView) => void;
}

type LiveNavSection = 'work' | 'relationship' | 'operations' | 'knowledge' | 'governance' | 'personal';
type LiveNavStatus = 'ready' | 'controlled' | 'next';

type LiveNavItem = {
  id: string;
  label: string;
  icon: React.ElementType;
  section: LiveNavSection;
  status: LiveNavStatus;
  childRoutes?: string[];
};

const radarLabels: Record<LanguageCode, string> = {
  'pt-BR': 'Radar',
  'en-US': 'Radar',
  'es-ES': 'Radar',
};

const sourceLabels: Record<LanguageCode, string> = {
  'pt-BR': 'Minhas fontes',
  'en-US': 'My sources',
  'es-ES': 'Mis fuentes',
};

const intelligenceLabels: Record<LanguageCode, string> = {
  'pt-BR': 'Inteligência',
  'en-US': 'Intelligence',
  'es-ES': 'Inteligencia',
};

const liveSearchLabels: Record<LanguageCode, string> = {
  'pt-BR': 'Buscar pessoas, conversas e ações',
  'en-US': 'Search people, conversations and actions',
  'es-ES': 'Buscar personas, conversaciones y acciones',
};

const liveFooterLabels: Record<LanguageCode, string> = {
  'pt-BR': 'Conhecimento e ferramentas',
  'en-US': 'Knowledge and tools',
  'es-ES': 'Conocimiento y herramientas',
};

const sectionLabels: Record<LiveNavSection, Record<LanguageCode, string>> = {
  work: { 'pt-BR': 'Trabalho', 'en-US': 'Work', 'es-ES': 'Trabajo' },
  relationship: { 'pt-BR': 'Relacionamento', 'en-US': 'Relationships', 'es-ES': 'Relaciones' },
  operations: { 'pt-BR': 'Operação', 'en-US': 'Operations', 'es-ES': 'Operación' },
  knowledge: { 'pt-BR': 'Conhecimento e ferramentas', 'en-US': 'Knowledge & tools', 'es-ES': 'Conocimiento y herramientas' },
  governance: { 'pt-BR': 'Governança', 'en-US': 'Governance', 'es-ES': 'Gobernanza' },
  personal: { 'pt-BR': 'Meu espaço', 'en-US': 'My space', 'es-ES': 'Mi espacio' },
};

const profileLabels: Record<ExperienceView, Record<LanguageCode, string>> = {
  real: { 'pt-BR': 'Minha visão real', 'en-US': 'My real view', 'es-ES': 'Mi vista real' },
  ceo: { 'pt-BR': 'Visão CEO', 'en-US': 'CEO view', 'es-ES': 'Vista CEO' },
  musician: { 'pt-BR': 'Músico', 'en-US': 'Musician', 'es-ES': 'Músico' },
  worship_leader: { 'pt-BR': 'Líder de louvor', 'en-US': 'Worship leader', 'es-ES': 'Líder de alabanza' },
  pastor_leader: { 'pt-BR': 'Pastor ou líder', 'en-US': 'Pastor or leader', 'es-ES': 'Pastor o líder' },
  support: { 'pt-BR': 'Atendimento', 'en-US': 'Support', 'es-ES': 'Atención' },
  commercial: { 'pt-BR': 'Comercial', 'en-US': 'Commercial', 'es-ES': 'Comercial' },
  organization_admin: { 'pt-BR': 'Administrador', 'en-US': 'Administrator', 'es-ES': 'Administrador' },
};

const previewLabels: Record<LanguageCode, { label: string; safe: string; exit: string }> = {
  'pt-BR': {
    label: 'Visualizar como',
    safe: 'Prévia de experiência — suas permissões reais não mudam',
    exit: 'Voltar à minha visão',
  },
  'en-US': {
    label: 'Preview as',
    safe: 'Experience preview — your real permissions do not change',
    exit: 'Back to my view',
  },
  'es-ES': {
    label: 'Visualizar como',
    safe: 'Vista previa de experiencia — tus permisos reales no cambian',
    exit: 'Volver a mi vista',
  },
};

const routeLabels: Record<string, Record<LanguageCode, string>> = {
  overview: { 'pt-BR': 'Seu dia', 'en-US': 'Your day', 'es-ES': 'Tu día' },
  inbox: { 'pt-BR': 'Conversas', 'en-US': 'Conversations', 'es-ES': 'Conversaciones' },
  contacts: { 'pt-BR': 'Pessoas', 'en-US': 'People', 'es-ES': 'Personas' },
  assist: { 'pt-BR': 'Assist', 'en-US': 'Assist', 'es-ES': 'Assist' },
  radar: { 'pt-BR': 'Radar', 'en-US': 'Radar', 'es-ES': 'Radar' },
  opportunities: { 'pt-BR': 'Comercial', 'en-US': 'Commercial', 'es-ES': 'Comercial' },
  playbooks: { 'pt-BR': 'Playbooks', 'en-US': 'Playbooks', 'es-ES': 'Playbooks' },
  composer: { 'pt-BR': 'Composer', 'en-US': 'Composer', 'es-ES': 'Composer' },
  intelligence: { 'pt-BR': 'Inteligência', 'en-US': 'Intelligence', 'es-ES': 'Inteligencia' },
  automations: { 'pt-BR': 'Automações', 'en-US': 'Automations', 'es-ES': 'Automatizaciones' },
  channels: { 'pt-BR': 'Canais', 'en-US': 'Channels', 'es-ES': 'Canales' },
  agents: { 'pt-BR': 'Agentes', 'en-US': 'Agents', 'es-ES': 'Agentes' },
  knowledge: { 'pt-BR': 'Conhecimento', 'en-US': 'Knowledge', 'es-ES': 'Conocimiento' },
  audit: { 'pt-BR': 'Auditoria', 'en-US': 'Audit', 'es-ES': 'Auditoría' },
  settings: { 'pt-BR': 'Políticas', 'en-US': 'Policies', 'es-ES': 'Políticas' },
  developer: { 'pt-BR': 'Central do desenvolvedor', 'en-US': 'Developer Center', 'es-ES': 'Central del desarrollador' },
  sources: { 'pt-BR': 'Fontes pessoais', 'en-US': 'Personal sources', 'es-ES': 'Fuentes personales' },
  imports: { 'pt-BR': 'Importações', 'en-US': 'Imports', 'es-ES': 'Importaciones' },
  preferences: { 'pt-BR': 'Preferências', 'en-US': 'Preferences', 'es-ES': 'Preferencias' },
};

const mobileLabels: Record<LanguageCode, { home: string; conversations: string; assist: string; more: string }> = {
  'pt-BR': { home: 'Início', conversations: 'Conversas', assist: 'Assist', more: 'Mais' },
  'en-US': { home: 'Home', conversations: 'Conversations', assist: 'Assist', more: 'More' },
  'es-ES': { home: 'Inicio', conversations: 'Conversaciones', assist: 'Assist', more: 'Más' },
};

function isCommercialRoute(route: string) {
  return ['opportunities', 'playbooks', 'composer'].includes(route);
}

export const Shell: React.FC<ShellProps> = ({
  children,
  context,
  currentLang,
  onChangeLang,
  onSelectOrg,
  activeRoute,
  onNavigate,
  isLive = false,
  notificationSession,
  showRadar = false,
  experienceProfile = 'musician',
  experienceView = 'real',
  canPreviewExperience = false,
  onExperienceViewChange,
}) => {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => { try { return localStorage.getItem('connect:theme') === 'light' ? 'light' : 'dark'; } catch { return 'dark'; } });
  const toggleTheme = () => { const next = theme === 'dark' ? 'light' : 'dark'; setTheme(next); try { localStorage.setItem('connect:theme', next); } catch {} };
  const themeLabel = currentLang === 'pt-BR' ? (theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro') : currentLang === 'es-ES' ? (theme === 'dark' ? 'Usar tema claro' : 'Usar tema oscuro') : (theme === 'dark' ? 'Use light theme' : 'Use dark theme');
  const [notificationScope, setNotificationScope] = useState<string | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [compactSidebar,setCompactSidebar]=useState(false);
  const sidebarToggleLabel=compactSidebar?(currentLang==='pt-BR'?'Expandir menu':currentLang==='es-ES'?'Expandir menú':'Expand menu'):(currentLang==='pt-BR'?'Recolher menu':currentLang==='es-ES'?'Contraer menú':'Collapse menu');
  const [isDesktopOrgMenuOpen, setIsDesktopOrgMenuOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const t = getUxText(currentLang);

  const demoNavItems = [
    { id: 'overview', label: t.navigation.overview, icon: LayoutDashboard },
    { id: 'inbox', label: t.navigation.inbox, icon: MessageSquare },
    ...(showRadar ? [
      { id: 'radar', label: radarLabels[currentLang], icon: Radar },
      { id: 'sources', label: sourceLabels[currentLang], icon: Database },
      { id: 'intelligence', label: intelligenceLabels[currentLang], icon: BrainCircuit },
    ] : []),
    { id: 'tools', label: t.navigation.tools, icon: Wrench },
    { id: 'contacts', label: t.navigation.contacts, icon: Users },
    { id: 'agents', label: t.navigation.agents, icon: BrainCircuit },
    { id: 'knowledge', label: t.navigation.knowledge, icon: BookOpen },
    { id: 'automations', label: t.navigation.automations, icon: Workflow },
    { id: 'channels', label: t.navigation.channels, icon: Radio },
    { id: 'analytics', label: t.navigation.analytics, icon: LineChart },
    { id: 'audit', label: t.navigation.audit, icon: ShieldCheck },
    { id: 'settings', label: t.navigation.settings, icon: Settings },
  ];

  const liveNavItems: LiveNavItem[] = [
    { id: 'overview', label: routeLabels.overview[currentLang], icon: LayoutDashboard, section: 'work', status: 'ready' },
    { id: 'inbox', label: routeLabels.inbox[currentLang], icon: MessageSquare, section: 'work', status: 'controlled' },
    { id: 'contacts', label: routeLabels.contacts[currentLang], icon: Users, section: 'work', status: 'ready' },
    { id: 'assist', label: routeLabels.assist[currentLang], icon: MessageSquareText, section: 'work', status: 'ready' },
    { id: 'radar', label: routeLabels.radar[currentLang], icon: Radar, section: 'relationship', status: 'ready' },
    {
      id: 'opportunities',
      label: routeLabels.opportunities[currentLang],
      icon: Briefcase,
      section: 'relationship',
      status: 'ready',
      childRoutes: ['followups', 'playbooks', 'composer'],
    },
    { id: 'channels', label: routeLabels.channels[currentLang], icon: Radio, section: 'operations', status: 'ready' },
    { id: 'agents', label: routeLabels.agents[currentLang], icon: BrainCircuit, section: 'operations', status: 'next' },
    { id: 'automations', label: routeLabels.automations[currentLang], icon: Workflow, section: 'operations', status: 'controlled' },
    { id: 'knowledge', label: routeLabels.knowledge[currentLang], icon: BookOpen, section: 'knowledge', status: 'next' },
    { id: 'settings', label: routeLabels.settings[currentLang], icon: Settings, section: 'knowledge', status: 'controlled' },
    { id: 'audit', label: routeLabels.audit[currentLang], icon: ShieldCheck, section: 'governance', status: 'ready' },
    { id: 'developer', label: routeLabels.developer[currentLang], icon: Code2, section: 'governance', status: 'ready' },
    { id: 'sources', label: routeLabels.sources[currentLang], icon: Database, section: 'personal', status: 'ready' },
    { id: 'imports', label: routeLabels.imports[currentLang], icon: Database, section: 'personal', status: 'ready' },
    { id: 'preferences', label: routeLabels.preferences[currentLang], icon: Settings, section: 'personal', status: 'controlled' },
  ];

  const effectiveExperienceProfile: ExperienceProfile = experienceProfile as ExperienceProfile;
  const visibleLiveRouteIds = new Set(getExperienceNavigationRouteIds(effectiveExperienceProfile, showRadar));
  const scope = notificationSession ? JSON.stringify([notificationSession.context.user.uid, notificationSession.expectedOrganizationId]) : null;
  const canOpenNotifications = Boolean(isLive && scope && visibleLiveRouteIds.has('inbox'));
  const openNotifications = canOpenNotifications ? () => setNotificationScope(scope) : undefined;
  const navItems = isLive
    ? liveNavItems.filter((item) => visibleLiveRouteIds.has(item.id))
    : demoNavItems;

  const liveSections: LiveNavSection[] = ['work', 'relationship', 'operations', 'knowledge', 'governance', 'personal'];

  const selectOrganization = (orgId: string) => {
    onSelectOrg(orgId);
    setIsDesktopOrgMenuOpen(false);
  };

  return (
    <div data-connect-theme={theme} data-live={isLive} data-inbox={isLive&&activeRoute==='inbox'} data-sidebar-compact={compactSidebar} className="min-h-[100dvh] flex flex-col bg-[#101017] overflow-x-hidden data-[live=true]:h-[100dvh] lg:data-[live=true]:h-auto">
      {!isLive && <DemoBanner currentLang={currentLang} />}

      <div className="flex-1 min-h-0 flex flex-col">
        <MobileAppHeader
          className="lg:hidden"
          context={context}
          isMobileMenuOpen={isMobileMenuOpen}
          setIsMobileMenuOpen={setIsMobileMenuOpen}
          setIsCommandPaletteOpen={setIsCommandPaletteOpen}
          currentLang={currentLang}
          onSelectOrg={onSelectOrg}
          onNavigate={onNavigate}
          isLive={isLive}
          onOpenNotifications={openNotifications}
          theme={theme}
          themeLabel={themeLabel}
          onToggleTheme={toggleTheme}
        />

        <MobileNavigationDrawer
          isOpen={isMobileMenuOpen}
          onClose={() => setIsMobileMenuOpen(false)}
          context={context}
          navItems={navItems}
          activeRoute={activeRoute}
          onNavigate={onNavigate}
          currentLang={currentLang}
          onChangeLang={onChangeLang}
          isLive={isLive}
          theme={theme}
          experienceView={experienceView}
          canPreviewExperience={canPreviewExperience}
          onExperienceViewChange={onExperienceViewChange}
        />

        <div className="flex-1 min-h-0 flex">
          <aside className="hidden lg:flex connect-desktop-sidebar flex-col connect-shell-panel border-r shrink-0">
            <div className="connect-desktop-brand">
              <div className="connect-desktop-brand-lockup"><BrandLogo layout="mark" markColor="color" className="connect-desktop-mark" decorative/><div className="connect-sidebar-label"><strong>Connect</strong><small>MillionsNest</small></div></div>
              <button type="button" onClick={()=>setCompactSidebar(x=>!x)} aria-label={sidebarToggleLabel} title={sidebarToggleLabel} aria-expanded={!compactSidebar} className="connect-focus connect-sidebar-toggle">{compactSidebar?<PanelLeftOpen size={18}/>:<PanelLeftClose size={18}/>}</button>
            </div>

            <div className="connect-desktop-nav-scroll flex-1 min-h-0 overflow-y-auto py-3">
              <nav className="px-2">
                {isLive ? liveSections.map((section) => {
                  const items = liveNavItems.filter(
                    (item) => item.section === section && visibleLiveRouteIds.has(item.id),
                  );
                  if (!items.length) return null;

                  return (
                    <div key={section} className="connect-desktop-nav-group mb-3">
                      <div className="connect-sidebar-label connect-desktop-section-title px-2.5 pb-2">
                        {sectionLabels[section][currentLang]}
                      </div>
                      <div className="space-y-0.5">
                        {items.map((item) => {
                          const Icon = item.icon;
                          const isActive = activeRoute === item.id || Boolean(item.childRoutes?.includes(activeRoute));
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => onNavigate(item.id)}
                              title={item.label}
                              aria-label={item.label}
                              className={`connect-desktop-nav-item connect-focus group relative flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-[13px] font-medium transition ${isActive
                                ? 'bg-[#302447]/70 text-[#EAFBFF]'
                                : 'text-[#9FB0C2] hover:bg-white/[0.035] hover:text-[#F4F3FA]'}`}
                              aria-current={isActive ? 'page' : undefined}
                            >
                              {isActive && <span className="absolute inset-y-2 left-0 w-[2px] rounded-r-full bg-[#B49AFF] shadow-[0_0_14px_rgba(102,217,239,.38)]" />}
                              <Icon className={`h-[16px] w-[16px] shrink-0 ${isActive ? 'text-[#B49AFF]' : 'text-[#A29EB5] group-hover:text-[#B7C7D7]'}`} />
                              <span className="connect-sidebar-label min-w-0 flex-1 truncate text-left">{item.label}</span>
                              {item.status !== 'ready' && (
                                <span
                                  className={`connect-sidebar-label h-1.5 w-1.5 shrink-0 rounded-full ${item.status === 'controlled' ? 'bg-[#F1C77A]/75' : 'bg-[#506277]'}`}
                                  title={item.status === 'controlled' ? 'Ativação controlada' : 'Próxima fase'}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                }) : (
                  <div className="space-y-1">
                    {navItems.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeRoute === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => onNavigate(item.id)}
                          title={item.label}
                          aria-label={item.label}
                          className={`connect-desktop-nav-item w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition ${isActive
                            ? 'bg-[#302447] text-[#EAFBFF] border border-[#B49AFF]/20'
                            : 'text-gray-300 hover:bg-white/5'}`}
                        >
                          <Icon className="w-4 h-4" />
                          <span className="connect-sidebar-label">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </nav>
            </div>

            {isLive && (
              <div className="connect-desktop-sidebar-footer border-t connect-divider px-3 py-2">
                <button
                  type="button"
                  onClick={() => onNavigate('knowledge')}
                  aria-label={liveFooterLabels[currentLang]}
                  title={liveFooterLabels[currentLang]}
                  className="connect-desktop-nav-item connect-focus flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-xs text-[#9895AA] hover:text-[#AFC0D1]"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span className="connect-sidebar-label">{liveFooterLabels[currentLang]}</span>
                </button>
                <a href="https://www.millionsnest.com" aria-label="MillionsNest" className="connect-sidebar-label connect-focus mt-2 inline-flex rounded px-1 py-1"><img src={`/brand/millionsnest/v1/logo-on-${theme}.png`} alt="MillionsNest" width={1400} height={282} style={{height:22,width:"auto",maxWidth:150,objectFit:"contain"}} /></a>
                <div className="connect-sidebar-label mt-1 truncate px-1 text-xs text-[#9692A8]">{context.activeOrganization.name}</div>
              </div>
            )}
          </aside>

          <section className="flex-1 min-w-0 min-h-0 flex flex-col">
            <header className="hidden lg:flex connect-desktop-header h-[62px] border-b connect-divider bg-[#15141E]/95 px-5 items-center gap-5 shrink-0">
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setIsDesktopOrgMenuOpen((open) => !open)}
                  className="connect-focus flex min-h-9 min-w-[190px] max-w-[250px] items-center gap-2.5 rounded-[9px] border border-[#373346] bg-[#191923] px-3 text-xs text-[#D5DEE8] transition hover:border-[#3D5369] hover:bg-[#162131]"
                  aria-expanded={isDesktopOrgMenuOpen}
                  aria-label={t.header.activeOrganization}
                >
                  <Building2 className="h-4 w-4 shrink-0 text-[#8FA6BB]" />
                  <span className="min-w-0 flex-1 truncate text-left font-semibold text-[#F3F1FA]">{context.activeOrganization.name}</span>
                  {isDesktopOrgMenuOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>

                {isDesktopOrgMenuOpen && (
                  <div className="absolute left-0 top-[calc(100%+.5rem)] z-50 w-[280px] overflow-hidden rounded-xl border border-[#3B364D] bg-[#191923]/98 p-1.5 shadow-[0_24px_70px_rgba(0,0,0,.48)] backdrop-blur-xl">
                    <div className="px-2.5 py-2 text-[9px] font-semibold uppercase tracking-[0.15em] text-[#9692A8]">
                      {isLive ? t.header.activeOrganization : t.header.organizations}
                    </div>
                    {context.availableOrganizations.map((org) => {
                      const isActive = org.id === context.activeOrganization.id;
                      return (
                        <button
                          key={org.id}
                          type="button"
                          onClick={() => selectOrganization(org.id)}
                          className={`connect-focus flex min-h-10 w-full items-center gap-3 rounded-lg px-2.5 text-left text-xs transition ${isActive ? 'bg-[#302447]/70 text-white' : 'text-[#B4B2C4] hover:bg-white/[0.04]'}`}
                        >
                          <span className={`h-2 w-2 rounded-full ${isActive ? 'bg-[#B49AFF]' : 'bg-[#45586B]'}`} />
                          <span className="min-w-0 flex-1 truncate font-medium">{org.name}</span>
                          {isActive && <span className="text-[9px] uppercase tracking-[.1em] text-[#76D9EC]">{org.plan}</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex min-w-0 flex-1 justify-center">
                <button
                  type="button"
                  onClick={() => isLive ? onNavigate('assist') : setIsCommandPaletteOpen(true)}
                  className="connect-focus flex h-9 w-full max-w-[500px] items-center gap-2 rounded-[9px] border border-[#26384A] bg-[#191923] px-3 text-left text-xs text-[#A09BB2] transition hover:border-[#3A5168] hover:text-[#AFC1D3]"
                  aria-label={isLive ? liveSearchLabels[currentLang] : t.header.openSearch}
                >
                  <Search className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{isLive ? liveSearchLabels[currentLang] : t.header.openSearch}</span>
                  <kbd className="rounded border border-[#2C3D4F] bg-[#101017] px-1.5 py-0.5 font-mono text-[9px] text-[#627589]">⌘K</kbd>
                </button>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {isLive && canPreviewExperience && onExperienceViewChange && (
                  <label className="connect-focus hidden min-h-9 items-center gap-2 rounded-[9px] border border-[#373346] bg-[#191923] px-2.5 xl:flex">
                    <Eye className="h-3.5 w-3.5 text-[#B49AFF]" />
                    <select
                      value={experienceView}
                      onChange={(event) => onExperienceViewChange(event.target.value as ExperienceView)}
                      className="max-w-[132px] bg-transparent text-[11px] font-semibold text-[#D8E3EC] outline-none"
                      aria-label={previewLabels[currentLang].label}
                    >
                      {EXPERIENCE_PREVIEW_OPTIONS.map((view) => (
                        <option key={view} value={view} className="bg-[#191923] text-slate-200">
                          {profileLabels[view][currentLang]}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="flex h-9 items-center rounded-[9px] border border-[#373346] bg-[#191923] px-1">
                  <Globe className="ml-1 h-3.5 w-3.5 text-[#71859A]" />
                  {(['pt-BR', 'en-US', 'es-ES'] as LanguageCode[]).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => onChangeLang(lang)}
                      className={`connect-focus rounded-md px-1.5 py-1 text-[9px] font-semibold transition ${currentLang === lang ? 'bg-[#302447] text-[#D9CCFF]' : 'text-[#9895AA] hover:text-[#AFBECD]'}`}
                      aria-pressed={currentLang === lang}
                    >
                      {lang.split('-')[0].toUpperCase()}
                    </button>
                  ))}
                </div>

                <button type="button" onClick={toggleTheme} aria-label={themeLabel} title={themeLabel} className="connect-focus grid h-10 w-10 place-items-center rounded-xl text-[#C9B4FF] hover:bg-white/5">
                  {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
                </button>
                <button
                  type="button"
                  disabled={!openNotifications}
                  onClick={openNotifications}
                  className="connect-focus grid h-10 w-10 place-items-center rounded-xl text-[#C9B4FF] hover:bg-white/5 disabled:opacity-40"
                  aria-label={openNotifications ? (currentLang === 'pt-BR' ? 'Avisos' : currentLang === 'es-ES' ? 'Avisos' : 'Notifications') : t.header.notificationsPlanned}
                  aria-haspopup={openNotifications ? 'dialog' : undefined}
                >
                  <Bell className="h-4 w-4" />
                </button>

                <div className="ml-1 flex items-center gap-2.5 border-l border-[#27384A] pl-3">
                  {context.user.avatarUrl ? (
                    <img
                      src={context.user.avatarUrl}
                      alt={context.user.name}
                      className="h-8 w-8 rounded-full border border-[#B49AFF]/25 object-cover"
                    />
                  ) : (
                    <div className="grid h-8 w-8 place-items-center rounded-full border border-[#B49AFF]/25 bg-[#302447] text-[10px] font-bold text-[#A7EEF9]">
                      {context.user.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="hidden max-w-[126px] flex-col xl:flex">
                    <span className="truncate text-[11px] font-semibold leading-tight text-[#F3F1FA]">{context.user.name}</span>
                    <span className="mt-0.5 truncate text-[9px] text-[#6F8298]">
                      {isLive ? profileLabels[experienceProfile][currentLang] : (context.user.systemRole || t.drawer.noSystemRole)}
                    </span>
                  </div>
                </div>
              </div>
            </header>

            {isLive && canPreviewExperience && experienceView !== 'real' && (
              <div className="flex min-h-9 items-center justify-between gap-3 border-b border-[#B49AFF]/10 bg-[#302447]/35 px-4 text-[10px] text-[#B7EFF7] lg:px-6">
                <span className="flex min-w-0 items-center gap-2">
                  <Eye className="h-3.5 w-3.5 shrink-0 text-[#B49AFF]" />
                  <strong className="truncate">{profileLabels[experienceView][currentLang]}</strong>
                  <span className="hidden text-[#7EA4B1] sm:inline">· {previewLabels[currentLang].safe}</span>
                </span>
                <button
                  type="button"
                  onClick={() => onExperienceViewChange?.('real')}
                  className="connect-focus shrink-0 rounded-md px-2 py-1 font-semibold text-[#BDEFF7] hover:bg-white/[0.04]"
                >
                  {previewLabels[currentLang].exit}
                </button>
              </div>
            )}

            <main data-inbox-main={isLive&&activeRoute==='inbox'} className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden min-h-0 flex flex-col p-3 sm:p-4 md:p-5 lg:p-6">
              {children}
            </main>
          </section>
        </div>
      </div>

      {isLive && (
        <nav className="connect-bottom-nav connect-native-dock relative z-30 grid w-full shrink-0 lg:hidden" aria-label={currentLang==='pt-BR'?'Navegação rápida':currentLang==='es-ES'?'Navegación rápida':'Quick navigation'}>
          {[
            { id: 'overview', label: mobileLabels[currentLang].home, icon: LayoutDashboard, action: () => onNavigate('overview') },
            { id: 'inbox', label: mobileLabels[currentLang].conversations, icon: MessageSquare, action: () => onNavigate('inbox') },
            { id: 'radar', label: radarLabels[currentLang], icon: Radar, action: () => onNavigate('radar') },
            { id: 'contacts', label: routeLabels.contacts[currentLang], icon: Users, action: () => onNavigate('contacts') },
            ...(!visibleLiveRouteIds.has('radar')||!visibleLiveRouteIds.has('contacts')?[{ id: 'assist', label: mobileLabels[currentLang].assist, icon: MessageSquareText, action: () => onNavigate('assist') }]:[]),
            { id: 'more', label: mobileLabels[currentLang].more, icon: MoreHorizontal, action: () => setIsMobileMenuOpen(true) },
          ].filter(item=>item.id==='more'||visibleLiveRouteIds.has(item.id)).map((item) => {
            const Icon = item.icon;
            const isActive = item.id === 'more'
              ? isMobileMenuOpen
              : item.id === 'inbox'
                ? activeRoute === 'inbox'
                : item.id === 'overview'
                  ? activeRoute === 'overview'
                  : activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.action}
                aria-current={isActive ? 'page' : undefined}
                className="connect-focus connect-dock-item flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition"
              >
                <span className="connect-dock-icon"><Icon className="h-5 w-5" /></span>
                <span className="max-w-full truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {canOpenNotifications && notificationSession && notificationScope === scope && <NotificationCenter session={notificationSession} language={currentLang} onClose={() => setNotificationScope(null)} />}

      {!isLive && (
        <CommandPalette
          isOpen={isCommandPaletteOpen}
          onClose={() => setIsCommandPaletteOpen(false)}
          onNavigate={onNavigate}
        />
      )}
    </div>
  );
};
