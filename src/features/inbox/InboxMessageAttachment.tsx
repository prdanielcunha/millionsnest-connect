import { useEffect, useRef, useState } from 'react';
import { InboxVoicePlayer } from './InboxVoicePlayer';
import { Download, Paperclip, FileText } from 'lucide-react';
import type { LiveInboxClient, LiveInboxMessage } from '../../core/client/liveInboxClient';
import type { LanguageCode } from '../../types';

const copy = {
  'pt-BR': ['Abrir anexo', 'Carregando…', 'Salvar arquivo', 'Arquivo indisponível. Tentar novamente'],
  'en-US': ['Open attachment', 'Loading…', 'Save file', 'File unavailable. Try again'],
  'es-ES': ['Abrir adjunto', 'Cargando…', 'Guardar archivo', 'Archivo no disponible. Reintentar'],
} as const;

export function InboxMessageAttachment({ client, conversationId, message, lang }: {
  client: LiveInboxClient;
  conversationId: string;
  message: LiveInboxMessage;
  lang: LanguageCode;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [asset, setAsset] = useState<{ url: string; mime: string; filename?: string; blob: Blob }>();
  const [error, setError] = useState(false);
  const [open, loading, save, retry] = copy[lang];
  const image = message.messageType === 'image' || message.messageType === 'sticker';
  const inlineMedia = image || message.messageType === 'audio' || message.messageType === 'video';

  useEffect(() => {
    if (!attempt) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    setError(false);
    setAsset(undefined);
    void client.downloadAttachment(conversationId, message.messageId, controller.signal).then(({ blob, filename }) => {
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setAsset({ url: objectUrl, mime: blob.type, filename, blob });
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attempt, client, conversationId, message.messageId]);

  useEffect(() => {
    if (!inlineMedia || attempt || !trigger.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      setAttempt(value => value || 1);
    });
    observer.observe(trigger.current);
    return () => observer.disconnect();
  }, [inlineMedia, attempt]);

  if (!asset) {
    return <button ref={trigger} type="button" disabled={!error && Boolean(attempt)} onClick={() => setAttempt(value => value + 1)}
      className="connect-focus mb-2 flex min-h-9 items-center gap-2 rounded px-2 text-left text-xs text-[#D8CCFA]">
      <Paperclip size={14} />{error ? retry : attempt ? loading : message.attachment?.filename ?? open}
    </button>;
  }

  const filename = asset.filename ?? message.attachment?.filename ?? 'WhatsApp';
  return <div className="connect-media-card mb-2 space-y-2">
    {image && /^image\/(jpeg|png|webp|gif)$/.test(asset.mime) && (
      <a href={asset.url} target="_blank" rel="noreferrer"><img src={asset.url} alt={message.body || filename}
        className="max-h-80 w-auto max-w-full rounded-lg object-contain" /></a>
    )}
    {message.messageType === 'audio' && asset.mime.startsWith('audio/') && (
      <InboxVoicePlayer url={asset.url} blob={asset.blob} lang={lang}/>
    )}
    {message.messageType === 'video' && asset.mime.startsWith('video/') && (
      <video controls playsInline preload="metadata" src={asset.url} className="max-h-80 w-full rounded-lg" />
    )}
    {!inlineMedia&&<div className="flex min-w-0 items-center gap-2"><span className="connect-file-icon"><FileText size={21}/></span><span className="min-w-0 flex-1"><strong className="block break-words text-sm">{filename}</strong><small className="text-xs opacity-80">{asset.mime==='application/pdf'?'PDF':asset.mime.split('/').at(-1)?.toUpperCase()} · {(asset.blob.size/1024/1024).toFixed(2)} MB</small></span></div>}
    <a href={asset.url} download={filename} className="connect-focus inline-flex min-h-9 items-center gap-2 rounded px-2 text-xs text-[#D8CCFA]">
      <Download size={14} />{save}
    </a>
  </div>;
}
