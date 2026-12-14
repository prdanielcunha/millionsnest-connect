import {useEffect,useRef,useState} from 'react';
import {BookOpen,Search} from 'lucide-react';
import {LumeviaCommercialTools} from './LumeviaCommercialTools';
import {lumeviaGuide,lumeviaGuideMatches,readLumeviaGuideCatalog} from '../../core/knowledge/lumeviaOperatorGuide';
import type {LumeviaCatalog} from '../../core/routing/lumeviaPricing';

export function LumeviaOperatorHelp({contextText,disabled,onInsert,onAttach,proposalRequest} :{key?:string;contextText:string;disabled:boolean;onInsert:(answer:string)=>boolean;onAttach:(file:File)=>boolean;proposalRequest?:number}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[category,setCategory]=useState(''),[catalog,setCatalog]=useState<LumeviaCatalog|null>(null),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[selected,setSelected]=useState(''),[refresh,setRefresh]=useState(0);
 const [activeProposalRequest,setActiveProposalRequest]=useState<number>();
 const guideRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(open&&activeProposalRequest)guideRef.current?.scrollIntoView({block:'nearest'})},[open,activeProposalRequest]);
 useEffect(()=>{if(disabled){setOpen(false);setActiveProposalRequest(undefined)}},[disabled]);
 useEffect(()=>{if(proposalRequest&&!disabled){setOpen(true);setActiveProposalRequest(proposalRequest)}},[proposalRequest]);
 useEffect(()=>{if(!open)return;let active=true;setLoading(true);setCatalog(null);setError('');void readLumeviaGuideCatalog().then(result=>{if(active)setCatalog(result)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[open,refresh]);
 const entries=lumeviaGuide(catalog),categories=[...new Set(entries.map(e=>e.category))];
 const matches=lumeviaGuideMatches(entries,query,category);
 const suggested=!query&&!category&&contextText.trim()?lumeviaGuideMatches(entries,contextText).slice(0,3):[];
 const entry=entries.find(e=>e.id===selected);
 const insert=async()=>{if(!entry||disabled||busy)return;setBusy(true);setError('');try{
   let answer=entry.answer;
   if(entry.live){const fresh=await readLumeviaGuideCatalog();setCatalog(fresh);const current=lumeviaGuide(fresh).find(e=>e.id===entry.id);if(!current){setError('Catálogo indisponível ou item removido. Consulte a equipe antes de informar valores.');return;}answer=current.answer;}
   if(!onInsert(answer)){setError('Não foi possível inserir a resposta. Confira o rascunho e o limite de 4096 caracteres.');return;}
   setOpen(false);setSelected('');
 }finally{setBusy(false)}};
 return <div ref={guideRef} className="mb-2">
 <button type="button" disabled={disabled} aria-expanded={open} onClick={()=>{setOpen(v=>!v);setActiveProposalRequest(undefined);setQuery('');setCategory('');setSelected('')}} className="connect-focus flex min-h-10 w-full items-center gap-2 rounded-lg border border-[#315064] bg-[#142534] px-3 text-left text-xs font-semibold text-[#B6F1F9] disabled:opacity-40"><BookOpen size={16}/> Guia de atendimento Lumévia <span className="ml-auto text-[10px] font-normal text-[#A9BAC9]">{open?'Fechar':'Respostas e dicas'}</span></button>
 {open&&<section className="mt-1 space-y-2 rounded-xl border border-[#315064] bg-[#142534] p-3 text-xs text-[#E8EFF5]" aria-label="Guia comercial Lumévia">
 <p className="leading-5 text-[#B8CFDC]">Encontre a resposta, veja a orientação interna e insira no rascunho. Revise antes de enviar. Não é envio automático.</p>
 <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#B8CFDC]"><span role="status">{loading?'Consultando catálogo…':catalog?'Catálogo consultado · '+catalog.version:'Catálogo indisponível: use respostas sem valores.'}</span><button type="button" disabled={loading||busy} onClick={()=>setRefresh(v=>v+1)} className="connect-focus min-h-9 rounded border border-[#315064] px-2 disabled:opacity-40">Atualizar valores</button></div>
 <LumeviaCommercialTools proposalRequest={activeProposalRequest} catalog={catalog} disabled={disabled||busy} onInsert={onInsert} onAttach={onAttach}/>
 <label className="flex items-center gap-2 rounded-lg border border-[#315064] bg-[#0C141E] px-2"><Search size={15}/><input aria-label="Buscar pergunta ou assunto" value={query} onChange={e=>{setQuery(e.target.value);setSelected('')}} placeholder="Ex.: safári, Pix, vídeo, prazo" className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none"/></label>
 <label className="block">Assunto<select aria-label="Assunto" value={category} onChange={e=>{setCategory(e.target.value);setSelected('')}} className="mt-1 block w-full rounded border border-[#315064] bg-[#0C141E] p-2 text-sm"><option value="">Todos os assuntos</option>{categories.map(c=><option key={c} value={c}>{c}</option>)}</select></label>
 {suggested.length>0&&<div className="space-y-1"><p className="font-semibold text-[#B6F1F9]">Relacionadas à última mensagem</p>{suggested.map(e=><button type="button" key={e.id} onClick={()=>setSelected(e.id)} className="block min-h-9 w-full rounded border border-[#315064] p-2 text-left">{e.question}</button>)}</div>}
 <div className="max-h-[24dvh] overflow-y-auto overscroll-contain rounded border border-[#315064]">{matches.map(e=><button type="button" key={e.id} aria-pressed={e.id===selected} onClick={()=>{setSelected(e.id);setError('')}} className={'block min-h-10 w-full border-b border-[#315064] px-3 py-2 text-left '+(e.id===selected?'bg-[#214150]':'hover:bg-white/5')}><span className="block font-medium">{e.question}</span><span className="text-[10px] text-[#A9BAC9]">{e.category}{e.live?' · Hub':''}</span></button>)}{!matches.length&&<p className="p-2">Nenhuma resposta encontrada. Tente outro assunto.</p>}</div>
 {entry&&<div className="space-y-2 rounded-lg border border-[#315064] p-3"><p className="font-semibold text-[#B6F1F9]">{entry.question}</p><p className="whitespace-pre-wrap break-words leading-5">{entry.answer}</p><div className="border-t border-[#315064] pt-2 text-[#F3D799]"><strong>Dica para o atendente · não enviar</strong><p className="mt-1 leading-5">{entry.tip}</p></div><button type="button" disabled={disabled||busy} onClick={()=>void insert()} className="connect-accent-button min-h-10 w-full rounded-lg px-3 font-semibold disabled:opacity-40">{busy?'Conferindo…':'Inserir no rascunho'}</button></div>}
 {error&&<p role="alert" className="text-[#FFD0D5]">{error}</p>}
 </section>}
 </div>
}
