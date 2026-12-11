import { useEffect, useRef, useState } from 'react';
import { Mic, Square, X } from 'lucide-react';
import type { LanguageCode } from '../../types';
import { mediaMime, whatsappUploadFormat } from '../../core/channels/whatsappMedia';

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
    const supported=typeof MediaRecorder!=='undefined'&&['audio/mp4','audio/ogg;codecs=opus'].find(mime=>MediaRecorder.isTypeSupported(mime));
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
        const mime=mediaMime(active.mimeType||supported),format=whatsappUploadFormat(mime);
        const blob=new Blob(chunks,{type:mime});
        if(!format||!blob.size||blob.size>format[1]*1024*1024){setError(t.invalid);return;}
        callbacks.current.onFile(new File([blob],'audio-'+Date.now()+'.'+format[2],{type:mime}));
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
  const buttonClass='connect-focus grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-[#315064] text-[#B8EEF7] disabled:opacity-35';
  return <div className="flex min-w-0 flex-wrap items-center gap-1">
    {state==='idle'?<button type="button" className={buttonClass} disabled={disabled} title={t.start} aria-label={t.start} onClick={()=>void begin()}><Mic size={17}/></button>:<>
      <span role="status" className="text-xs text-[#FF9AA7]">{t.recording} {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</span>
      <button type="button" className={buttonClass} disabled={state!=='recording'} title={t.stop} aria-label={t.stop} onClick={()=>{if(recorder.current?.state==='recording')recorder.current.stop();}}><Square size={15}/></button>
      <button type="button" className={buttonClass} title={t.cancel} aria-label={t.cancel} onClick={cancel}><X size={16}/></button>
    </>}
    {error&&<span role="alert" className="basis-full text-xs text-[#FFD0D5]">{error}</span>}
  </div>;
}

export function InboxAttachmentPreview({file,mime}:{file:File;mime:string}){
  const [url,setUrl]=useState('');
  useEffect(()=>{const value=URL.createObjectURL(file);setUrl(value);return()=>URL.revokeObjectURL(value);},[file]);
  if(!url)return null;
  if(mime.startsWith('audio/'))return <audio className="mb-2 w-full" controls preload="metadata" src={url}/>;
  if(mime.startsWith('video/'))return <video className="mb-2 max-h-48 max-w-full rounded-lg" controls playsInline preload="metadata" src={url}/>;
  if(/^image\/(jpeg|png)$/.test(mime))return <img className="mb-2 max-h-40 max-w-full rounded-lg object-contain" alt={file.name} src={url}/>;
  return null;
}
