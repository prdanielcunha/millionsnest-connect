import assert from 'node:assert/strict';
import { createNestFinanceCertifiedBalanceHttpHandler } from '../core/runtime/nestFinancePendingDocumentsHttpHandler';
import { readFinanceCertifiedBalance, formatFinanceBalanceCents } from '../core/client/liveFinanceReadClient';
import type { LiveConnectSession } from '../core/client/liveConnectSession';

class Result {
  code=200; body:any; headers:Record<string,string>={};
  status(n:number){this.code=n;return this;}
  json(body:unknown){this.body=body;return this;}
  setHeader(k:string,v:string){this.headers[k]=v;}
}
const req={headers:{authorization:'Bearer synthetic-token'},body:{organizationId:'synthetic-org',financeEntityId:'synthetic-entity'}};
let calls=0, granted=true, organizationId='synthetic-org', status=200;
let payload:unknown={schemaVersion:1,balance:{state:'available',amountCents:12345,privateField:'PRIVATE'}};
const audit:unknown[]=[];
const handler=createNestFinanceCertifiedBalanceHttpHandler({
  contextProvider:{async resolve(input){assert.equal(input.requestedOrganizationId,'synthetic-org');return {status:'resolved',context:{organizationId,appAccess:{nestfinance:granted}}} as any;}},
  fetchImpl:async(url,init)=>{calls++;assert.equal(url,'https://nestfinance.millionsnest.com/api/finance-gateway?operation=connect-certified-balance');assert.equal(init?.redirect,'error');assert.equal((init?.headers as any)['X-Connect-User-Authorization'],req.headers.authorization);assert.equal((init?.headers as any)['x-organization-id'],'synthetic-org');assert.deepEqual(JSON.parse(String(init?.body)),{financeEntityId:'synthetic-entity'});return new Response(JSON.stringify(payload),{status});},
  audit:event=>audit.push(event)
});
async function invoke(request:any=req){const res=new Result();await handler(request,res as any);return res;}
const good=await invoke();assert.equal(good.code,200);assert.deepEqual(good.body.balance,{state:'available',amountCents:12345});assert.equal(good.headers['Cache-Control'],'no-store');
assert(!JSON.stringify(good.body).includes('PRIVATE'));assert(!JSON.stringify(audit).includes('synthetic-token'));
granted=false;assert.equal((await invoke()).code,403);granted=true;
organizationId='other';assert.equal((await invoke()).code,403);organizationId='synthetic-org';
assert.equal((await invoke({...req,headers:{}})).code,401);
for(const body of [{...req.body,role:'owner'},{...req.body,financeEntityId:'../other'},{organizationId:'synthetic-org'}])assert.equal((await invoke({...req,body})).code,400);
assert.equal(calls,1);
for(const amountCents of [0,-12345]){payload={schemaVersion:1,balance:{state:'available',amountCents}};assert.equal((await invoke()).body.balance.amountCents,amountCents);}
payload={schemaVersion:1,balance:{state:'unavailable',amountCents:null}};assert.deepEqual((await invoke()).body.balance,{state:'unavailable',amountCents:null});
for(const bad of [{state:'available',amountCents:null},{state:'available',amountCents:1.5},{state:'available',amountCents:Number.MAX_SAFE_INTEGER+1},{state:'unavailable',amountCents:0},{state:'restricted',amountCents:null}]){payload={schemaVersion:1,balance:bad};assert.equal((await invoke()).code,503);}
for(const s of [401,403,404,409,500]){status=s;payload={error:'PRIVATE'};const res=await invoke();assert.equal(res.code,s<500?s:503);assert(!JSON.stringify(res.body).includes('PRIVATE'));}
const session={idToken:'old-token',getIdToken:async()=> 'fresh-token',expectedOrganizationId:'synthetic-org'} as LiveConnectSession;
const signal=new AbortController().signal;
const transport:typeof fetch=async(url,init)=>{assert.equal(url,'/api/core/tools/nestfinance/certified-balance');assert.equal(init?.signal,signal);assert.equal(init?.redirect,'error');assert.equal((init?.headers as any).Authorization,'Bearer fresh-token');assert.deepEqual(JSON.parse(String(init?.body)),req.body);return Response.json({schemaVersion:1,balance:{state:'available',amountCents:0}});};
assert.deepEqual(await readFinanceCertifiedBalance(session,'synthetic-entity',signal,transport),{state:'available',amountCents:0});
await assert.rejects(()=>readFinanceCertifiedBalance(session,'../other',signal,transport),/INVALID_FINANCE_SCOPE/);
await assert.rejects(()=>readFinanceCertifiedBalance(session,'synthetic-entity',signal,async()=>Response.json({schemaVersion:1,balance:{state:'available',amountCents:1.5}})),/INVALID_FINANCE_RESPONSE/);
const abort=new AbortController();abort.abort();await assert.rejects(()=>readFinanceCertifiedBalance(session,'synthetic-entity',abort.signal,async()=>{throw Error('UNEXPECTED_NETWORK');}),/FINANCE_READ_UNAVAILABLE/);
assert.equal(formatFinanceBalanceCents(12345,'en-US'),'R$123.45');
assert.equal(formatFinanceBalanceCents(-1,'en-US'),'-R$0.01');
assert.equal(formatFinanceBalanceCents(Number.MAX_SAFE_INTEGER,'en-US'),'R$90,071,992,547,409.91');
console.log('Certified finance balance: authorized upstream, exact cents, privacy, revoked access, malformed data, fresh token and cancellation passed.');
