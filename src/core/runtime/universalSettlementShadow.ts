import type { projectHubUsageCandidate } from './universalHubUsageProjection';
type Demand = Extract<ReturnType<typeof projectHubUsageCandidate>,{kind:'shadow_projection'}>['packageDemand'];
type Identity = Readonly<{operationId:string;walletId:string;appId:string;correlationId:string;dispatchRef:string}>;
type Reserved = Identity & Readonly<{phase:'DISPATCHING'|'UNKNOWN';revision:number;demand:Demand}>;
type Receipt = Identity & Readonly<{
  eventId:string;
  // Verified, aggregated final evidence for this operation, not raw webhooks.
  delivery:'complete'|'pending'|'unknown';
  deliveredMessages:number;
  deliveredVoiceReplies:number;
  processing:'complete'|'unknown';
  sttSeconds:number;images:number;pdfPages:number;
}>;
type Decision =
  | {kind:'retain';dispatchAllowed:false;reason:'unresolved_evidence'}
  | {kind:'blocked';dispatchAllowed:false;reason:'invalid_evidence'|'scope_mismatch'|'exceeds_reservation'}
  | {kind:'settlement_candidate';dispatchAllowed:false;command:{kind:'settle';eventId:string;expectedRevision:number;dispatchRef:string;nowMs:number;consumed:Demand}};
const keys = ['operationId','walletId','appId','correlationId','dispatchRef'] as const;
const meters = ['messages','voiceReplies','sttSeconds','images','pdfPages'] as const;
const uint=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
function validDemand(v:Demand):boolean {
  return !!v && Object.keys(v).length===meters.length && meters.every(m=>Object.hasOwn(v,m)&&uint(v[m])) && v.voiceReplies<=v.messages;
}
/** Maps trusted aggregate receipt evidence into a Hub #524 settlement
 * candidate. It does not implement the Hub lifecycle, persist or send a
 * command, or grant authority. Provider acceptance alone is NOT delivery.
 * Adapter must verify identity, final provider status, cost and processing
 * evidence, durable correlation, complete receipt set, and replay before use. */
export function projectSettlementCandidate(reservation:Reserved,receipt:Receipt,nowMs:number):Decision {
  const invalid={kind:'blocked',dispatchAllowed:false,reason:'invalid_evidence'} as const;
  if(!reservation||!receipt||!keys.every(k=>id(reservation[k])&&id(receipt[k]))||
    !id(receipt.eventId)||!uint(nowMs)||!uint(reservation.revision)||
    !['DISPATCHING','UNKNOWN'].includes(reservation.phase)||!validDemand(reservation.demand)||
    !['complete','pending','unknown'].includes(receipt.delivery)||!['complete','unknown'].includes(receipt.processing)) return invalid;
  if(!keys.every(k=>reservation[k]===receipt[k]))return {kind:'blocked',dispatchAllowed:false,reason:'scope_mismatch'};
  const consumed:Demand={messages:receipt.deliveredMessages,voiceReplies:receipt.deliveredVoiceReplies,
    sttSeconds:receipt.sttSeconds,images:receipt.images,pdfPages:receipt.pdfPages};
  if(!validDemand(consumed))return invalid;
  if(meters.some(m=>consumed[m]>reservation.demand[m]))return {kind:'blocked',dispatchAllowed:false,reason:'exceeds_reservation'};
  if(receipt.delivery!=='complete'||receipt.processing!=='complete')return {kind:'retain',dispatchAllowed:false,reason:'unresolved_evidence'};
  return {kind:'settlement_candidate',dispatchAllowed:false,command:{kind:'settle',eventId:receipt.eventId,
    expectedRevision:reservation.revision,dispatchRef:reservation.dispatchRef,nowMs,consumed}};
}
