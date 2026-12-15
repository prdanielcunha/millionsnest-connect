import React,{useEffect,useMemo,useSyncExternalStore} from 'react';
import { ConnectUsageController,type UsageReadPort,type UsageScope } from '../../core/client/connectUsageController';
import type { LanguageCode } from '../../types';
import { MyConnectUsageCard } from './MyConnectUsageCard';
type Props={scope:UsageScope|null;read:UsageReadPort;language:LanguageCode;enabled:boolean};
/** Mount only after the host has independently resolved a canonical
 * wallet/actor/app scope and approved the real authenticated read port.
 * No navigation, endpoints or default feature activation in this component. */
function SessionUsageCard({scope,read,language}:Omit<Props,'enabled'>){
  const controller=useMemo(()=>new ConnectUsageController(read),[read]);
  const state=useSyncExternalStore(controller.subscribe,controller.getState,controller.getState);
  useEffect(()=>{
    controller.setScope(scope);
    void controller.refresh();
    return ()=>controller.dispose();
  },[controller,scope?.walletId,scope?.actorRef,scope?.appId]);
  useEffect(()=>{
    if(state.validUntilMs===undefined)return;
    const check=()=>controller.expire();
    const id=window.setTimeout(check,Math.max(0,Math.min(2147483647,state.validUntilMs-Date.now())));
    window.addEventListener('focus',check);
    document.addEventListener('visibilitychange',check);
    return ()=>{window.clearTimeout(id);window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check);};
  },[controller,state.validUntilMs]);
  return <MyConnectUsageCard language={language} view={state.view} loading={state.loading} onRefresh={()=>void controller.refresh()}/>;
}
export function ConnectedMyConnectUsageCard({scope,read,language,enabled}:Props){
  if(!enabled||!scope)return null;
  // React remounts before exposing the next scope, not after an effect.
  return <SessionUsageCard key={JSON.stringify([scope.walletId,scope.actorRef,scope.appId])} scope={scope} read={read} language={language}/>;
}
