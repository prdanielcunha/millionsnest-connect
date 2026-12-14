import {useEffect,useRef,useState} from 'react';
import {Play,Pause} from 'lucide-react';
import type {LanguageCode} from '../../types';

/** Actual peak amplitudes, not a decorative waveform. */
export function voicePeaks(samples:Float32Array,count=36):number[]{
 if(!samples.length||count<1)return [];
 const peaks=Array.from({length:count},(_,i)=>{
  const start=Math.floor(i*samples.length/count),end=Math.max(start+1,Math.floor((i+1)*samples.length/count));
  let peak=0;for(let j=start;j<Math.min(end,samples.length);j+=Math.max(1,Math.floor((end-start)/256)))peak=Math.max(peak,Math.abs(samples[j])||0);
  return peak;
 });
 const max=Math.max(...peaks,.001);return peaks.map(p=>Math.min(1,p/max));
}
const durationLabel=(n:number)=>Number.isFinite(n)&&n>=0?Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0'):'—';
export function InboxVoicePlayer({url,blob,lang}:{url:string;blob:Blob;lang:LanguageCode}){
 const audio=useRef<HTMLAudioElement>(null);
 const [peaks,setPeaks]=useState<number[]>([]),[duration,setDuration]=useState(0),[position,setPosition]=useState(0),[playing,setPlaying]=useState(false),[fallback,setFallback]=useState(false);
 const pt=lang==='pt-BR',es=lang==='es-ES';
 useEffect(()=>{let active=true;let context:AudioContext|undefined;
 setPeaks([]);setFallback(false);setPosition(0);setDuration(0);setPlaying(false);
 if(blob.size>8*1024*1024||typeof AudioContext==='undefined')return;
 void (async()=>{try{context=new AudioContext();const decoded=await context.decodeAudioData(await blob.arrayBuffer());if(active&&decoded.length&&decoded.duration<=600)setPeaks(voicePeaks(decoded.getChannelData(0)));}catch{/* Native playback remains available. */}finally{if(context&&context.state!=='closed')await context.close().catch(()=>{});}})();
 return()=>{active=false;if(context&&context.state!=='closed')void context.close().catch(()=>{});};
 },[blob,url]);
 const toggle=()=>{const element=audio.current;if(!element)return;if(element.paused)void element.play().catch(()=>setFallback(true));else element.pause();};
 const label=playing?(pt?'Pausar áudio':es?'Pausar audio':'Pause audio'):(pt?'Reproduzir áudio':es?'Reproducir audio':'Play audio');
 return <div className="connect-voice-player">
 <audio ref={audio} controls={!peaks.length||fallback} preload="metadata" src={url} className={!peaks.length||fallback?'w-full min-w-0 max-w-[260px]':'hidden'} onLoadedMetadata={e=>setDuration(Number.isFinite(e.currentTarget.duration)?e.currentTarget.duration:0)} onDurationChange={e=>setDuration(Number.isFinite(e.currentTarget.duration)?e.currentTarget.duration:0)} onTimeUpdate={e=>setPosition(e.currentTarget.currentTime)} onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onEnded={()=>setPlaying(false)} onError={()=>setFallback(true)}/>
 {!!peaks.length&&!fallback&&<div className="flex items-center gap-2">
 <button type="button" aria-label={label} className="connect-focus connect-voice-play" onClick={toggle}>{playing?<Pause size={17}/>:<Play size={17}/>}</button>
 <div className="min-w-0 flex-1"><div className="connect-waveform" aria-hidden="true">{peaks.map((p,i)=><span key={i} data-played={duration>0&&i/peaks.length<=position/duration} style={{height:Math.max(3,p*27)+'px'}}/>)}</div>
 <input type="range" aria-label={pt?'Posição do áudio':es?'Posición del audio':'Audio position'} min={0} max={duration||1} step={.1} value={Math.min(position,duration||1)} disabled={!duration} onChange={e=>{if(audio.current){audio.current.currentTime=Number(e.target.value);setPosition(audio.current.currentTime)}}} className="connect-voice-seek"/>
 </div><span className="text-[11px] tabular-nums">{durationLabel(playing?position:duration)}</span></div>}
 </div>;
}
