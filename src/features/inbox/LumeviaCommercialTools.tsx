import {useEffect,useRef,useState} from 'react';
import {LUMEVIA_PUBLIC_VIDEOS,buildLumeviaProposal,loadLumeviaPublicVideo} from '../../core/knowledge/lumeviaCommercialTools';
import {readLumeviaGuideCatalog} from '../../core/knowledge/lumeviaOperatorGuide';
import type {LumeviaCatalog} from '../../core/routing/lumeviaPricing';

export function LumeviaCommercialTools({catalog,disabled,onInsert,onAttach,proposalRequest}:{catalog:LumeviaCatalog|null;disabled:boolean;onInsert:(text:string)=>boolean;onAttach:(file:File)=>boolean;proposalRequest?:number}){
 const [mode,setMode]=useState<'media'|'proposal'|''>(proposalRequest?'proposal':'');
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const [productId,setProductId]=useState(''),[price,setPrice]=useState(''),[theme,setTheme]=useState(''),[delivery,setDelivery]=useState(''),[referenceId,setReferenceId]=useState('');
 const operation=useRef<AbortController|null>(null);
 useEffect(()=>()=>{operation.current?.abort();operation.current=null},[]);
 useEffect(()=>{if(proposalRequest&&!disabled){setMode('proposal');setError('')}},[proposalRequest]);
 useEffect(()=>{if(disabled){operation.current?.abort();operation.current=null;setBusy(false);setMode('');}},[disabled]);
 const attach=async(id:string)=>{
   if(disabled||operation.current)return;
   const controller=new AbortController();operation.current=controller;setBusy(true);setError('');
   const timer=setTimeout(()=>controller.abort(),25000);
   try{const file=await loadLumeviaPublicVideo(id,fetch,controller.signal);if(controller.signal.aborted||operation.current!==controller)return;
     if(!onAttach(file))throw Error('Conversa mudou ou o compositor está ocupado.');setMode('');
   }catch{if(operation.current===controller)setError('Não foi possível preparar o vídeo. Use o link de demonstração ou tente novamente.');}
   finally{clearTimeout(timer);if(operation.current===controller){operation.current=null;setBusy(false)}}
 };
 const proposal=async()=>{
   if(disabled||operation.current||!catalog)return;
   const controller=new AbortController();operation.current=controller;setBusy(true);setError('');
   try{const fresh=await readLumeviaGuideCatalog();if(controller.signal.aborted||operation.current!==controller)return;
     if(!fresh||fresh.version!==catalog.version||fresh.revision!==catalog.revision)throw Error('Catálogo mudou ou está indisponível. Atualize os valores e confira a proposta.');
     const draft=buildLumeviaProposal(fresh,{productId,price,theme,delivery,referenceId});
     if(!onInsert(draft))throw Error('Não foi possível inserir a proposta. Confira o rascunho.');
     setMode('');
   }catch(e){if(operation.current===controller)setError(e instanceof Error?e.message:'Confira os dados da proposta.');}
   finally{if(operation.current===controller){operation.current=null;setBusy(false)}}
 };
 const field='mt-1 block w-full min-w-0 rounded-lg border border-[#315064] bg-[#0C141E] p-2 text-sm';
 const toggle=(next:'media'|'proposal')=>{setError('');setMode(v=>v===next?'':next)};
 return <div className="space-y-2 rounded-lg border border-[#315064] p-2">
 <div className="grid grid-cols-2 gap-2">
 <button type="button" disabled={disabled||busy} onClick={()=>toggle('media')} aria-expanded={mode==='media'} className="connect-focus min-h-11 rounded-lg border border-[#315064] px-2 font-semibold disabled:opacity-40">Acervo de vídeos</button>
 <button type="button" disabled={disabled||busy} onClick={()=>toggle('proposal')} aria-expanded={mode==='proposal'} className="connect-focus min-h-11 rounded-lg border border-[#315064] px-2 font-semibold disabled:opacity-40">Preparar proposta</button>
 </div>
 {mode==='media'&&<section className="space-y-2" aria-label="Acervo público Lumévia"><p className="text-[#B8CFDC] leading-5">Demonstrações oficiais. O vídeo é preparado como anexo para sua revisão; nada é enviado automaticamente.</p>
 {LUMEVIA_PUBLIC_VIDEOS.map(v=><div key={v.id} className="rounded-lg border border-[#315064] p-2"><p className="font-semibold">{v.name}</p><div className="mt-1 flex flex-wrap items-center gap-3"><a href={v.page} target="_blank" rel="noopener noreferrer" className="connect-focus text-[#B6F1F9] underline">Ver demonstração</a><button type="button" disabled={disabled||busy} onClick={()=>void attach(v.id)} className="connect-focus min-h-10 rounded-lg border border-[#315064] px-3 disabled:opacity-40">{busy?'Preparando…':'Preparar anexo'}</button><button type="button" disabled={disabled||busy} onClick={()=>{if(!onInsert(v.page))setError('Confira o rascunho antes de inserir.');else setMode('')}} className="connect-focus min-h-10 rounded-lg border border-[#315064] px-2 disabled:opacity-40">Inserir link</button></div></div>)}</section>}
 {mode==='proposal'&&<section className="space-y-2" aria-label="Rascunho de proposta"><p className="leading-5 text-[#B8CFDC]">Confirme valor, escopo e prazo com a produção. A proposta vai para o rascunho, sem gerar pedido ou cobrança.</p>
 {!catalog?<p role="status">Consulte o catálogo vigente antes de preparar uma proposta.</p>:<>
 <label className="block">Formato<select className={field} value={productId} onChange={e=>{setProductId(e.target.value);setPrice('')}}><option value="">Selecione</option>{catalog.products.map(p=><option key={p.id} value={p.id}>{p.name} · a partir de R$ {(p.launchCents/100).toFixed(2).replace('.',',')}</option>)}</select></label>
 <label className="block">Valor final confirmado (R$)<input className={field} value={price} inputMode="decimal" maxLength={10} placeholder="Ex.: 99,90" onChange={e=>setPrice(e.target.value)}/></label>
 <label className="block">Tema (opcional)<input className={field} value={theme} maxLength={100} onChange={e=>setTheme(e.target.value)}/></label>
 <label className="block">Prazo de entrega confirmado<input className={field} value={delivery} maxLength={100} placeholder="Ex.: até 20/12/2026" onChange={e=>setDelivery(e.target.value)}/></label>
 <label className="block">Referência visual (opcional)<select className={field} value={referenceId} onChange={e=>setReferenceId(e.target.value)}><option value="">Sem referência</option>{LUMEVIA_PUBLIC_VIDEOS.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
 <button type="button" disabled={disabled||busy||!productId||!price.trim()||!delivery.trim()} onClick={()=>void proposal()} className="connect-accent-button min-h-11 w-full rounded-lg px-2 font-semibold disabled:opacity-40">{busy?'Conferindo catálogo…':'Inserir proposta para revisão'}</button>
 </>}</section>}
 {error&&<p role="alert" className="text-[#FFD0D5]">{error}</p>}
 </div>;
}
