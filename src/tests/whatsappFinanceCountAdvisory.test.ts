import assert from 'node:assert/strict';
import {previewWhatsAppOwnCount,isOwnCountTextCandidate} from '../core/runtime/whatsappFinanceCountAdvisory';
import type {CanonicalContextProvider} from '../core/runtime/connectCore';
const org='synthetic-org',actor='synthetic-counter',entity='synthetic-entity',session='cnt_0123456789abcdef01234567';
const input={idToken:'synthetic-token',actorUid:actor,organizationId:org,text:'300 de dízimo e 200 de oferta, tudo em dinheiro',locale:'pt-BR' as const};
const context={actorUid:actor,systemRole:null,globalAccess:false,organizationId:org,organizationRole:'member',permissions:['finance.count.execute'],capabilities:['finance.count.execute'],appAccess:{musicscale:false,nestfinance:true}};
const provider:CanonicalContextProvider={async resolve(i){assert.equal(i.authToken,'Bearer synthetic-token');assert.equal(i.requestedOrganizationId,org);return {status:'resolved',context};}};
const selector={schemaVersion:1,organizationId:org,limited:false,entities:[{id:entity,displayName:'Synthetic church'}]};
const sessions={schemaVersion:1,organizationId:org,financeEntityId:entity,limited:false,sessions:[{id:session,version:7,serviceLabel:'Synthetic service',serviceDate:'2026-12-17'}]};
const preview={schemaVersion:1,countSessionId:session,expectedVersion:7,advisoryOnly:true,requiresHumanConfirmation:true,status:'review',prompt:'Review your own count.',candidates:{lines:[{purpose:'tithe',receiptMethod:'cash',amountCents:30000,uncertainFields:[]},{purpose:'offering',receiptMethod:'cash',amountCents:20000,uncertainFields:[]}]}};
let responses:unknown[]=[selector,sessions,preview],calls:string[]=[];
const fetchImpl:typeof fetch=async(url,init)=>{
 const actual=String(url);assert(actual.startsWith('https://nestfinance.millionsnest.com/api/finance-gateway?operation=connect-'));assert.equal(init?.method,'POST');assert.equal(init?.redirect,'error');assert.equal((init?.headers as Record<string,string>)['x-organization-id'],org);
 const body=JSON.parse(String(init?.body));calls.push(actual);
 if(actual.endsWith('connect-entities'))assert.deepEqual(body,{});
 if(actual.endsWith('connect-count-sessions'))assert.deepEqual(body,{financeEntityId:entity});
 if(actual.endsWith('connect-count-assist-preview'))assert.deepEqual(body,{financeEntityId:entity,countSessionId:session,expectedVersion:7,text:input.text,locale:input.locale});
 return Response.json(responses.shift());
};
const run=()=>previewWhatsAppOwnCount({contextProvider:provider,fetchImpl},input);
const ok=await run();assert.equal(ok.kind,'preview');assert.equal(calls.length,3);
for(const [next,kind,n] of [
 [[{...selector,limited:true}],'select-entity',1],
 [[{...selector,entities:[]}],'select-entity',1],
 [[{...selector,organizationId:'foreign'}],'unavailable',1],
 [[selector,{...sessions,limited:true}],'select-session',2],
 [[selector,{...sessions,sessions:[]}],'select-session',2],
 [[selector,{...sessions,financeEntityId:'foreign'}],'unavailable',2],
 [[selector,sessions,{...preview,expectedVersion:6}],'unavailable',3],
 [[selector,sessions,{...preview,peerTotalCents:999}],'unavailable',3],
] as const){responses=[...next];calls=[];assert.equal((await run()).kind,kind);assert.equal(calls.length,n);}
calls=[];const denied:CanonicalContextProvider={async resolve(){return {status:'resolved',context:{...context,actorUid:'foreign'}};}};
assert.equal((await previewWhatsAppOwnCount({contextProvider:denied,fetchImpl},input)).kind,'unavailable');assert.equal(calls.length,0);
assert(isOwnCountTextCandidate(input.text));assert(!isOwnCountTextCandidate('sim'));assert(!isOwnCountTextCandidate('qual o saldo de dízimos e ofertas 200?'));
console.log('WhatsApp own count: verified actor, exact scope, non-truncated unique selection, revision and no peer material or writes passed.');
