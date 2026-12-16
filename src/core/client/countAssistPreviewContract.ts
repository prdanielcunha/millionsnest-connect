type Line={purpose:'tithe'|'offering';receiptMethod:'cash'|'pix'|null;amountCents:number;uncertainFields:[]};
type Base={schemaVersion:1;countSessionId:string;expectedVersion:number;advisoryOnly:true;requiresHumanConfirmation:true;prompt:string};
export type CountAssistPreview=Base&({status:'restate'}|{status:'review'|'clarification';candidates:{lines:Line[]}});
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
/** Transport contract only. Finance is the sole source of proposal and domain
 * validation; the caller cannot submit, infer missing methods or confirm here. */
export function parseCountAssistPreview(v:unknown,countSessionId:string,expectedVersion:number):CountAssistPreview {
 const fail=()=>{throw Error('COUNT_ASSIST_INVALID_RESPONSE');};
 const keys=['schemaVersion','countSessionId','expectedVersion','advisoryOnly','requiresHumanConfirmation','prompt','status'];
 if(!record(v)||v.schemaVersion!==1||v.countSessionId!==countSessionId||v.expectedVersion!==expectedVersion||v.advisoryOnly!==true||v.requiresHumanConfirmation!==true||typeof v.prompt!=='string'||!v.prompt.trim()||v.prompt.length>3000)return fail() as never;
 const base={schemaVersion:1 as const,countSessionId,expectedVersion,advisoryOnly:true as const,requiresHumanConfirmation:true as const,prompt:v.prompt};
 if(v.status==='restate'&&exact(v,keys))return {...base,status:'restate'};
 if((v.status!=='review'&&v.status!=='clarification')||!exact(v,[...keys,'candidates'])||!record(v.candidates)||!exact(v.candidates,['lines'])||!Array.isArray(v.candidates.lines)||v.candidates.lines.length!==2)return fail() as never;
 const lines:Line[]=v.candidates.lines.map(l=>{
  if(!record(l)||!exact(l,['purpose','receiptMethod','amountCents','uncertainFields'])||(l.purpose!=='tithe'&&l.purpose!=='offering')||(l.receiptMethod!==null&&l.receiptMethod!=='cash'&&l.receiptMethod!=='pix')||typeof l.amountCents!=='number'||!Number.isSafeInteger(l.amountCents)||l.amountCents<0||l.amountCents>10_000_000_000||!Array.isArray(l.uncertainFields)||l.uncertainFields.length!==0)return fail() as never;
  return {purpose:l.purpose,receiptMethod:l.receiptMethod as Line['receiptMethod'],amountCents:l.amountCents,uncertainFields:[]};
 });
 if(new Set(lines.map(l=>l.purpose)).size!==2||(v.status==='review')!==lines.every(l=>l.receiptMethod!==null))return fail() as never;
 return {...base,status:v.status,candidates:{lines}};
}
