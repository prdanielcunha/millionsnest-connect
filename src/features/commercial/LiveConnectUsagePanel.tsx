import React,{useEffect,useState,useRef} from 'react';
import type { LiveConnectSession } from '../../core/client/liveConnectSession';
import type { LanguageCode } from '../../types';
import { loadSelectedConnectUsage,type SelectedUsage } from '../../core/client/loadSelectedConnectUsage';
import { classifySelectedCommercialQuestion,composeCommercialReply,type CommercialIntent } from '../../core/runtime/connectCommercialDialogue';
import { MyConnectHistoryCard } from './MyConnectHistoryCard';
import { MyConnectUsageCard } from './MyConnectUsageCard';

import {organizationUsageAppNames} from '../../core/client/organizationUsageApps';
const names:Readonly<Record<string,string>>=organizationUsageAppNames;
const labels={'pt-BR':'Aplicativo','en-US':'App','es-ES':'Aplicación'};
const dialogueCopy={
 'pt-BR':{title:'Pergunte sobre seus créditos',placeholder:'Ex.: Quantas mensagens ainda tenho?',ask:'Consultar',waiting:'Consultando os créditos…',balance:'Meu saldo',usage:'Meu consumo',packages:'Pacotes e recargas',app:'Aplicativo selecionado'},
 'en-US':{title:'Ask about your credits',placeholder:'E.g. How many messages do I have left?',ask:'Ask',waiting:'Checking credits…',balance:'My balance',usage:'My usage',packages:'Packages and top-ups',app:'Selected app'},
 'es-ES':{title:'Pregunta por tus créditos',placeholder:'Ej.: ¿Cuántos mensajes me quedan?',ask:'Consultar',waiting:'Consultando créditos…',balance:'Mi saldo',usage:'Mi consumo',packages:'Paquetes y recargas',app:'Aplicación seleccionada'},
};
type State={session:LiveConnectSession;appId:string;attempt:number;result:SelectedUsage|null;loading:boolean};
/** Organization-only host for the existing Assist surface. Every refresh
 * rediscovers the authoritative scope. No browser wallet, local balance or
 * default app grant. Personal/Lar hosts must use their own domain session. */
function UsageForSession({session,language,appIds}:{session:LiveConnectSession;language:LanguageCode;appIds:string[];key?:string}){
  const sessionEpoch=useRef({session,epoch:0});
  if(sessionEpoch.current.session!==session)sessionEpoch.current={session,epoch:sessionEpoch.current.epoch+1};
  const [choice,setChoice]=useState(appIds[0]);
  const appId=appIds.includes(choice)?choice:appIds[0];
  const [attempt,setAttempt]=useState(0);
  const [state,setState]=useState<State|null>(null);
  const [input,setInput]=useState('');
  const [question,setQuestion]=useState<{session:LiveConnectSession;appId:string;attempt:number;intent:CommercialIntent}|null>(null);
  const t=dialogueCopy[language];
  const ask=(intent:CommercialIntent)=>{
    setQuestion({session,appId,attempt:attempt+1,intent:intent==='unrelated'?'clarify':intent});
    setAttempt(n=>n+1);
    setInput('');
  };
  const orgId=session.expectedOrganizationId;
  useEffect(()=>{
    const abort=new AbortController();
    let timer:ReturnType<typeof setTimeout>|undefined;
    const base={session,appId,attempt};
    setState({...base,result:null,loading:true});
    const expire=()=>setState(previous=>previous?.session===session&&previous.appId===appId&&previous.attempt===attempt&&previous.result&&Date.now()>=previous.result.validUntilMs?{...base,result:null,loading:false}:previous);
    const run=async()=>{
      try{
        const result=await loadSelectedConnectUsage({selection:{appId,holder:{kind:'organization',ref:orgId}},
          getIdToken:async()=>session.getIdToken?session.getIdToken():session.idToken},abort.signal);
        if(abort.signal.aborted)return;
        if(Date.now()>=result.validUntilMs)throw Error('USAGE_SCOPE_EXPIRED');
        setState({...base,result,loading:false});
        timer=setTimeout(expire,Math.max(0,result.validUntilMs-Date.now()));
      }catch{if(!abort.signal.aborted)setState({...base,result:null,loading:false});}
    };
    void run();
    window.addEventListener('focus',expire);document.addEventListener('visibilitychange',expire);
    return ()=>{abort.abort();if(timer!==undefined)clearTimeout(timer);window.removeEventListener('focus',expire);document.removeEventListener('visibilitychange',expire);};
  },[session,orgId,appId,attempt]);
  const current=state?.session===session&&state.appId===appId&&state.attempt===attempt?state:null;
  const result=current?.result&&Date.now()<current.result.validUntilMs?current.result:null;
  const activeQuestion=question?.session===session&&question.appId===appId&&question.attempt===attempt?question:null;
  const reply=activeQuestion&&current&&!current.loading?composeCommercialReply({intent:activeQuestion.intent,locale:language,
    snapshot:result?.snapshot??null,expected:result?.scope??null,nowMs:Date.now()}):null;
  return <div className="w-full min-w-0 space-y-2">
    <label className="flex flex-wrap items-center gap-2 text-sm text-slate-300">
      {labels[language]}
      <select className="min-h-10 rounded-lg border border-slate-600 bg-slate-900 px-3 text-white" value={appId} onChange={e=>{setChoice(e.target.value);setQuestion(null);setInput('');}}>
        {appIds.map(id=><option key={id} value={id}>{names[id]}</option>)}
      </select>
    </label>
    <MyConnectUsageCard language={language} view={result?.view??{kind:'unavailable'}} loading={!current||current.loading} onRefresh={()=>{setQuestion(null);setAttempt(n=>n+1);}}/>
    <MyConnectHistoryCard enabled={import.meta.env.VITE_CONNECT_USAGE_HISTORY_READ_ENABLED==='true'} sessionKey={JSON.stringify([session.context.user.uid,orgId,appId,sessionEpoch.current.epoch])} selection={{appId,holder:{kind:'organization',ref:orgId}}} language={language} getIdToken={async()=>session.getIdToken?session.getIdToken():session.idToken}/>
    <section className="max-w-xl space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white" aria-label={t.title}>
      <div><h3 className="font-semibold">{t.title}</h3><p className="mt-1 text-xs text-slate-500 dark:text-slate-300">{t.app}: {names[appId]}</p></div>
      <div className="flex flex-wrap gap-2">{(['balance','usage','packages'] as const).map(intent=><button key={intent} type="button" disabled={!!current?.loading} onClick={()=>ask(intent)} className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm disabled:opacity-50 dark:border-slate-600">{t[intent]}</button>)}</div>
      <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();if(input.trim()&&!current?.loading)ask(classifySelectedCommercialQuestion(input,appId));}}>
        <input aria-label={t.title} maxLength={512} value={input} onChange={e=>setInput(e.target.value)} placeholder={t.placeholder} className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-transparent px-3 py-2.5 text-sm dark:border-slate-600"/>
        <button type="submit" disabled={!input.trim()||!!current?.loading} className="min-h-10 rounded-lg bg-indigo-600 px-3 text-sm font-medium text-white disabled:opacity-50">{t.ask}</button>
      </form>
      {activeQuestion&&(!current||current.loading)?<p role="status" className="text-sm">{t.waiting}</p>:reply?<p role="status" className="whitespace-pre-line rounded-xl bg-slate-100 p-3 text-sm leading-6 dark:bg-slate-800">{reply.text}</p>:null}
    </section>
  </div>;
}
export function LiveConnectUsagePanel({session,language,enabled}:{session:LiveConnectSession;language:LanguageCode;enabled:boolean}){
  if(!enabled||session.organizationSelectionRequired||session.context.mode!=='LIVE_CORE'||session.context.activeOrganization.id!==session.expectedOrganizationId)return null;
  const appIds=[...new Set(session.context.appAccess.filter(a=>a.access&&Object.hasOwn(names,a.appId)).map(a=>a.appId))];
  if(!appIds.length)return null;
  return <UsageForSession key={JSON.stringify([session.context.user.uid,session.expectedOrganizationId])} session={session} language={language} appIds={appIds}/>;
}
