import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { InboxVoicePlayer } from './InboxVoicePlayer';
import { useInboxDialogA11y } from './useInboxDialogA11y';
import { Download, Paperclip, FileText, X, Maximize2 } from 'lucide-react';
import type { LiveInboxClient, LiveInboxMessage } from '../../core/client/liveInboxClient';
import type { LanguageCode } from '../../types';

const copy = {
 'pt-BR':{open:'Abrir anexo',loading:'Carregando…',save:'Salvar arquivo',retry:'Arquivo indisponível. Tentar novamente',preview:'Visualizar na conversa',close:'Fechar visualização',unsupported:'Prévia indisponível para este formato. Salve o arquivo para abrir no seu dispositivo.',pdf:'Documento PDF',pdfFallback:'Se o PDF não aparecer, use Salvar arquivo.'},
 'en-US':{open:'Open attachment',loading:'Loading…',save:'Save file',retry:'File unavailable. Try again',preview:'View in conversation',close:'Close preview',unsupported:'Preview unavailable for this format. Save the file to open it on your device.',pdf:'PDF document',pdfFallback:'If the PDF does not appear, use Save file.'},
 'es-ES':{open:'Abrir adjunto',loading:'Cargando…',save:'Guardar archivo',retry:'Archivo no disponible. Reintentar',preview:'Ver en la conversación',close:'Cerrar vista previa',unsupported:'Vista previa no disponible. Guarda el archivo para abrirlo en tu dispositivo.',pdf:'Documento PDF',pdfFallback:'Si no aparece el PDF, utiliza Guardar archivo.'},
} as const;
type Scope={client:LiveInboxClient;conversationId:string;messageId:string};
type Asset={scope:Scope;url:string;mime:string;filename?:string;blob:Blob};
const same=(a:Scope|undefined,b:Scope)=>a?.client===b.client&&a.conversationId===b.conversationId&&a.messageId===b.messageId;
export function InboxMessageAttachment({client,conversationId,message,lang}:{
 client:LiveInboxClient;conversationId:string;message:LiveInboxMessage;lang:LanguageCode;
}){
 const trigger=useRef<HTMLButtonElement>(null);
 const [attempt,setAttempt]=useState(0);
 const [loaded,setLoaded]=useState<Asset>();
 const [failed,setFailed]=useState<Scope>();
 const [preview,setPreview]=useState<Scope>();
 const [playbackFailed,setPlaybackFailed]=useState<Scope>();
 const scope={client,conversationId,messageId:message.messageId};
 // Never render the previous tenant/thread's asset, even before effect cleanup.
 const asset=same(loaded?.scope,scope)?loaded:undefined;
 const error=same(failed,scope),mediaError=same(playbackFailed,scope);
 const expanded=!!asset&&same(preview,scope);
 const {containerRef}=useInboxDialogA11y(expanded,()=>setPreview(undefined));
 const t=copy[lang];
 const image=message.messageType==='image'||message.messageType==='sticker';
 const inlineMedia=image||message.messageType==='audio'||message.messageType==='video';
 useEffect(()=>{
  setPreview(undefined);setPlaybackFailed(undefined);setLoaded(undefined);setFailed(undefined);
  if(!attempt)return;
  const controller=new AbortController();
  let objectUrl:string|undefined;
  const requestScope={client,conversationId,messageId:message.messageId};
  void client.downloadAttachment(conversationId, message.messageId, controller.signal).then(({blob,filename})=>{
   if(controller.signal.aborted)return;
   if(!blob.size)throw Error('EMPTY_ATTACHMENT');
   objectUrl=URL.createObjectURL(blob);
   setLoaded({scope:requestScope,url:objectUrl,mime:blob.type.toLowerCase(),filename,blob});
  }).catch(()=>{if(!controller.signal.aborted)setFailed(requestScope);});
  return()=>{controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[attempt,client,conversationId,message.messageId]);
 useEffect(()=>{
  if(!inlineMedia||attempt||!trigger.current||typeof IntersectionObserver==='undefined')return;
  const observer=new IntersectionObserver(entries=>{
   if(!entries.some(entry=>entry.isIntersecting))return;
   observer.disconnect();setAttempt(value=>value||1);
  });
  observer.observe(trigger.current);
  return()=>observer.disconnect();
 },[inlineMedia,attempt,client,conversationId,message.messageId]);
 if(!asset)return <button ref={trigger} type="button" disabled={!error&&Boolean(attempt)} onClick={()=>setAttempt(value=>value+1)}
  className="connect-focus mb-2 flex min-h-11 items-center gap-2 rounded-lg px-2 text-left text-xs text-[#D8CCFA]">
  <Paperclip size={14}/>{error?t.retry:attempt?t.loading:message.attachment?.filename??t.open}
 </button>;
 const filename=asset.filename??message.attachment?.filename??'WhatsApp';
 const imagePreview=image&&/^image\/(jpeg|png|webp|gif)$/.test(asset.mime);
 const audioPreview=message.messageType==='audio'&&asset.mime.startsWith('audio/');
 const videoPreview=message.messageType==='video'&&asset.mime.startsWith('video/');
 const pdfPreview=message.messageType==='document'&&asset.mime==='application/pdf';
 const canPreview=imagePreview||pdfPreview;
 const saveLink=<a href={asset.url} download={filename} className="connect-focus inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-xs text-[#D8CCFA]"><Download size={16}/>{t.save}</a>;
 return <div className="connect-media-card mb-2 min-w-0 space-y-2">
  {imagePreview&&!mediaError&&<button type="button" aria-label={t.preview+': '+filename} onClick={()=>setPreview(scope)} className="connect-focus block max-w-full rounded-lg"><img src={asset.url} alt={message.body||filename} onError={()=>setPlaybackFailed(scope)} className="max-h-80 w-auto max-w-full rounded-lg object-contain"/></button>}
  {audioPreview&&!mediaError&&<InboxVoicePlayer url={asset.url} blob={asset.blob} lang={lang}/>}
  {videoPreview&&!mediaError&&<video controls playsInline preload="metadata" src={asset.url} onError={()=>setPlaybackFailed(scope)} className="max-h-80 w-full rounded-lg"/>}
  {(!inlineMedia||mediaError||(!imagePreview&&!audioPreview&&!videoPreview))&&<div className="flex min-w-0 items-center gap-2"><span className="connect-file-icon"><FileText size={21}/></span><span className="min-w-0 flex-1"><strong className="block break-words text-sm">{filename}</strong><small className="text-xs opacity-80">{pdfPreview?'PDF':asset.mime.split('/').at(-1)?.toUpperCase()||'FILE'} · {(asset.blob.size/1024/1024).toFixed(2)} MB</small></span></div>}
  {(mediaError||(inlineMedia&&!imagePreview&&!audioPreview&&!videoPreview))&&<p role="status" className="text-xs opacity-80">{t.unsupported}</p>}
  <div className="flex flex-wrap gap-1">
   {canPreview&&!mediaError&&<button type="button" onClick={()=>setPreview(scope)} className="connect-focus inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-xs text-[#D8CCFA]"><Maximize2 size={16}/>{t.preview}</button>}
   {saveLink}
  </div>
  {expanded&&canPreview&&createPortal(<div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-2 sm:p-6" onClick={()=>setPreview(undefined)}>
   <div ref={containerRef} role="dialog" aria-modal="true" aria-label={t.preview+': '+filename} tabIndex={-1} onClick={e=>e.stopPropagation()} className="flex max-h-[95dvh] w-full max-w-4xl min-w-0 flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#101B29] text-white shadow-2xl">
    <header className="flex items-center gap-2 border-b border-white/10 p-3"><strong className="min-w-0 flex-1 truncate text-sm">{filename}</strong>{saveLink}<button type="button" aria-label={t.close} onClick={()=>setPreview(undefined)} className="connect-focus flex min-h-11 min-w-11 items-center justify-center rounded-lg"><X size={22}/></button></header>
    <div className="min-h-0 overflow-auto p-2 sm:p-4">
     {imagePreview?<img src={asset.url} alt={message.body||filename} className="mx-auto max-h-[75dvh] max-w-full object-contain"/>:<>
      <iframe title={t.pdf} src={asset.url} sandbox="" referrerPolicy="no-referrer" className="h-[65dvh] w-full rounded-lg bg-white"/>
      <p className="mt-2 text-xs text-slate-300">{t.pdfFallback}</p>
     </>}
    </div>
   </div>
  </div>,document.body)}
 </div>;
}
