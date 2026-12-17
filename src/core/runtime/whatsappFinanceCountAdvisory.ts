import type {CanonicalContextProvider} from './connectCore';
import {parseCountSessions,parseCountAssistPreview,type CountAssistPreview} from '../client/countAssistPreviewContract';
const origin='https://nestfinance.millionsnest.com/api/finance-gateway?operation=';
const safeId=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=180&&v===v.trim()&&!['.','..'].includes(v)&&!/[\\/\u0000-\u001f\u007f]/.test(v);
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
type Locale='pt-BR'|'en'|'es';
export type CountAdvisoryResult={kind:'unavailable'|'select-entity'|'select-session'}|{kind:'preview';preview:CountAssistPreview;entityLabel:string;serviceLabel:string;serviceDate:string|null};
/** Never a mutation. Resolve the actor through Hub, then the domain's
 * existing authorized selector, assigned-session selector and CAS preview.
 * Never select from a truncated list or infer a different org from chat. */
export async function previewWhatsAppOwnCount(options:{contextProvider:CanonicalContextProvider;fetchImpl?:typeof fetch},input:{idToken:string;actorUid:string;organizationId:string;text:string;locale:Locale}):Promise<CountAdvisoryResult>{
 const unavailable={kind:'unavailable'} as const;
 if(!safeId(input.organizationId)||!safeId(input.actorUid)||typeof input.idToken!=='string'||!input.idToken||input.idToken.length>8192||/\s/.test(input.idToken)||typeof input.text!=='string'||!input.text.trim()||input.text.length>500||!['pt-BR','en','es'].includes(input.locale))return unavailable;
 const auth='Bearer '+input.idToken;
 const read=async(op:'entities'|'count-sessions'|'count-assist-preview',body:Record<string,unknown>)=>{
  const r=await(options.fetchImpl??fetch)(origin+'connect-'+op,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:auth,'X-Connect-User-Authorization':auth,'x-organization-id':input.organizationId,'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!r.ok)throw Error('COUNT_ADVISORY_UNAVAILABLE');
  const raw=await r.text();if(raw.length>32768)throw Error('COUNT_ADVISORY_UNAVAILABLE');
  return JSON.parse(raw) as unknown;
 };
 try{
  const a=await options.contextProvider.resolve({authToken:auth,requestedOrganizationId:input.organizationId});
  if(a.status!=='resolved'||a.context.actorUid!==input.actorUid||a.context.organizationId!==input.organizationId||a.context.appAccess.nestfinance!==true)return unavailable;
  const list=await read('entities',{});
  if(!record(list)||Object.keys(list).length!==4||list.schemaVersion!==1||list.organizationId!==input.organizationId||typeof list.limited!=='boolean'||!Array.isArray(list.entities)||list.entities.length>25)return unavailable;
  if(list.limited||list.entities.length!==1)return {kind:'select-entity'};
  const entity:unknown=list.entities[0];
  if(!record(entity)||Object.keys(entity).length!==2||!safeId(entity.id)||typeof entity.displayName!=='string'||!entity.displayName.trim()||entity.displayName.length>120||/[\u0000-\u001f\u007f]/.test(entity.displayName))return unavailable;
  const {sessions,limited}=parseCountSessions(await read('count-sessions',{financeEntityId:entity.id}),input.organizationId,entity.id);
  if(limited||sessions.length!==1)return {kind:'select-session'};
  const s=sessions[0];
  const preview=parseCountAssistPreview(await read('count-assist-preview',{financeEntityId:entity.id,countSessionId:s.id,expectedVersion:s.version,text:input.text,locale:input.locale}),s.id,s.version);
  return {kind:'preview',preview,entityLabel:entity.displayName,serviceLabel:s.serviceLabel,serviceDate:s.serviceDate};
 }catch{return unavailable;}
}
/** Only exact incoming candidates can reach this read-only path. The domain
 * parser still makes the authoritative determination; a positive reply never
 * becomes a count submission. */
export function isOwnCountTextCandidate(text:unknown):text is string{
 if(typeof text!=='string'||text.length>500)return false;
 const clean=text.normalize('NFD').replace(/\p{Mark}/gu,'').toLowerCase();
 return /\b(dizimos?|dizmos?)\b/.test(clean)&&/\b(ofertas?|ofetas?)\b/.test(clean)&&/\b(?:\d+|zero|cem|cento|mil|duzentos|trezentos|quinhentos)\b/.test(clean)&&!/\b(?:saldo|extrato|comprovante|nota fiscal|despesa|paguei|cancelar|atendente|suporte)\b/.test(clean);
}
