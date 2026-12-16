import { projectUsageView, type UsageSnapshot } from '../client/connectUsageViewModel';
import type { LanguageCode } from '../../types';
export type CommercialIntent = 'balance'|'usage'|'packages'|'topup'|'clarify'|'unrelated';
const typos:Record<string,string>={ql:'qual',qal:'qual',qnt:'quanto',qto:'quanto',qtas:'quantas',qts:'quantos',sado:'saldo',saldoo:'saldo',credto:'credito',credtos:'creditos',credt:'credito',msg:'mensagem',msgs:'mensagens',recaga:'recarga',recagrr:'recarga',pacotees:'pacotes',consumo:'consumo'};
/** Classification only: no checkout, permission, scope selection or dispatch.
 * Explicit Connect context avoids interpreting a bank/church balance as credits. */
export function classifyCommercialQuestion(text:string,context:'connect_usage'|'other'|'unknown'):CommercialIntent{
 if(typeof text!=='string'||text.length>512)return 'unrelated';
 const q=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').trim().split(/\s+/).map(w=>Object.hasOwn(typos,w)?typos[w]:w).join(' ');
 const commercial=/\b(?:connect|creditos? (?:do|de) connect|whatsapp (?:credits|messages)|mensagens (?:do|de) whatsapp)\b/.test(q);
 if(context!=='connect_usage'&&!commercial)return 'unrelated';
 if(/\b(?:banco|bancario|bancaria|conta bancaria|extrato|pix|dizimo|tesouraria|bank|banking|bancario|transferir|transfer|estorno|refund|cancelar|cancel)\b/.test(q))return 'clarify';
 const buy=/\b(?:recarg[ae]r?|recarregar|comprar|adquirir|top up|recharge|buy|recargar|compra)\b/.test(q);
 const pkg=/\b(?:pacotes?|planos?|precos?|packages?|plans?|pricing|paquetes?|precios?)\b/.test(q);
 const usage=/\b(?:consumo|consumid[oa]s?|utilizad[oa]s?|gastei|usei|usage|used|spent|consumidos|utilizados)\b/.test(q);
 const balance=/\b(?:saldo|creditos?|restam|sobram|disponive[il]+s?|balance|remaining|credits|disponibles|quedan|mensagens|messages|mensajes|relatorios|reports|informes)\b/.test(q);
 if(buy)return 'topup';
 if(pkg)return 'packages';
 if(usage&&balance)return 'clarify';
 if(usage)return 'usage';
 if(balance)return 'balance';
 return 'clarify';
}
const copy={
 'pt-BR':{balance:'Créditos disponíveis do Connect',usage:'Consumo dos lotes atuais do Connect',unavailable:'Não consegui consultar seus créditos agora. Tente novamente pelo Meu Connect.',packages:'Os pacotes e recargas ainda não estão disponíveis para contratação.',clarify:'Você quer consultar os créditos do Connect, o consumo ou os pacotes?',messages:'Mensagens',voiceReplies:'Respostas em áudio',sttSeconds:'Transcrição (segundos)',images:'Imagens',pdfPages:'Páginas de PDF',reports:'Relatórios'},
 'en-US':{balance:'Available Connect credits',usage:'Usage of current Connect lots',unavailable:'I could not check your credits. Please try again in My Connect.',packages:'Packages and top-ups are not available for purchase yet.',clarify:'Would you like to check Connect credits, usage or packages?',messages:'Messages',voiceReplies:'Voice replies',sttSeconds:'Transcription (seconds)',images:'Images',pdfPages:'PDF pages',reports:'Reports'},
 'es-ES':{balance:'Créditos disponibles de Connect',usage:'Consumo de los lotes actuales de Connect',unavailable:'No pude consultar tus créditos. Inténtalo nuevamente en Mi Connect.',packages:'Los paquetes y recargas todavía no están disponibles para contratar.',clarify:'¿Quieres consultar los créditos de Connect, el consumo o los paquetes?',messages:'Mensajes',voiceReplies:'Respuestas de voz',sttSeconds:'Transcripción (segundos)',images:'Imágenes',pdfPages:'Páginas PDF',reports:'Informes'}
} satisfies Record<LanguageCode,Record<string,string>>;
/** Uses the same authorized, fresh projection as the UI. Cannot send or buy. */
export function composeCommercialReply(input:{intent:CommercialIntent;locale:LanguageCode;snapshot:UsageSnapshot|null;expected:UsageSnapshot['scope']|null;nowMs:number}):{text:string;dispatchAllowed:false}|null{
 const t=copy[input.locale];const reply=(text:string)=>({text,dispatchAllowed:false as const});
 if(input.intent==='unrelated')return null;
 if(input.intent==='packages'||input.intent==='topup')return reply(t.packages);
 if(input.intent==='clarify')return reply(t.clarify);
 const view=input.expected?projectUsageView(input.snapshot,input.expected,input.nowMs):{kind:'unavailable' as const};
 if(view.kind!=='ready')return reply(t.unavailable);
 const used=input.intent==='usage';
 return reply([used?t.usage:t.balance,...view.meters.map(m=>t[m.id]+': '+(used?m.consumed:m.available).toLocaleString(input.locale))].join('\n'));
}

/** Explicit in-app commercial surface. Product selection is never inferred
 * from text. If a different app is named, request a selector change instead.
 * Only the selected app's freshly authorized snapshot may be rendered. */
export function classifySelectedCommercialQuestion(text:string,appId:string):CommercialIntent {
 if(typeof text!=='string'||text.length>512||!text.trim())return 'unrelated';
 const normalized=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ');
 const apps=['musicscale','nestfinance','nestbalance','nestlocal','nestjourney','nestlive','lumevia'];
 if(!apps.includes(appId))return 'unrelated';
 const compact=normalized.replace(/\s+/g,'');
 if(apps.some(app=>app!==appId&&compact.includes(app)))return 'clarify';
 // An explicit financial-domain question is not a request for Connect credits.
 if(/\b(?:banco|bancario|bancaria|bank|banking|extrato|dizimo|tesouraria|conta|lar|household)\b/.test(normalized)&&
    !/\b(?:connect|whatsapp|creditos?|credits|mensagens|messages|mensajes)\b/.test(normalized))return 'clarify';
 return classifyCommercialQuestion(text,'connect_usage');
}
