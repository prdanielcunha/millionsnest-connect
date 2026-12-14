import React, { useEffect, useRef, useState } from 'react';
import { X, Search, ChevronRight, ChevronDown, SlidersHorizontal, Globe2 } from 'lucide-react';
import { EffectiveEcosystemContext, LanguageCode } from '../../types';
import { getUxText } from '../../i18n/mobileUx';
import { BrandLogo } from '../common/BrandLogo';
import { EXPERIENCE_PREVIEW_OPTIONS, ExperienceView } from '../../core/client/liveSurfacePolicy';

interface MobileNavigationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  context: EffectiveEcosystemContext;
  navItems: Array<{
    id: string;
    label: string;
    icon: React.ElementType;
    section?: string;
    status?: 'ready' | 'controlled' | 'next';
    childRoutes?: string[];
  }>;
  activeRoute: string;
  onNavigate: (route: string) => void;
  currentLang: LanguageCode;
  onChangeLang: (lang: LanguageCode) => void;
  isLive?: boolean;
  theme?: 'dark' | 'light';
  experienceView?: ExperienceView;
  canPreviewExperience?: boolean;
  onExperienceViewChange?: (view: ExperienceView) => void;
}

export const MobileNavigationDrawer: React.FC<MobileNavigationDrawerProps> = ({
  isOpen,
  onClose,
  context,
  navItems,
  activeRoute,
  onNavigate,
  currentLang,
  onChangeLang,
  isLive = false,
  theme = 'dark',
  experienceView = 'real',
  canPreviewExperience = false,
  onExperienceViewChange,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const t = getUxText(currentLang);
  const [query,setQuery]=useState('');
  const tr=(pt:string,en:string,es:string)=>currentLang==='pt-BR'?pt:currentLang==='es-ES'?es:en;
  const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const itemLabel=(item:MobileNavigationDrawerProps['navItems'][number])=>isLive?item.label:(t.navigation[item.id as keyof typeof t.navigation]||item.label);
  const matches:MobileNavigationDrawerProps['navItems']=navItems.filter(item=>normalize(itemLabel(item)).includes(normalize(query.trim())));
  const quickIds=['overview','inbox','contacts','radar','assist','commercial'];
  const shortcuts=isLive&&!query.trim()?quickIds.map(id=>matches.find(item=>item.id===id)).filter((item):item is NonNullable<typeof item>=>Boolean(item)).slice(0,4):[];
  const remaining=matches.filter(item=>!shortcuts.some(quick=>quick.id===item.id));
  const sections:(string|undefined)[]=isLive?Array.from<string|undefined>(new Set(matches.map(item=>item.section))):[undefined];
  useEffect(()=>{if(!isOpen)setQuery('')},[isOpen]);
  const sectionNames: Record<string, Record<LanguageCode, string>> = {
    work: { 'pt-BR': 'Trabalho', 'en-US': 'Work', 'es-ES': 'Trabajo' },
    relationship: { 'pt-BR': 'Relacionamento', 'en-US': 'Relationships', 'es-ES': 'Relaciones' },
    operations: { 'pt-BR': 'Operação', 'en-US': 'Operations', 'es-ES': 'Operación' },
    knowledge: { 'pt-BR': 'Conhecimento e ferramentas', 'en-US': 'Knowledge & tools', 'es-ES': 'Conocimiento y herramientas' },
    governance: { 'pt-BR': 'Governança', 'en-US': 'Governance', 'es-ES': 'Gobernanza' },
    personal: { 'pt-BR': 'Meu espaço', 'en-US': 'My space', 'es-ES': 'Mi espacio' },
  };
  const previewNames: Record<ExperienceView, Record<LanguageCode, string>> = {
    real: { 'pt-BR': 'Minha visão real', 'en-US': 'My real view', 'es-ES': 'Mi vista real' },
    ceo: { 'pt-BR': 'CEO', 'en-US': 'CEO', 'es-ES': 'CEO' },
    musician: { 'pt-BR': 'Músico', 'en-US': 'Musician', 'es-ES': 'Músico' },
    worship_leader: { 'pt-BR': 'Líder de louvor', 'en-US': 'Worship leader', 'es-ES': 'Líder de alabanza' },
    pastor_leader: { 'pt-BR': 'Pastor ou líder', 'en-US': 'Pastor or leader', 'es-ES': 'Pastor o líder' },
    support: { 'pt-BR': 'Atendimento', 'en-US': 'Support', 'es-ES': 'Atención' },
    commercial: { 'pt-BR': 'Comercial', 'en-US': 'Commercial', 'es-ES': 'Comercial' },
    organization_admin: { 'pt-BR': 'Administrador', 'en-US': 'Administrator', 'es-ES': 'Administrador' },
  };

  // Focus trap and escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === 'Escape') {
        onClose();
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusableElements = Array.from<HTMLElement>(dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'
        )).filter(el=>el.getClientRects().length>0&&el.tabIndex>=0);
        if(!focusableElements.length){e.preventDefault();return;}
        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            lastElement.focus();
            e.preventDefault();
          }
        } else {
          if (document.activeElement === lastElement) {
            firstElement.focus();
            e.preventDefault();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Body scroll and initial focus
  useEffect(() => {
    if (isOpen) {
      previousFocusRef.current = document.activeElement as HTMLElement;
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      closeBtnRef.current?.focus();

      return () => {
        document.body.style.overflow = originalOverflow;
        if (previousFocusRef.current) {
          previousFocusRef.current.focus();
        }
      };
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label={t.drawer.title} className="connect-drawer-overlay fixed inset-0 z-50 flex lg:hidden" id="mobile-navigation-drawer">
      <div className="connect-drawer-backdrop absolute inset-0" onClick={onClose} aria-hidden="true"/>
      <div ref={dialogRef} className="connect-drawer relative flex min-h-0 flex-col">
        <div className="pt-[env(safe-area-inset-top)] flex min-h-0 flex-1 flex-col">
          <header className="connect-drawer-header"><div className="connect-drawer-brand-title"><BrandLogo layout="horizontal" surface={theme} size="drawerWordmark"/></div><button ref={closeBtnRef} type="button" onClick={onClose} aria-label={t.drawer.close} className="connect-focus connect-drawer-close"><X size={21}/></button></header>
          <div className="connect-drawer-scroll">
            <div className="connect-drawer-profile">
              {context.user.avatarUrl?<img src={context.user.avatarUrl} alt="" className="connect-drawer-avatar"/>:<span className="connect-drawer-avatar">{context.user.name.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase()}</span>}
              <div className="min-w-0 flex-1"><strong className="block truncate" title={context.user.name}>{context.user.name}</strong><span className="connect-drawer-org block truncate" title={context.activeOrganization.name}>{context.activeOrganization.name}</span></div>
              <span className="connect-drawer-role">{context.user.systemRole==='ceo'?'CEO':context.user.systemRole||t.drawer.noSystemRole}</span>
            </div>
            {context.mode==='DEMO_MODE'&&<div className="connect-drawer-demo">{t.drawer.demoMode}</div>}
            <label className="connect-drawer-search"><Search size={17}/><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder={tr('Encontrar no Connect','Find in Connect','Buscar en Connect')} aria-label={tr('Buscar no menu','Search menu','Buscar en menú')}/></label>
            <nav aria-label={t.drawer.title} className="connect-drawer-nav">
              {shortcuts.length>0&&<section className="connect-drawer-launcher"><h2>{tr('Acesso rápido','Quick access','Acceso rápido')}</h2><div className="connect-drawer-shortcuts">{shortcuts.map(item=>{const Icon=item.icon;const active=activeRoute===item.id||Boolean(item.childRoutes?.includes(activeRoute));return <button key={item.id} type="button" onClick={()=>{onNavigate(item.id);onClose()}} aria-current={active?'page':undefined} className="connect-focus connect-drawer-shortcut"><span className="connect-drawer-shortcut-icon"><Icon size={22}/></span><span>{itemLabel(item)}</span>{active&&<span className="connect-drawer-active-dot" aria-hidden="true"/>}</button>})}</div></section>}
              {shortcuts.length>0&&remaining.length>0&&<h2 className="connect-drawer-more-heading">{tr('Todas as áreas','All areas','Todas las áreas')}</h2>}
              {sections.map(section=>{
                const items=isLive?remaining.filter(item=>item.section===section):remaining;if(!items.length)return null;
                return <div key={section||'other'} className="connect-drawer-group">{isLive&&section&&<h2>{sectionNames[section]?.[currentLang]||section}</h2>}
                  {items.map(item=>{const Icon=item.icon;const active=activeRoute===item.id||Boolean(item.childRoutes?.includes(activeRoute));return <button key={item.id} type="button" onClick={()=>{onNavigate(item.id);onClose()}} aria-current={active?'page':undefined} className="connect-focus connect-drawer-item"><span className="connect-drawer-item-icon"><Icon size={19}/></span><span className="min-w-0 flex-1 truncate text-left">{itemLabel(item)}</span>{active&&<ChevronRight size={15} aria-hidden="true"/>}</button>})}
                </div>
              })}
              {!matches.length&&<p className="connect-drawer-empty">{tr('Nenhum item encontrado.','No matching items.','No se encontraron opciones.')}</p>}
            </nav>
            {isLive&&canPreviewExperience&&onExperienceViewChange&&<details className="connect-drawer-preferences"><summary className="connect-focus"><SlidersHorizontal size={17}/><span className="min-w-0 flex-1">{tr('Visualizar experiência','Preview experience','Vista de experiencia')}</span><ChevronDown size={15}/></summary><div><label><span className="sr-only">{tr('Visualizar experiência como','Preview experience as','Visualizar experiencia como')}</span><select value={experienceView} onChange={e=>onExperienceViewChange(e.target.value as ExperienceView)} className="connect-focus">{EXPERIENCE_PREVIEW_OPTIONS.map(view=><option key={view} value={view}>{previewNames[view][currentLang]}</option>)}</select></label><p>{tr('Somente visualização. Seu cargo e suas permissões reais não mudam.','Preview only. Your real role and permissions do not change.','Solo visualización. Tu rol y permisos reales no cambian.')}</p></div></details>}
          </div>
          <footer className="connect-drawer-footer pb-[max(1rem,env(safe-area-inset-bottom))]"><div className="connect-drawer-language"><Globe2 size={16}/><label className="sr-only" htmlFor="connect-drawer-language">{tr('Idioma','Language','Idioma')}</label><select id="connect-drawer-language" value={currentLang} onChange={e=>onChangeLang(e.target.value as LanguageCode)} className="connect-focus"><option value="pt-BR">Português</option><option value="en-US">English</option><option value="es-ES">Español</option></select></div><a href="https://www.millionsnest.com" aria-label="MillionsNest" className="connect-focus connect-drawer-brand"><img src={`/brand/millionsnest/v1/logo-on-${theme}.png`} alt="MillionsNest" width={1400} height={282}/></a>{!isLive&&<span className="sr-only">{t.drawer.demoVersion}</span>}</footer>
        </div>
      </div>
    </div>
  );
};
