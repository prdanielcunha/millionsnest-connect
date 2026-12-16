import React,{useEffect,useState} from 'react';
import type { LiveConnectSession } from '../../core/client/liveConnectSession';
import type { LanguageCode } from '../../types';
import { loadSelectedConnectUsage,type SelectedUsage } from '../../core/client/loadSelectedConnectUsage';
import { MyConnectUsageCard } from './MyConnectUsageCard';

const names:Record<string,string>={musicscale:'MusicScale',nestfinance:'NestFinance',nestjourney:'NestJourney'};
const labels={'pt-BR':'Aplicativo','en-US':'App','es-ES':'Aplicación'};
type State={session:LiveConnectSession;appId:string;attempt:number;result:SelectedUsage|null;loading:boolean};
/** Organization-only host for the existing Assist surface. Every refresh
 * rediscovers the authoritative scope. No browser wallet, local balance or
 * default app grant. Personal/Lar hosts must use their own domain session. */
function UsageForSession({session,language,appIds}:{session:LiveConnectSession;language:LanguageCode;appIds:string[];key?:string}){
  const [choice,setChoice]=useState(appIds[0]);
  const appId=appIds.includes(choice)?choice:appIds[0];
  const [attempt,setAttempt]=useState(0);
  const [state,setState]=useState<State|null>(null);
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
  return <div className="w-full min-w-0 space-y-2">
    <label className="flex flex-wrap items-center gap-2 text-sm text-slate-300">
      {labels[language]}
      <select className="min-h-10 rounded-lg border border-slate-600 bg-slate-900 px-3 text-white" value={appId} onChange={e=>setChoice(e.target.value)}>
        {appIds.map(id=><option key={id} value={id}>{names[id]}</option>)}
      </select>
    </label>
    <MyConnectUsageCard language={language} view={result?.view??{kind:'unavailable'}} loading={!current||current.loading} onRefresh={()=>setAttempt(n=>n+1)}/>
  </div>;
}
export function LiveConnectUsagePanel({session,language,enabled}:{session:LiveConnectSession;language:LanguageCode;enabled:boolean}){
  if(!enabled||session.organizationSelectionRequired||session.context.mode!=='LIVE_CORE'||session.context.activeOrganization.id!==session.expectedOrganizationId)return null;
  const appIds=[...new Set(session.context.appAccess.filter(a=>a.access&&Object.hasOwn(names,a.appId)).map(a=>a.appId))];
  if(!appIds.length)return null;
  return <UsageForSession key={JSON.stringify([session.context.user.uid,session.expectedOrganizationId])} session={session} language={language} appIds={appIds}/>;
}
