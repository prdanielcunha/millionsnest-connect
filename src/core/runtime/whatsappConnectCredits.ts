import {classifyCommercialQuestion,composeCommercialReply} from './connectCommercialDialogue';
import {loadSelectedConnectUsage} from '../client/loadSelectedConnectUsage';
import {organizationUsageAppNames} from '../client/organizationUsageApps';
import type {LanguageCode} from '../../types';
import type {CanonicalContextProvider} from './connectCore';
type App=keyof typeof organizationUsageAppNames;
type Question={appId:App;intent:'balance'|'usage'};
export type CreditReply={text:string;validUntilMs:number};
const supported=Object.keys(organizationUsageAppNames) as App[];
/** Explicit Connect credits AND one named organizational app. Never infer
 * wallet or holder from chat provenance, bank questions, menus or attachments. */
export function parseWhatsAppCreditQuestion(text:unknown):Question|null{
 if(typeof text!=='string'||text.length>512||!text.trim())return null;
 const clean=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ');
 if(!/\bconnect\b/.test(clean)||/\b(?:nest[ -]?balance|lumevia|lar|household|pessoal|personal|banco|bank|extrato|pix|dizimos?|ofertas?|conta|transferir|transfer|refund|estorno)\b/.test(clean))return null;
 const matched=supported.filter(app=>new RegExp('\\b'+app.replace(/^(music|nest)/,'$1 ?')+'\\b').test(clean));
 if(matched.length!==1)return null;
 const intent=classifyCommercialQuestion(text,'unknown');
 if(intent!=='balance'&&intent!=='usage')return null;
 return {appId:matched[0],intent};
}
const unavailable=(locale:LanguageCode)=>composeCommercialReply({intent:'balance',locale,snapshot:null,expected:null,nowMs:0})!.text;
export function unavailableWhatsAppCredits(locale:LanguageCode,nowMs:number):CreditReply{return {text:unavailable(locale),validUntilMs:nowMs+10000};}
/** Both independent Hub scope discovery and current snapshot use the same
 * freshly exchanged user bearer. Hub remains the sole wallet authority. */
export async function readWhatsAppCredits(options:{hubOrigin:string;contextProvider:CanonicalContextProvider;fetchImpl?:typeof fetch;now?:()=>number},input:{question:Question;actorUid:string;organizationId:string;idToken:string;locale:LanguageCode}):Promise<CreditReply|null>{
 const now=options.now??Date.now;
 try{
  const origin=new URL(options.hubOrigin);
  if(!['https://www.millionsnest.com','https://millionsnest.com'].includes(origin.origin)||origin.pathname!=='/'||origin.username||origin.password||origin.search||origin.hash)return null;
  const identity=await options.contextProvider.resolve({authToken:input.idToken,requestedOrganizationId:input.organizationId});
  if(identity.status!=='resolved'||identity.context.actorUid!==input.actorUid||identity.context.organizationId!==input.organizationId)return null;
  if(!Object.hasOwn(organizationUsageAppNames,input.question.appId)||!['balance','usage'].includes(input.question.intent))return null;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
  try{
   const fetchFn:typeof fetch=async(path,init)=>{
    const endpoint=path==='/api/core/usage-scope'?'/api/ecosystem/connect/usage-scope':path==='/api/core/usage'?'/api/ecosystem/connect/usage':null;
    if(!endpoint)throw Error('USAGE_ROUTE_INVALID');
    return (options.fetchImpl??fetch)(new URL(endpoint,origin.origin).toString(),init);
   };
   const result=await loadSelectedConnectUsage({selection:{appId:input.question.appId,holder:{kind:'organization',ref:input.organizationId}},getIdToken:async()=>input.idToken,fetchFn},controller.signal,now);
   if(now()>=result.validUntilMs)return null;
   const copy=composeCommercialReply({intent:input.question.intent,locale:input.locale,snapshot:result.snapshot,expected:result.scope,nowMs:now()});
   if(!copy)return null;
   return {text:organizationUsageAppNames[input.question.appId]+'\n\n'+copy.text,validUntilMs:result.validUntilMs};
  }finally{clearTimeout(timer);}
 }catch{return null;}
}
