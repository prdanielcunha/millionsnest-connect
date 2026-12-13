import {useEffect,useRef,useState} from 'react';
import type {LiveInboxClient,LiveInboxOperator} from '../../core/client/liveInboxClient';
import type {InboxRoutingRecommendation} from '../../core/inbox/inboxRoutingRecommendation';
import type {LanguageCode} from '../../types';
const copy={
 'pt-BR':{title:'Recomendar atendentes',loading:'Consultando equipe…',hint:'Amostra de conversas recentes; não indica disponibilidade em tempo real. Confirme a transferência abaixo.',sample:'Conversas consultadas',checked:'Atendentes verificados',open:'abertos na amostra',empty:'Nenhum candidato elegível nesta consulta.',error:'Não foi possível obter recomendações. Atualize e tente novamente.'},
 'en-US':{title:'Recommend operators',loading:'Checking team…',hint:'Recent conversation sample; not live availability. Confirm the transfer below.',sample:'Conversations checked',checked:'Operators checked',open:'open in sample',empty:'No eligible candidate in this check.',error:'Recommendations unavailable. Refresh and try again.'},
 'es-ES':{title:'Recomendar agentes',loading:'Consultando equipo…',hint:'Muestra de conversaciones recientes; no indica disponibilidad en tiempo real. Confirma la transferencia abajo.',sample:'Conversaciones consultadas',checked:'Agentes verificados',open:'abiertos en la muestra',empty:'Ningún candidato elegible en esta consulta.',error:'No se pudieron obtener recomendaciones. Actualiza e inténtalo de nuevo.'}
} as const;
export function InboxRoutingRecommendationPanel({client,conversationId,lang,operators,disabled,onChoose}:{key?:string;client:LiveInboxClient;conversationId:string;lang:LanguageCode;operators:readonly LiveInboxOperator[];disabled:boolean;onChoose:(uid:string)=>void}){
 const t=copy[lang],sequence=useRef(0);
 const [busy,setBusy]=useState(false),[result,setResult]=useState<InboxRoutingRecommendation|null>(null),[error,setError]=useState(false);
 useEffect(()=>{sequence.current++;setBusy(false);setResult(null);setError(false);return()=>{sequence.current++;};},[client,conversationId]);
 async function load(){const id=++sequence.current;setBusy(true);setError(false);setResult(null);try{const next=await client.recommendOperators(conversationId);if(id===sequence.current)setResult(next);}catch{if(id===sequence.current)setError(true);}finally{if(id===sequence.current)setBusy(false);}}
 const candidates=result?.candidates.filter(c=>operators.some(o=>o.uid===c.uid))??[];
 return <div className="space-y-2 rounded-lg border border-[#344A5E] p-2">
 <button type="button" onClick={()=>void load()} disabled={disabled||busy} className="connect-focus min-h-10 w-full rounded-md bg-[#153440] px-2 text-xs font-semibold text-[#C9EDF4] disabled:opacity-40">{busy?t.loading:t.title}</button>
 {error&&<p role="alert" className="text-xs text-[#E7B891]">{t.error}</p>}
 {result&&<div aria-live="polite" className="space-y-1.5"><p className="text-[10px] leading-4 text-[#A7B5C3]">{t.sample}: {result.scanned} · {t.checked}: {result.checked}</p><p className="text-[10px] leading-4 text-[#A7B5C3]">{t.hint}</p>{candidates.length===0&&<p className="text-xs text-[#A7B5C3]">{t.empty}</p>}{candidates.map(o=><button type="button" key={o.uid} disabled={disabled} onClick={()=>onChoose(o.uid)} className="connect-focus flex min-h-10 w-full items-center justify-between gap-2 rounded-md border border-[#344A5E] px-2 text-left text-xs text-[#EAF1F6] disabled:opacity-40"><span>{o.displayName}</span><span className="text-[10px] text-[#91A9BE]">{o.openInSample} {t.open}</span></button>)}</div>}
 </div>;
}
