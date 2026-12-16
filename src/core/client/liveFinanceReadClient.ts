import {parseCountSessions,parseCountAssistPreview,type CountSessionOption} from './countAssistPreviewContract';
import type { LiveConnectSession } from './liveConnectSession';
export type FinanceEntityOption = { id: string; displayName: string };
export type FinanceCertifiedBalance = { state: 'available'; amountCents: number } | { state: 'unavailable'; amountCents: null };
export type FinanceSummary = { awaitingUpload: number; needsClassification: number; pendingReview: number };
const safeId = (value: unknown): value is string => typeof value === 'string' && !!value && value.length <= 180 && value === value.trim() && !['.', '..'].includes(value) && !/[\\/\u0000-\u001f]/.test(value);

async function read(session: LiveConnectSession, operation: 'entities' | 'pending-documents' | 'certified-balance', entityId: string | undefined, signal: AbortSignal, fetchImpl: typeof fetch) {
  if (!safeId(session.expectedOrganizationId) || (operation !== 'entities' && !safeId(entityId))) throw new Error('INVALID_FINANCE_SCOPE');
  if (signal.aborted) throw new Error('FINANCE_READ_UNAVAILABLE');
  const token = session.getIdToken ? await session.getIdToken() : session.idToken;
  if (signal.aborted) throw new Error('FINANCE_READ_UNAVAILABLE');
  const response = await fetchImpl(`/api/core/tools/nestfinance/${operation}`, {
    method: 'POST', cache: 'no-store', redirect: 'error', signal,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ organizationId: session.expectedOrganizationId, ...(entityId ? { financeEntityId: entityId } : {}) }),
  });
  if (!response.ok) throw new Error(response.status === 401 ? 'FINANCE_SESSION_REQUIRED' : response.status === 403 ? 'FINANCE_ACCESS_DENIED' : 'FINANCE_READ_UNAVAILABLE');
  const data = await response.json();
  if (signal.aborted || data?.schemaVersion !== 1) throw new Error('INVALID_FINANCE_RESPONSE');
  return data;
}
export async function listFinanceEntities(session: LiveConnectSession, signal: AbortSignal, fetchImpl: typeof fetch = fetch): Promise<{ entities: FinanceEntityOption[]; limited: boolean }> {
  const data = await read(session, 'entities', undefined, signal, fetchImpl);
  if (data.organizationId !== session.expectedOrganizationId || !Array.isArray(data.entities) || data.entities.length > 25 || typeof data.limited !== 'boolean' ||
      data.entities.some((item: any) => !item || !safeId(item.id) || typeof item.displayName !== 'string' || !item.displayName.trim() || item.displayName.length > 120 || /[\u0000-\u001f]/.test(item.displayName)) || new Set(data.entities.map((item: any) => item.id)).size !== data.entities.length) throw new Error('INVALID_FINANCE_RESPONSE');
  return { limited: data.limited, entities: data.entities.map((item: any) => ({ id: item.id, displayName: item.displayName })) };
}
export async function readFinancePendingDocuments(session: LiveConnectSession, entityId: string, signal: AbortSignal, fetchImpl: typeof fetch = fetch): Promise<FinanceSummary> {
  const data = await read(session, 'pending-documents', entityId, signal, fetchImpl);
  const keys = ['awaitingUpload', 'needsClassification', 'pendingReview'] as const;
  if (!data.summary || keys.some(key => !Number.isSafeInteger(data.summary[key]) || data.summary[key] < 0)) throw new Error('INVALID_FINANCE_RESPONSE');
  return { awaitingUpload: data.summary.awaitingUpload, needsClassification: data.summary.needsClassification, pendingReview: data.summary.pendingReview };
}

export async function readFinanceCertifiedBalance(session: LiveConnectSession, entityId: string, signal: AbortSignal, fetchImpl: typeof fetch = fetch): Promise<FinanceCertifiedBalance> {
  const data = await read(session, 'certified-balance', entityId, signal, fetchImpl);
  const b = data.balance;
  if (b?.state === 'available' && Number.isSafeInteger(b.amountCents)) return { state: 'available', amountCents: b.amountCents };
  if (b?.state === 'unavailable' && b.amountCents === null) return { state: 'unavailable', amountCents: null };
  throw new Error('INVALID_FINANCE_RESPONSE');
}

/** Preserve exact cents even near the safe-integer limit, including negative sub-real balances. */
export function formatFinanceBalanceCents(cents:number,locale:string):string {
  if(!Number.isSafeInteger(cents))throw new Error('INVALID_FINANCE_RESPONSE');
  const absolute=Math.abs(cents),fraction=absolute%100,whole=(absolute-fraction)/100;
  const format=new Intl.NumberFormat(locale,{style:'currency',currency:'BRL',minimumFractionDigits:2,maximumFractionDigits:2});
  const digits=new Intl.NumberFormat(locale,{minimumIntegerDigits:2,useGrouping:false}).format(fraction);
  return format.formatToParts(cents<0?-whole:whole).map(p=>p.type==='fraction'?digits:p.value).join('');
}

async function countRequest(session:LiveConnectSession,entity:string,operation:'count-sessions'|'count-assist-preview',signal:AbortSignal,fields:Record<string,unknown>,fetchImpl:typeof fetch){
 if(!safeId(session.expectedOrganizationId)||!safeId(entity)||signal.aborted)throw Error('INVALID_FINANCE_SCOPE');
 const token=session.getIdToken?await session.getIdToken():session.idToken;
 if(signal.aborted)throw Error('FINANCE_READ_UNAVAILABLE');
 const r=await fetchImpl('/api/core/tools/nestfinance/'+operation,{method:'POST',redirect:'error',cache:'no-store',signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({organizationId:session.expectedOrganizationId,financeEntityId:entity,...fields})});
 if(!r.ok)throw Error(r.status===401?'FINANCE_SESSION_REQUIRED':r.status===403?'FINANCE_ACCESS_DENIED':r.status===409?'COUNT_SESSION_CHANGED':'FINANCE_READ_UNAVAILABLE');
 const raw=await r.text();if(signal.aborted||raw.length>32768)throw Error('INVALID_FINANCE_RESPONSE');
 return JSON.parse(raw);
}
export async function listOwnCountSessions(session:LiveConnectSession,entity:string,signal:AbortSignal,fetchImpl:typeof fetch=fetch){
 return parseCountSessions(await countRequest(session,entity,'count-sessions',signal,{},fetchImpl),session.expectedOrganizationId,entity);
}
export async function previewOwnCount(session:LiveConnectSession,entity:string,selected:CountSessionOption,text:string,locale:'pt-BR'|'en'|'es',signal:AbortSignal,fetchImpl:typeof fetch=fetch){
 if(!/^cnt_[a-f0-9]{24}$/.test(selected.id)||!Number.isSafeInteger(selected.version)||selected.version<1||!text.trim()||text.length>500)throw Error('INVALID_FINANCE_SCOPE');
 const data=await countRequest(session,entity,'count-assist-preview',signal,{countSessionId:selected.id,expectedVersion:selected.version,text,locale},fetchImpl);
 if(!data||typeof data.requestId!=='string')throw Error('INVALID_FINANCE_RESPONSE');
 const {requestId,...preview}=data;
 return parseCountAssistPreview(preview,selected.id,selected.version);
}
