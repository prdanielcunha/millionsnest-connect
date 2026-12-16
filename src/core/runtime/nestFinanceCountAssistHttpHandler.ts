import {randomUUID} from 'node:crypto';
import type express from 'express';
import type {CanonicalContextProvider} from './connectCore';
import {parseCountAssistPreview} from '../client/countAssistPreviewContract';
const safeId=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=180&&v===v.trim()&&!['.','..'].includes(v)&&!/[\\/\u0000-\u001f\u007f]/.test(v);
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
/** Read-only advisory bridge. Hub grants application access; NestFinance
 * alone checks Count execution, participant, entity and revision. */
export function createNestFinanceCountAssistHttpHandler(options:{contextProvider:CanonicalContextProvider;fetchImpl?:typeof fetch;audit?:(event:{event:string;requestId:string;tool:string;result:string})=>void}){
 return async(req:express.Request,res:express.Response)=>{
  res.setHeader('Cache-Control','private, no-store');
  const requestId=randomUUID();
  const audit=(result:string)=>{try{options.audit?.({event:'connect_tool_evaluated',requestId,tool:'nestfinance.count_assist_preview',result});}catch{}};
  const fail=(status:number,code:string)=>{audit(code);return res.status(status).json({code,requestId});};
  const auth=req.headers.authorization;
  if(typeof auth!=='string'||auth.length>8192||!/^Bearer\s+\S+$/i.test(auth))return fail(401,'AUTH_REQUIRED');
  const b:unknown=req.body;
  if(!record(b)||Object.keys(b).length!==6||!['organizationId','financeEntityId','countSessionId','expectedVersion','text','locale'].every(k=>Object.hasOwn(b,k))||
    !safeId(b.organizationId)||!safeId(b.financeEntityId)||typeof b.countSessionId!=='string'||!/^cnt_[a-f0-9]{24}$/.test(b.countSessionId)||
    typeof b.expectedVersion!=='number'||!Number.isSafeInteger(b.expectedVersion)||b.expectedVersion<1||typeof b.text!=='string'||!b.text.trim()||b.text.length>500||
    !['pt-BR','en','es'].includes(String(b.locale)))return fail(400,'INVALID_COUNT_ASSIST_SCOPE');
  try{
   const authority=await options.contextProvider.resolve({authToken:auth,requestedOrganizationId:b.organizationId});
   if(authority.status!=='resolved'||authority.context.organizationId!==b.organizationId||authority.context.appAccess.nestfinance!==true)return fail(403,'FINANCE_APP_ACCESS_REQUIRED');
   const upstream=await (options.fetchImpl??fetch)('https://nestfinance.millionsnest.com/api/finance-gateway?operation=connect-count-assist-preview',{
    method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),
    headers:{Authorization:auth,'X-Connect-User-Authorization':auth,'x-organization-id':authority.context.organizationId,'Content-Type':'application/json'},
    body:JSON.stringify({financeEntityId:b.financeEntityId,countSessionId:b.countSessionId,expectedVersion:b.expectedVersion,text:b.text,locale:b.locale})
   });
   if(!upstream.ok)return fail([401,403,404,409].includes(upstream.status)?upstream.status:503,'COUNT_ASSIST_UNAVAILABLE');
   const raw=await upstream.text();if(raw.length>16384)return fail(503,'COUNT_ASSIST_INVALID_RESPONSE');
   const preview=parseCountAssistPreview(JSON.parse(raw),b.countSessionId,b.expectedVersion);
   audit('advisory_success');
   return res.json({...preview,requestId});
  }catch{return fail(503,'COUNT_ASSIST_UNAVAILABLE');}
 };
}
