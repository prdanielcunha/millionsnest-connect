import { useEffect, useRef } from 'react';
import { Bell, X } from 'lucide-react';
import type { LiveConnectSession } from '../../core/client/liveConnectSession';
import type { LanguageCode } from '../../types';
import { InboxPushControls } from '../../features/notifications/InboxPushControls';

export function NotificationCenter({ session, language, onClose }: { session: LiveConnectSession; language: LanguageCode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = language === 'pt-BR' ? 'Central de avisos' : language === 'es-ES' ? 'Centro de avisos' : 'Notification center';
  const close = language === 'pt-BR' ? 'Fechar' : language === 'es-ES' ? 'Cerrar' : 'Close';
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const trigger = document.activeElement as HTMLElement | null;
    element.showModal();
    return () => { if (element.open) element.close(); if (trigger?.isConnected) trigger.focus(); };
  }, []);
  return <dialog ref={dialog} aria-labelledby="connect-notification-title" onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    className="fixed inset-x-0 bottom-0 top-auto m-0 mx-auto max-h-[85dvh] w-[calc(100%-16px)] max-w-lg overflow-y-auto rounded-2xl border border-[#373346] bg-[#191923] p-0 text-[#F4F3FA] shadow-2xl backdrop:bg-black/60 sm:inset-y-0 sm:my-auto">
    <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <header className="mb-4 flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#302447] text-[#B49AFF]"><Bell size={20} /></span>
        <h2 id="connect-notification-title" className="min-w-0 flex-1 text-lg font-semibold tracking-tight">{title}</h2>
        <button type="button" autoFocus aria-label={close} onClick={onClose} className="connect-focus grid size-11 place-items-center rounded-xl hover:bg-white/5"><X size={20} /></button>
      </header>
      <InboxPushControls session={session} language={language} expanded />
    </div>
  </dialog>;
}
