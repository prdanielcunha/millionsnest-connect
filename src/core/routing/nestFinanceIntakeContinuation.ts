import type {ConnectMessageContentRecord} from '../inbox/messageContentStore';
import {routingId} from './productRouting';
import type {FinanceIntakeIntent,FinanceIntakeLocale} from './nestFinanceContextualIntake';
type Scope={organizationId:string;conversationId:string;eventId:string;occurredAt:string};
type Prompt={sourceEventId:string;sourceEvidenceRef:string;promptProviderId:string;intent:FinanceIntakeIntent;locale:FinanceIntakeLocale;issuedAt:number;expiresAt:number};
type Action={kind:'reply';text:string}|{kind:'skip'};
export type FinanceIntakeState={organizationId:string;conversationId:string;pending:Prompt[];overflowUntil?:number;actions:Record<string,Action>;lastAt:number;expiresAt:number};
export type FinanceIntakeUpdate=Scope&({kind:'record';sourceEvidenceRef:string;promptProviderId:string;intent:FinanceIntakeIntent;locale:FinanceIntakeLocale}|{kind:'answer';utterance:string;replyToProviderId?:string;latestOutboundProviderId?:string}|{kind:'reset'});
export interface FinanceIntakeContinuationStore {advanceFinanceIntake(input:FinanceIntakeUpdate,nowMs:number):Promise<Action|null>}
const TTL=15*60_000;
const yes=/^(sim|isso|isso mesmo|correto|exato|confirmo|yes|that's right|si|correcto|asi es)[.! ]*$/;
const no=/^(nao|negativo|nao e isso|no|not that)[.! ]*$/;
const normal=(s:string)=>s.normalize('NFD').replace(/\p{Mark}/gu,'').toLowerCase().trim();
const copy={
 'pt-BR':{count:'Entendi, é uma contagem. Para conferir os valores e registrar somente a sua parte, abra sua sessão autorizada no NestFinance: https://nestfinance.millionsnest.com',other:'Entendi. Para revisar os dados e preparar o lançamento ou documento correto, abra sua sessão autorizada no NestFinance: https://nestfinance.millionsnest.com',negative:'Certo, não vou considerar essa classificação. É uma contagem, um comprovante ou outro assunto?',ambiguous:'Tenho mais de uma mensagem ou não consigo identificar a pergunta com segurança. Responda diretamente à mensagem sobre o documento correto. Nenhum lançamento foi feito.',correction:'Entendi que há uma correção. Envie a informação correta para eu identificar a tarefa novamente. Nenhum lançamento foi feito.'},
 'en-US':{count:'Understood, this is a count. To review the amounts and submit only your own count, open your authorized NestFinance session: https://nestfinance.millionsnest.com',other:'Understood. To review the details and prepare the correct entry or document, open your authorized NestFinance session: https://nestfinance.millionsnest.com',negative:'I will not use that classification. Is this a count, proof of payment, or something else?',ambiguous:'I cannot safely identify the question. Reply directly to the relevant document question. No entry was recorded.',correction:'I understand there is a correction. Send the correct information so I can identify the task again. No entry was recorded.'},
 'es-ES':{count:'Entendido, es un conteo. Para revisar los importes y registrar solo tu parte, abre tu sesión autorizada en NestFinance: https://nestfinance.millionsnest.com',other:'Entendido. Para revisar los datos y preparar el registro o documento correcto, abre tu sesión autorizada en NestFinance: https://nestfinance.millionsnest.com',negative:'No usaré esa clasificación. ¿Es un conteo, un comprobante u otro asunto?',ambiguous:'No puedo identificar la pregunta con seguridad. Responde directamente a la pregunta del documento correcto. No se registró ningún movimiento.',correction:'Entiendo que hay una corrección. Envía los datos correctos para identificar la tarea nuevamente. No se registró ningún movimiento.'}
} as const;
/** This only acknowledges the topic. It does not authorize, save, submit,
 * correlate documents by proximity, or promote a proposed financial operation. */
export function applyFinanceIntake(state:FinanceIntakeState|null,input:FinanceIntakeUpdate,nowMs:number){
 if(state&&(state.organizationId!==input.organizationId||state.conversationId!==input.conversationId))throw Error('FINANCE_INTAKE_SCOPE_MISMATCH');
 const at=Date.parse(input.occurredAt);
 const base:FinanceIntakeState=state??{organizationId:input.organizationId,conversationId:input.conversationId,pending:[],actions:{},lastAt:0,expiresAt:nowMs};
 if(!Number.isSafeInteger(at)||at>nowMs+30000||at<nowMs-TTL||at<base.lastAt)return {state:base,decision:null,duplicate:true,expiresAt:base.expiresAt};
 if(Object.hasOwn(base.actions,input.eventId))return {state:base,decision:base.actions[input.eventId],duplicate:true,expiresAt:base.expiresAt};
 const pending=base.pending.filter(p=>p.expiresAt>nowMs&&p.issuedAt<=nowMs);
 let next=pending,decision:Action|null=null;
 let overflowUntil=base.overflowUntil??0;
 if(input.kind==='reset'){next=[];overflowUntil=0;decision={kind:'skip'};}
 if(input.kind==='record'){
   // Retain independent sources; never replace another pending document.
   const existing=pending.find(p=>p.sourceEventId===input.eventId);
   if(existing)return {state:base,decision:{kind:'skip'} as Action,duplicate:true,expiresAt:base.expiresAt};
   // Overflow must remain ambiguous; do not discard one and then accept a bare yes.
   if(pending.length>=8){overflowUntil=nowMs+TTL;}else next=[...pending,{sourceEventId:input.eventId,sourceEvidenceRef:input.sourceEvidenceRef,promptProviderId:input.promptProviderId,intent:input.intent,locale:input.locale,issuedAt:at,expiresAt:at+TTL}];
   decision={kind:'skip'};
 }
 if(input.kind==='answer'){
   const utterance=normal(input.utterance);
   const correcting=/^(?:sim|yes|si)[ ,]+(?:mas|but|pero)\b/.test(utterance);
   if(!yes.test(utterance)&&!no.test(utterance)&&!correcting)return {state:base,decision:null,duplicate:true,expiresAt:base.expiresAt};
   if(!pending.length)return {state:base,decision:null,duplicate:true,expiresAt:base.expiresAt};
   const match=input.replyToProviderId?pending.find(p=>p.promptProviderId===input.replyToProviderId):overflowUntil<=nowMs&&pending.length===1&&pending[0].promptProviderId===input.latestOutboundProviderId?pending[0]:undefined;
   const words=copy[match?.locale??pending[0].locale];
   if(!match||at<match.issuedAt||at>=match.expiresAt){decision={kind:'reply',text:words.ambiguous};}
   else{
      next=pending.filter(p=>p!==match);
      // A yes to a multiple-choice question is not a selection.
      const broad=['finance','transaction','payment-proof','invoice'].includes(match.intent);
      decision={kind:'reply',text:correcting?words.correction:no.test(utterance)?words.negative:broad?words.negative:match.intent==='count'?words.count:words.other};
   }
 }
 if(!decision)return {state:base,decision:null,duplicate:true,expiresAt:base.expiresAt};
 const expiresAt=nowMs+TTL;
 const actions=Object.fromEntries([...Object.entries(base.actions),[input.eventId,decision]].slice(-32));
 return {state:{...base,pending:next,overflowUntil,actions,lastAt:at,expiresAt},decision,duplicate:false,expiresAt};
}
export function financeIntakeDialogueId(scope:Pick<Scope,'organizationId'|'conversationId'>){return routingId('nestfinance-intake-dialogue-v1',scope.organizationId,scope.conversationId)}
/** A bare yes is allowed only against the latest delivered outbound question. */
export function latestFinanceOutbound(history:readonly ConnectMessageContentRecord[],scope:{organizationId:string;conversationId:string;senderRef:string;recipientRef:string},at:number):string|undefined{
 return [...history].filter(m=>m.organizationId===scope.organizationId&&m.conversationId===scope.conversationId&&m.channel==='whatsapp'&&m.direction==='outbound'&&m.senderRef===scope.recipientRef&&m.recipientRef===scope.senderRef&&['sent','delivered','read'].includes(m.deliveryStatus)&&Date.parse(m.occurredAt)<=at).sort((a,b)=>Date.parse(b.occurredAt)-Date.parse(a.occurredAt))[0]?.providerMessageId;
}
