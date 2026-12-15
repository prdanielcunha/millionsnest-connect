import assert from 'node:assert/strict';
import { createConnectUsageReadTransport, discoverConnectUsageScope } from '../core/client/connectUsageReadTransport';
const scope={walletId:'wallet-a',actorRef:'actor-a',appId:'nestbalance'};
const selection={appId:'nestbalance',holder:{kind:'household' as const,ref:'lar-a'}};
let requests=0,tokenCalls=0;
const config={path:'/api/test-fixture/usage',scope,selection,getIdToken:async()=>{tokenCalls++;return 'synthetic.token';},
 fetchFn:async(input:RequestInfo|URL,init?:RequestInit)=>{
  requests++;assert.equal(input,'/api/test-fixture/usage');assert.equal(init?.method,'POST');
  assert.equal(init?.redirect,'error');assert.equal(init?.credentials,'omit');assert.equal(init?.cache,'no-store');
  assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer synthetic.token');
  assert.deepEqual(JSON.parse(String(init?.body)),selection);
  assert.ok(!String(init?.body).includes(scope.walletId)&&!String(init?.body).includes(scope.actorRef));
  return new Response(JSON.stringify({success:true,snapshot:null}),{status:200});
 }};
async function main(){
 const read=createConnectUsageReadTransport(config);
 const signal=new AbortController().signal;
 assert.deepEqual(await read(scope,signal),{success:true,snapshot:null});
 assert.equal(requests,1);assert.equal(tokenCalls,1);
 await assert.rejects(read({...scope,walletId:'other'},signal),/USAGE_READ_SCOPE_CHANGED/);
 const aborted=new AbortController();aborted.abort();
 await assert.rejects(read(scope,aborted.signal),/USAGE_READ_SCOPE_CHANGED/);
 assert.equal(tokenCalls,1);
 const late=new AbortController();
 const pending=createConnectUsageReadTransport({...config,getIdToken:async()=>{late.abort();return 'synthetic.token';}});
 await assert.rejects(pending(scope,late.signal),/USAGE_READ_SCOPE_CHANGED/);
 assert.equal(requests,1);
 for(const path of ['https://evil.test/api','//evil.test/api','/api/../x','/api/%2f','/api/test?x=1'])assert.throws(()=>createConnectUsageReadTransport({...config,path}),/CONFIGURATION/);
 await assert.rejects(createConnectUsageReadTransport({...config,getIdToken:async()=>''})(scope,signal),/AUTH_REQUIRED/);
 for(const response of [()=>new Response('private upstream detail',{status:403}),()=>new Response('not-json'),()=>new Response('x'.repeat(65537))]){
  await assert.rejects(createConnectUsageReadTransport({...config,fetchFn:async()=>response()})(scope,signal),/UNAVAILABLE/);
 }
 const discovered={success:true,selection,scope,validUntilMs:2000};
 const discoverConfig={...config,path:'/api/core/usage-scope',fetchFn:async(input:RequestInfo|URL,init?:RequestInit)=>{
   assert.equal(input,'/api/core/usage-scope');assert.deepEqual(JSON.parse(String(init?.body)),selection);
   assert.equal(init?.redirect,'error');return new Response(JSON.stringify(discovered));
 }};
 assert.deepEqual(await discoverConnectUsageScope(discoverConfig,signal,()=>1000),{scope,validUntilMs:2000});
 for(const payload of [{...discovered,selection:{...selection,holder:{...selection.holder,ref:'other'}}},{...discovered,scope:{...scope,appId:'nestfinance'}},{...discovered,validUntilMs:1000},{...discovered,validUntilMs:100000}]){
   await assert.rejects(discoverConnectUsageScope({...discoverConfig,fetchFn:async()=>new Response(JSON.stringify(payload))},signal,()=>1000),/UNAVAILABLE/);
 }
 await assert.rejects(discoverConnectUsageScope(discoverConfig,aborted.signal,()=>1000),/SCOPE_CHANGED/);
 console.log('Usage transport: exact selector, bearer auth, same-origin proxy, cancellation, no redirects, safe errors passed.');
}
void main().catch(e=>{console.error(e);process.exitCode=1;});
