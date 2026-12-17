import {useEffect,useRef,useState} from 'react';
import type {LanguageCode} from '../../types';
import type {LiveConnectSession} from '../../core/client/liveConnectSession';
import {listOwnCountSessions,previewOwnCount,formatFinanceBalanceCents} from '../../core/client/liveFinanceReadClient';
import type {CountSessionOption,CountAssistPreview} from '../../core/client/countAssistPreviewContract';
const copy={
 'pt-BR':{title:'Assist · Minha contagem',hint:'Selecione uma contagem pendente da qual você participa. Informe somente os valores que você conferiu.',load:'Buscar minhas contagens',select:'Selecione a contagem',none:'Nenhuma contagem pendente disponível.',limited:'Lista limitada. Consulte outras sessões no NestFinance.',input:'Descreva os dízimos e as ofertas',placeholder:'Ex.: 300 de dízimo e 200 de oferta, em dinheiro.',preview:'Preparar prévia',busy:'Consultando…',error:'Não foi possível consultar. Atualize as contagens e tente novamente.',stale:'A contagem mudou. Busque as sessões novamente.',review:'Prévia para revisão. Nada foi lançado ou confirmado.',tithe:'Dízimos',offering:'Ofertas',cash:'Dinheiro',pix:'Pix',unknown:'A confirmar',native:'Concluir no NestFinance',untitled:'Contagem'},
 'en-US':{title:'Assist · My count',hint:'Choose a pending count you participate in. Enter only the amounts you verified.',load:'Find my counts',select:'Select count',none:'No pending counts available.',limited:'Limited list. See other sessions in NestFinance.',input:'Describe tithes and offerings',placeholder:'E.g. 300 in tithes and 200 in offerings, cash.',preview:'Prepare preview',busy:'Checking…',error:'Unable to check. Refresh counts and try again.',stale:'The count changed. Find your sessions again.',review:'Review preview. Nothing has been posted or confirmed.',tithe:'Tithes',offering:'Offerings',cash:'Cash',pix:'Pix',unknown:'To confirm',native:'Finish in NestFinance',untitled:'Count'},
 'es-ES':{title:'Assist · Mi conteo',hint:'Selecciona un conteo pendiente en el que participas. Indica solo los importes que verificaste.',load:'Buscar mis conteos',select:'Seleccionar conteo',none:'No hay conteos pendientes disponibles.',limited:'Lista limitada. Consulta otras sesiones en NestFinance.',input:'Describe diezmos y ofrendas',placeholder:'Ej.: 300 de diezmos y 200 de ofrendas, en efectivo.',preview:'Preparar vista previa',busy:'Consultando…',error:'No se pudo consultar. Actualiza los conteos e inténtalo otra vez.',stale:'El conteo cambió. Busca tus sesiones otra vez.',review:'Vista previa para revisión. No se registró ni confirmó nada.',tithe:'Diezmos',offering:'Ofrendas',cash:'Efectivo',pix:'Pix',unknown:'Por confirmar',native:'Terminar en NestFinance',untitled:'Conteo'},
} as const;
type State={session:LiveConnectSession;entity:string;language:LanguageCode;items:CountSessionOption[];loaded:boolean;limited:boolean;selected:string;text:string;busy:boolean;error:string;preview:CountAssistPreview|null};
export function LiveCountAssistPanel({session,entity,language}:{session:LiveConnectSession;entity:string;language:LanguageCode}){
 const t=copy[language],seq=useRef(0),request=useRef<AbortController|null>(null);
 const [state,setState]=useState<State|null>(null);
 const initial=():State=>({session,entity,language,items:[],loaded:false,limited:false,selected:'',text:'',busy:false,error:'',preview:null});
 const current=state?.session===session&&state.entity===entity&&state.language===language?state:initial();
 useEffect(()=>()=>{seq.current++;request.current?.abort();},[session,entity,language]);
 const run=async(mode:'list'|'preview')=>{
  if(current.busy)return;
  const selected=current.items.find(s=>s.id===current.selected);
  if(mode==='preview'&&(!selected||!current.text.trim()))return;
  request.current?.abort();
  const controller=new AbortController(),generation=++seq.current;request.current=controller;
  setState({...current,busy:true,error:'',preview:null,...(mode==='list'?{items:[],selected:'',text:'',loaded:false}:{})});
  const timer=window.setTimeout(()=>controller.abort(),12000);
  try{
   if(mode==='list'){
    const result=await listOwnCountSessions(session,entity,controller.signal);
    if(generation===seq.current&&!controller.signal.aborted)setState({...initial(),items:result.sessions,loaded:true,limited:result.limited});
   }else if(selected){
    const result=await previewOwnCount(session,entity,selected,current.text,language==='pt-BR'?'pt-BR':language==='en-US'?'en':'es',controller.signal);
    if(generation===seq.current&&!controller.signal.aborted)setState({...current,busy:false,preview:result});
   }
  }catch(e){
   if(generation===seq.current){
    const stale=e instanceof Error&&e.message==='COUNT_SESSION_CHANGED';
    setState({...initial(),error:stale?t.stale:t.error});
   }
  }finally{window.clearTimeout(timer);if(generation===seq.current&&controller.signal.aborted)setState({...initial(),error:t.error});}
 };
 const btn='connect-focus min-h-11 rounded-lg border border-[#315064] px-3 text-xs text-[#C8D4DE] disabled:opacity-50';
 return <section className="space-y-3 rounded-xl border border-[#315064] p-3" aria-label={t.title}>
  <h3 className="text-sm font-semibold text-[#EEF4F8]">{t.title}</h3><p className="text-xs leading-5 text-[#A8BAC8]">{t.hint}</p>
  <button type="button" className={btn} disabled={current.busy} onClick={()=>void run('list')}>{t.load}</button>
  {current.loaded&&!current.items.length&&<p role="status" className="text-xs">{t.none}</p>}
  {current.limited&&<p className="text-xs text-[#EACB8D]">{t.limited}</p>}
  {!!current.items.length&&<label className="block text-xs text-[#C8D4DE]">{t.select}
   <select className="mt-1 block min-h-11 w-full rounded-lg border border-[#315064] bg-[#101A27] px-2" disabled={current.busy} value={current.selected} onChange={e=>setState({...current,selected:e.target.value,text:'',preview:null,error:''})}>
    <option value="">{t.select}</option>{current.items.map(s=><option key={s.id} value={s.id}>{s.serviceLabel||t.untitled}{s.serviceDate?' · '+s.serviceDate:''}</option>)}
   </select></label>}
  {current.selected&&<form className="space-y-2" onSubmit={e=>{e.preventDefault();void run('preview');}}>
   <label className="block text-xs text-[#C8D4DE]">{t.input}<textarea maxLength={500} rows={3} disabled={current.busy} placeholder={t.placeholder} value={current.text} onChange={e=>setState({...current,text:e.target.value,preview:null,error:''})} className="mt-1 w-full rounded-lg border border-[#315064] bg-[#101A27] p-2"/></label>
   <button type="submit" disabled={current.busy||!current.text.trim()} className={btn}>{t.preview}</button>
  </form>}
  {current.busy&&<p role="status" className="text-xs">{t.busy}</p>}
  {current.error&&<p role="alert" className="text-xs text-red-300">{current.error}</p>}
  {current.preview&&<div className="space-y-3 rounded-lg bg-[#101A27] p-3" role="status">
   <p className="whitespace-pre-wrap text-sm text-[#EEF4F8]">{current.preview.prompt}</p>
   {current.preview.status!=='restate'&&<dl className="grid gap-2 sm:grid-cols-2">{current.preview.candidates.lines.map(l=><div key={l.purpose} className="rounded-lg border border-[#315064] p-2"><dt className="text-xs text-[#A8BAC8]">{t[l.purpose]} · {t[l.receiptMethod??'unknown']}</dt><dd className="font-semibold text-white">{formatFinanceBalanceCents(l.amountCents,language)}</dd></div>)}</dl>}
   <p className="text-xs text-[#EACB8D]">{t.review}</p>
   <a href="https://nestfinance.millionsnest.com" className="connect-focus inline-block text-xs text-[#8FE6F3] underline">{t.native}</a>
  </div>}
 </section>;
}
