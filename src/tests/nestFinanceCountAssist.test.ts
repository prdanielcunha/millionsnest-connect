import assert from 'node:assert/strict';
import {createNestFinanceCountAssistHttpHandler,createNestFinanceCountSessionsHttpHandler} from '../core/runtime/nestFinanceCountAssistHttpHandler';
import {parseCountAssistPreview,parseCountSessions} from '../core/client/countAssistPreviewContract';
const body={organizationId:'synthetic-org',financeEntityId:'synthetic-entity',countSessionId:'cnt_0123456789abcdef01234567',expectedVersion:3,text:'Deu 300 de dízimo e 200 de oferta, tudo em dinheiro',locale:'pt-BR'};
const preview={schemaVersion:1,countSessionId:body.countSessionId,expectedVersion:3,advisoryOnly:true,requiresHumanConfirmation:true,status:'review',prompt:'Revise os valores',candidates:{lines:[{purpose:'tithe',receiptMethod:'cash',amountCents:30000,uncertainFields:[]},{purpose:'offering',receiptMethod:'cash',amountCents:20000,uncertainFields:[]}]}};
let calls=0,granted=true,org=body.organizationId,status=200,payload:unknown=preview;
const events:unknown[]=[];
const handler=createNestFinanceCountAssistHttpHandler({contextProvider:{async resolve(){return {status:'resolved',context:{organizationId:org,appAccess:{nestfinance:granted}}} as any;}},fetchImpl:async(url,init)=>{
 calls++;assert.equal(url,'https://nestfinance.millionsnest.com/api/finance-gateway?operation=connect-count-assist-preview');
 assert.equal(init?.redirect,'error');assert.equal((init?.headers as any)['X-Connect-User-Authorization'],'Bearer synthetic-token');
 const {organizationId,...expected}=body;assert.deepEqual(JSON.parse(String(init?.body)),expected);
 return Response.json(payload,{status});
},audit:e=>events.push(e)});
async function call(input:unknown=body,auth='Bearer synthetic-token'){let code=0,result:any;const res={setHeader(k:string,v:string){if(k==='Cache-Control')assert.equal(v,'private, no-store');},status(n:number){code=n;return res;},json(v:unknown){result=v;if(!code)code=200;return res;}};await handler({headers:{authorization:auth},body:input} as any,res as any);return {code,result};}
const good=await call();assert.equal(good.code,200);assert.equal(good.result.advisoryOnly,true);
granted=false;assert.equal((await call()).code,403);granted=true;
org='foreign';assert.equal((await call()).code,403);org=body.organizationId;
assert.equal((await call(body,'')).code,401);
for(const bad of [{...body,actorUid:'injected'},{...body,expectedVersion:0},{...body,countSessionId:'../other'},{...body,text:'x'.repeat(501)}])assert.equal((await call(bad)).code,400);
assert.equal(calls,1);
for(const bad of [{...preview,expectedVersion:4},{...preview,advisoryOnly:false},{...preview,peerTotal:98765432},{...preview,candidates:{lines:[...preview.candidates.lines,{purpose:'tithe'}]}}]){payload=bad;assert.equal((await call()).code,503);}
for(const s of [401,403,404,409,500]){status=s;payload={error:'PRIVATE_PEER'};const x=await call();assert.equal(x.code,s===500?503:s);assert.doesNotMatch(JSON.stringify(x.result),/PRIVATE_PEER/);}
assert.doesNotMatch(JSON.stringify(events),/synthetic-token|300 de dízimo|PRIVATE_PEER/);
assert.throws(()=>parseCountAssistPreview({...preview,candidates:{lines:preview.candidates.lines.map(l=>({...l,receiptMethod:null}))}},body.countSessionId,3));
console.log('Count advisory: explicit authorization, scope, blind response, stale version and no automatic submission passed.');

const listed={schemaVersion:1,organizationId:body.organizationId,financeEntityId:body.financeEntityId,sessions:[{id:body.countSessionId,version:3,serviceLabel:'Culto de teste',serviceDate:'2026-12-01'}],limited:false};
assert.deepEqual(parseCountSessions(listed,body.organizationId,body.financeEntityId).sessions,listed.sessions);
assert.throws(()=>parseCountSessions({...listed,organizationId:'foreign'},body.organizationId,body.financeEntityId));
assert.throws(()=>parseCountSessions({...listed,sessions:[{...listed.sessions[0],peerTotal:100}]},body.organizationId,body.financeEntityId));
assert.throws(()=>parseCountSessions({...listed,sessions:[...listed.sessions,...listed.sessions]},body.organizationId,body.financeEntityId));
let listCalls=0;
const listHandler=createNestFinanceCountSessionsHttpHandler({contextProvider:{async resolve(){return {status:'resolved',context:{organizationId:org,appAccess:{nestfinance:granted}}} as any;}},fetchImpl:async(url,init)=>{listCalls++;assert.equal(url,'https://nestfinance.millionsnest.com/api/finance-gateway?operation=connect-count-sessions');assert.deepEqual(JSON.parse(String(init?.body)),{financeEntityId:body.financeEntityId});return Response.json(listed);}});
async function discover(input:unknown){let code=200,result:any;const res={setHeader(){},status(n:number){code=n;return res;},json(v:unknown){result=v;return res;}};await listHandler({headers:{authorization:'Bearer synthetic-token'},body:input} as any,res as any);return {code,result};}
const discovery={organizationId:body.organizationId,financeEntityId:body.financeEntityId};
granted=false;assert.equal((await discover(discovery)).code,403);granted=true;
assert.equal((await discover({...discovery,uid:'injected'})).code,400);
assert.equal(listCalls,0);
assert.deepEqual((await discover(discovery)).result,listed);
console.log('Count picker: canonical entity, minimal authorized list and no peer data.');

// Test the actual browser transport as well as the server handlers.
const {listOwnCountSessions,previewOwnCount}=await import('../core/client/liveFinanceReadClient');
const session={expectedOrganizationId:body.organizationId,idToken:'synthetic-token'} as import('../core/client/liveConnectSession').LiveConnectSession;
const controller=new AbortController();
let clientCalls=0;
const transport:typeof fetch=async(url,init)=>{
 clientCalls++;
 assert.equal(init?.method,'POST');assert.equal(init?.redirect,'error');assert.equal(init?.cache,'no-store');assert.equal(init?.signal,controller.signal);
 assert.equal((init?.headers as Record<string,string>).Authorization,'Bearer synthetic-token');
 if(url==='/api/core/tools/nestfinance/count-sessions'){assert.deepEqual(JSON.parse(String(init.body)),discovery);return Response.json(listed);}
 assert.equal(url,'/api/core/tools/nestfinance/count-assist-preview');assert.deepEqual(JSON.parse(String(init.body)),body);
 return Response.json({...preview,requestId:'synthetic-request'});
};
const selection=await listOwnCountSessions(session,body.financeEntityId,controller.signal,transport);
assert.deepEqual(selection.sessions,listed.sessions);
assert.deepEqual(await previewOwnCount(session,body.financeEntityId,selection.sessions[0],body.text,'pt-BR',controller.signal,transport),preview);
await assert.rejects(()=>previewOwnCount(session,body.financeEntityId,selection.sessions[0],body.text,'pt-BR',controller.signal,async()=>new Response('{}',{status:409})),/COUNT_SESSION_CHANGED/);
await assert.rejects(()=>listOwnCountSessions(session,body.financeEntityId,controller.signal,async()=>Response.json({...listed,financeEntityId:'foreign'})));
controller.abort();await assert.rejects(()=>listOwnCountSessions(session,body.financeEntityId,controller.signal,transport));assert.equal(clientCalls,2);
console.log('Count client: actual scoped request/response, stale revision and abort tests passed.');
