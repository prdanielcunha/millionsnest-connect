import type { UsageReadPort, UsageScope } from './connectUsageController';
type Selection=Readonly<{appId:string;holder:Readonly<{kind:'organization'|'household'|'personal';ref:string}>}>;
type Config={
  // Trusted host configuration only. No default or user-supplied API route.
  path:string;selection:Selection;scope:UsageScope;
  getIdToken:()=>Promise<string>;fetchFn?:typeof fetch;
};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
/** Session-bound transport for Hub candidate POST selector contract.
 * Only sends app/holder selector, never wallet or actor claims. The host must
 * independently resolve canonical scope, identity and approved same-origin
 * proxy route; no direct cross-origin credential transmission or defaults.
 */
export function createConnectUsageReadTransport(config:Config):UsageReadPort {
  const {path,getIdToken}=config;
  const scope={...config.scope};
  const selection={appId:config.selection.appId,holder:{...config.selection.holder}};
  const fetchFn=config.fetchFn??fetch;
  if(!/^\/api\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+$/.test(path)||path.length>200||
    !id(scope.walletId)||!id(scope.actorRef)||!id(scope.appId)||
    !id(selection.holder.ref)||selection.appId!==scope.appId||
    !['organization','household','personal'].includes(selection.holder.kind)||
    (selection.appId==='nestbalance'&&selection.holder.kind==='organization')||
    (selection.appId==='nestfinance'&&selection.holder.kind!=='organization'))
    throw Error('USAGE_TRANSPORT_CONFIGURATION');
  return async(expected,signal)=>{
    if(signal.aborted||expected.walletId!==scope.walletId||expected.actorRef!==scope.actorRef||expected.appId!==scope.appId)
      throw Error('USAGE_READ_SCOPE_CHANGED');
    const token=await getIdToken();
    if(signal.aborted)throw Error('USAGE_READ_SCOPE_CHANGED');
    if(typeof token!=='string'||!token||token.length>16000||!/^[A-Za-z0-9._~-]+$/.test(token))
      throw Error('USAGE_READ_AUTH_REQUIRED');
    const res=await fetchFn(path,{
      method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json','Cache-Control':'no-store'},
      body:JSON.stringify(selection),signal,cache:'no-store',redirect:'error',credentials:'omit',
    });
    if(signal.aborted||!res.ok)throw Error('USAGE_READ_UNAVAILABLE');
    const body=await res.text();
    if(signal.aborted||body.length>65536)throw Error('USAGE_READ_UNAVAILABLE');
    try{return JSON.parse(body) as unknown;}catch{throw Error('USAGE_READ_UNAVAILABLE');}
  };
}
