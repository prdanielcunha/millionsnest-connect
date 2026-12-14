import { useEffect, useRef, useState } from 'react';
import { Mic, Square, X, Eye, FileText, Loader2, Maximize2 } from 'lucide-react';
import type { LanguageCode } from '../../types';
import { mediaMime, whatsappAttachmentSource } from '../../core/channels/whatsappMedia';
import type {LiveInboxClient} from '../../core/client/liveInboxClient';

const copy = {
  'pt-BR': {start:'Gravar áudio',stop:'Concluir gravação',cancel:'Cancelar gravação',recording:'Gravando',permission:'Não foi possível acessar o microfone. Confira a permissão do navegador.',unsupported:'Este navegador não grava em um formato compatível com o WhatsApp. Você ainda pode anexar um áudio.',invalid:'Não foi possível preparar o áudio. Grave novamente ou anexe um arquivo.'},
  'en-US': {start:'Record audio',stop:'Finish recording',cancel:'Cancel recording',recording:'Recording',permission:'Could not access the microphone. Check browser permissions.',unsupported:'This browser cannot record a WhatsApp-compatible format. You can still attach audio.',invalid:'Could not prepare audio. Record again or attach a file.'},
  'es-ES': {start:'Grabar audio',stop:'Finalizar grabación',cancel:'Cancelar grabación',recording:'Grabando',permission:'No se pudo acceder al micrófono. Comprueba los permisos.',unsupported:'Este navegador no graba en un formato compatible con WhatsApp. Puedes adjuntar un audio.',invalid:'No se pudo preparar el audio. Graba de nuevo o adjunta un archivo.'},
} as const;

export function InboxAudioRecorder({lang,disabled,onFile,onRecording}:{key?:string;lang:LanguageCode;disabled:boolean;onFile:(file:File)=>void;onRecording:(active:boolean)=>void}) {
  const t=copy[lang];
  const [state,setState]=useState<'idle'|'requesting'|'recording'>('idle');
  const [seconds,setSeconds]=useState(0);
  const [error,setError]=useState('');
  const recorder=useRef<MediaRecorder|null>(null);
  const stream=useRef<MediaStream|null>(null);
  const generation=useRef(0);
  const canceled=useRef(false);
  const callbacks=useRef({onFile,onRecording});
  callbacks.current={onFile,onRecording};
  useEffect(()=>()=>{generation.current++;canceled.current=true;
    if(recorder.current?.state==='recording')recorder.current.stop();
    stream.current?.getTracks().forEach(track=>track.stop());
    callbacks.current.onRecording(false);
  },[]);
  useEffect(()=>{
    if(state!=='recording')return;
    const started=Date.now();
    const timer=window.setInterval(()=>{
      const elapsed=Math.floor((Date.now()-started)/1000);
      setSeconds(elapsed);
      if(elapsed>=300 && recorder.current?.state==='recording')recorder.current.stop();
    },250);
    return()=>window.clearInterval(timer);
  },[state]);
  const begin=async()=>{
    if(disabled||state!=='idle')return;
    setError('');
    const supported=typeof MediaRecorder!=='undefined'&&['audio/mp4','audio/ogg;codecs=opus','audio/webm;codecs=opus','audio/webm'].find(mime=>MediaRecorder.isTypeSupported(mime));
    if(!supported||!navigator.mediaDevices?.getUserMedia){setError(t.unsupported);return;}
    const version=++generation.current;
    canceled.current=false;
    setState('requesting');setSeconds(0);callbacks.current.onRecording(true);
    try{
      const input=await navigator.mediaDevices.getUserMedia({audio:true});
      if(version!==generation.current){input.getTracks().forEach(track=>track.stop());return;}
      stream.current=input;
      const active=new MediaRecorder(input,{mimeType:supported});
      recorder.current=active;
      const chunks:Blob[]=[];
      active.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
      active.onstop=()=>{
        input.getTracks().forEach(track=>track.stop());
        if(version!==generation.current)return;
        stream.current=null;recorder.current=null;setState('idle');callbacks.current.onRecording(false);
        if(canceled.current)return;
        const mime=mediaMime(active.mimeType||supported),format=whatsappAttachmentSource(mime,'');
        const blob=new Blob(chunks,{type:mime});
        if(!format||!blob.size||blob.size>format.maxBytes){setError(t.invalid);return;}
        callbacks.current.onFile(new File([blob],'audio-'+Date.now()+'.'+format.extension,{type:mime}));
      };
      active.onerror=()=>{canceled.current=true;setError(t.invalid);if(active.state!=='inactive')active.stop();else{input.getTracks().forEach(track=>track.stop());setState('idle');callbacks.current.onRecording(false);}};
      active.start(500);setState('recording');
    }catch{
      if(version!==generation.current)return;
      stream.current?.getTracks().forEach(track=>track.stop());stream.current=null;recorder.current=null;
      setState('idle');callbacks.current.onRecording(false);setError(t.permission);
    }
  };
  const cancel=()=>{
    canceled.current=true;
    if(recorder.current?.state==='recording')recorder.current.stop();
    else{generation.current++;setState('idle');callbacks.current.onRecording(false);}
  };
  const buttonClass='connect-focus grid h-10 w-10 shrink-0 place-items-center rounded-lg text-[#D8CCFA] hover:bg-white/[0.06] disabled:opacity-35';
  return <div className="flex min-w-0 flex-wrap items-center gap-1">
    {state==='idle'?<button type="button" className={buttonClass} disabled={disabled} title={t.start} aria-label={t.start} onClick={()=>void begin()}><Mic size={17}/></button>:<>
      <span role="status" className="text-xs text-[#FF9AA7]">{t.recording} {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</span>
      <button type="button" className={buttonClass} disabled={state!=='recording'} title={t.stop} aria-label={t.stop} onClick={()=>{if(recorder.current?.state==='recording')recorder.current.stop();}}><Square size={15}/></button>
      <button type="button" className={buttonClass} title={t.cancel} aria-label={t.cancel} onClick={cancel}><X size={16}/></button>
    </>}
    {error&&<span role="alert" className="basis-full text-xs text-[#FFD0D5]">{error}</span>}
  </div>;
}

const previewCopy={
 'pt-BR':{title:'Prévia do anexo',original:'Arquivo original',prepared:'Prévia preparada para o WhatsApp',prepare:'Pré-visualizar versão compatível',loading:'Preparando prévia…',failed:'Não foi possível exibir esta prévia. O arquivo continua anexado.',open:'Abrir original',zoom:'Ampliar',close:'Fechar',document:'Documento — conteúdo original preservado',unavailable:'Este formato precisa ser aberto em um leitor compatível.'},
 'en-US':{title:'Attachment preview',original:'Original file',prepared:'WhatsApp-compatible preview',prepare:'Preview compatible version',loading:'Preparing preview…',failed:'Preview unavailable. The attachment has been kept.',open:'Open original',zoom:'Enlarge',close:'Close',document:'Document — original preserved',unavailable:'Open this format in a compatible viewer.'},
 'es-ES':{title:'Vista previa del adjunto',original:'Archivo original',prepared:'Vista previa compatible con WhatsApp',prepare:'Ver versión compatible',loading:'Preparando vista previa…',failed:'Vista previa no disponible. El archivo sigue adjunto.',open:'Abrir original',zoom:'Ampliar',close:'Cerrar',document:'Documento — original conservado',unavailable:'Abre este formato en un lector compatible.'},
} as const;
export function InboxAttachmentPreview({file,mime,client,conversationId,lang,disabled=false}:{key?:string;file:File;mime:string;client:LiveInboxClient;conversationId:string;lang:LanguageCode;disabled?:boolean}){
  const t=previewCopy[lang];
  const [url,setUrl]=useState(''),[prepared,setPrepared]=useState<{url:string;mime:string;size:number}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false),[nativeFailed,setNativeFailed]=useState(false),[zoom,setZoom]=useState(false),[text,setText]=useState('');
  const request=useRef<AbortController|null>(null),preparedUrl=useRef('');
  useEffect(()=>{
    const value=URL.createObjectURL(file);setUrl(value);setPrepared(null);setBusy(false);setError(false);setNativeFailed(false);setZoom(false);setText('');
    let active=true;
    if(mime==='text/plain')void file.slice(0,64*1024).text().then(s=>{if(active)setText(s);}).catch(()=>{});
    return()=>{active=false;request.current?.abort();request.current=null;URL.revokeObjectURL(value);if(preparedUrl.current)URL.revokeObjectURL(preparedUrl.current);preparedUrl.current='';};
  },[file,mime,client,conversationId]);
  const media=/^(image|audio|video)\//.test(mime);
  const prepare=async()=>{
    if(busy||disabled||!media)return;
    request.current?.abort();const controller=new AbortController();request.current=controller;setBusy(true);setError(false);
    try{
      const blob=await client.previewAttachment(conversationId,file,mime,controller.signal);
      if(controller.signal.aborted)return;
      if(preparedUrl.current)URL.revokeObjectURL(preparedUrl.current);
      preparedUrl.current=URL.createObjectURL(blob);setPrepared({url:preparedUrl.current,mime:blob.type,size:blob.size});setNativeFailed(false);
    }catch{if(!controller.signal.aborted)setError(true);}finally{if(!controller.signal.aborted)setBusy(false);}
  };
  const source=prepared?.url??url,type=prepared?.mime??mime;
  const raster=/^image\/(jpeg|png|webp|bmp|heic|heif|tiff)$/.test(type);
  const onError=()=>setNativeFailed(true);
  if(!url)return null;
  return <section aria-label={t.title} className="mb-2 space-y-2 rounded-xl border border-current/15 p-2">
    <div className="flex items-center justify-between gap-2 text-xs"><span className="flex items-center gap-1.5 font-semibold"><Eye size={15}/>{t.title}</span><span className="opacity-75">{((prepared?.size??file.size)/1024/1024).toFixed(2)} MB</span></div>
    <div className="text-xs opacity-70">{media?(prepared?t.prepared:t.original):t.document}</div>
    {!nativeFailed&&raster&&<button type="button" aria-label={t.zoom} className="relative mx-auto block max-w-full" onClick={()=>setZoom(true)}><img key={source} src={source} alt={file.name} onError={onError} className="max-h-44 max-w-full rounded-lg object-contain"/><Maximize2 size={15} className="absolute right-2 bottom-2 rounded bg-black/60 text-white"/></button>}
    {!nativeFailed&&type.startsWith('audio/')&&<audio key={source} className="w-full" controls preload="metadata" src={source} onError={onError}/>}
    {!nativeFailed&&type.startsWith('video/')&&<video key={source} className="mx-auto max-h-48 max-w-full rounded-lg" controls playsInline preload="metadata" src={source} onError={onError}/>}
    {mime==='application/pdf'&&<iframe title={t.title} src={url} sandbox="" className="h-44 w-full rounded-lg border border-current/15 bg-white"/>}
    {mime==='text/plain'&&<pre className="max-h-36 overflow-auto whitespace-pre-wrap break-words rounded-lg p-2 text-xs">{text}</pre>}
    {!media&&mime!=='application/pdf'&&mime!=='text/plain'&&<p className="flex items-center gap-2 text-xs"><FileText size={20}/>{t.unavailable}</p>}
    {(nativeFailed||error)&&<p role="status" className="text-xs opacity-80">{t.failed}</p>}
    <div className="flex flex-wrap items-center gap-2">
      {media&&!prepared&&<button type="button" disabled={busy||disabled} onClick={()=>void prepare()} className="connect-focus inline-flex min-h-10 items-center gap-2 rounded-lg border border-current/20 px-2 text-xs font-semibold disabled:opacity-50">{busy?<Loader2 size={14} className="animate-spin"/>:<Eye size={14}/>} {busy?t.loading:t.prepare}</button>}
      <a href={url} download={file.name} className="connect-focus inline-flex min-h-10 items-center px-2 text-xs underline">{t.open}</a>
    </div>
    {zoom&&raster&&!nativeFailed&&<div role="dialog" aria-modal="true" aria-label={t.title} className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/90 p-4" onClick={()=>setZoom(false)}><button type="button" aria-label={t.close} className="absolute right-4 top-16 rounded-lg bg-white/15 p-3 text-white" onClick={()=>setZoom(false)}><X size={22}/></button><img src={source} alt={file.name} className="max-h-[78dvh] max-w-full object-contain"/></div>}
  </section>;
}
