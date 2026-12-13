import type { ConnectMessageContentRecord } from '../inbox/messageContentStore';
import { createConversationIdFromChannelIdentity } from '../inbox/messageContentStore';
import type { ConnectThreadStore } from '../inbox/threadStore';
import { ConnectThreadCommandService } from '../inbox/threadService';
import type { ConnectMessageContentStore } from '../inbox/messageContentStore';
import type { WhatsAppConnectionRegistry } from '../channels/whatsappConnectionRegistry';
import type { WhatsAppAssistReplyService } from '../inbox/whatsappAssistReplyService';
import type { SupportLocale } from './supportIntake';
import { createHash } from 'node:crypto';
import {encodeInboxPageCursor,decodeInboxPageCursor} from '../inbox/inboxThreadPagination';

import {HUMAN_IDLE_MS,humanIdleWeekdayCutoff} from '../inbox/humanIdleWeekdayPolicy';

export const SESSION_IDLE_MS=HUMAN_IDLE_MS;
export const closeLabels={'pt-BR':'Encerrar conversa','en-US':'End conversation','es-ES':'Cerrar conversación'} as const;
export const closeCopy={
  'pt-BR':{manual:'Conversa encerrada. Obrigado pelo contato! Quando precisar, é só enviar uma nova mensagem. Estaremos por aqui.',idle:'Encerramos esta conversa automática após 24 horas sem interação. Quando precisar, basta enviar uma nova mensagem. Estaremos por aqui.',pending:'Seu atendimento está registrado para nossa equipe. Você pode aguardar ou escrever “Encerrar” para fechar esta conversa e iniciar outra depois. Isso não cancela pedidos ou pagamentos.'},
  'en-US':{manual:'Conversation closed. Thank you for reaching out! Send a new message whenever you need us.',idle:'We closed this automated conversation after 24 hours of inactivity. Send a new message whenever you need us.',pending:'Your request is recorded for our team. You can wait or type “End conversation” to close this chat and start another later. This does not cancel orders or payments.'},
  'es-ES':{manual:'Conversación cerrada. ¡Gracias por contactarnos! Envíanos un nuevo mensaje cuando lo necesites.',idle:'Cerramos esta conversación automática tras 24 horas sin interacción. Envíanos un nuevo mensaje cuando lo necesites.',pending:'Tu solicitud está registrada para nuestro equipo. Puedes esperar o escribir “Cerrar conversación” para cerrar este chat y comenzar otro después. Esto no cancela pedidos ni pagos.'},
} as const;
export function isCloseCommand(text:string){
  const clean=text.normalize('NFD').replace(/\p{Mark}/gu,'').toLowerCase().trim().replace(/[.!?;,]+$/g,'').trim().replace(/\s+/g,' ');
  return /^(?:(?:quero |gostaria de |pode |por favor,? )?(?:encerrar|finalizar|terminar|fechar)(?: (?:a |o |esta |este )?(?:conversa|atendimento|chat|sessao))?|sair(?: (?:da conversa|do atendimento|do chat))?|fim|tchau|ate logo|ate mais|(?:please )?(?:end|close|finish)(?: (?:the )?(?:conversation|chat|session))?|bye|goodbye|cerrar(?: (?:la )?(?:conversacion|sesion|chat))?|finalizar(?: (?:la )?(?:conversacion|sesion))?|salir|adios|hasta luego)(?:,? por favor)?$/.test(clean);
}
export function sessionLocale(text:string):SupportLocale{
  if(/End conversation|Talk to an agent/i.test(text))return 'en-US';
  if(/Cerrar conversación|Hablar con un agente/i.test(text))return 'es-ES';
  return 'pt-BR';
}
export function closeMenuNumber(body:string):string|undefined{
  return /(?:^|\n)\*?(\d{1,2})\*?(?:\.| ·)\s*(?:Encerrar conversa|End conversation|Cerrar conversación)\s*(?:\n|$)/.exec(body)?.[1];
}
export function isSessionMenu(message:ConnectMessageContentRecord){
  return message.direction==='outbound'&&['sent','delivered','read'].includes(message.deliveryStatus)&&
    /^(?:cn-menu:cn-|ms-menu:ms-|lum-menu:home$)/.test(message.messageType)&&(Boolean(closeMenuNumber(message.body??''))||/^cn-menu:cn-[a-f0-9]{32}-(?:pt|en|es)-v2$/.test(message.messageType));
}
export function matchesCloseSelection(parent:ConnectMessageContentRecord,value:string,interactive:boolean,parentId?:string){
  if(!isSessionMenu(parent)||!closeMenuNumber(parent.body??''))return false;
  if(!interactive)return value.trim().replace(/[.)]$/,'')===closeMenuNumber(parent.body??'');
  if(parentId!==parent.providerMessageId)return false;
  const type=parent.messageType;
  if(type.startsWith('cn-menu:'))return value==='cn:'+type.slice('cn-menu:cn-'.length, 'cn-menu:cn-'.length+32)+':close';
  if(type.startsWith('ms-menu:'))return value==='ms:'+type.slice('ms-menu:ms-'.length)+':close';
  return type==='lum-menu:home'&&value==='lum:home:close';
}
export type IdleSweepCheckpoint = {cursor:string|null;version:string|null};
export interface IdleSweepCheckpointStore {
  readIdleSweepCheckpoint(organizationId:string):Promise<IdleSweepCheckpoint>;
  writeIdleSweepCheckpoint(organizationId:string,previous:IdleSweepCheckpoint,cursor:string|null,now:Date):Promise<void>;
}

/** Only a confirmed human reply starts the inactivity clock. Never send an
 * automatic WhatsApp message outside the customer service window. */
export class WhatsAppIdleSessionSweep {
  constructor(private readonly options:{registry:WhatsAppConnectionRegistry;threads:ConnectThreadStore;messages:ConnectMessageContentStore;replies:Pick<WhatsAppAssistReplyService,'send'>;checkpoint?:IdleSweepCheckpointStore;now?:()=>Date}){}
  async run(limit:number){
    const binding=this.options.registry.singleActiveBinding();
    let scanned=0,closed=0,failed=0;
    if(!binding)return {scanned,closed,failed};
    const now=(this.options.now??(()=>new Date()))();
    const cutoff=humanIdleWeekdayCutoff(+now);
    if(cutoff===null)return {scanned,closed,failed}; // Saturday/Sunday: no auto-close or cursor advance
    const commands=new ConnectThreadCommandService(this.options.threads,()=>now);
    if(!this.options.threads.listDueByOrganization)throw new Error('INBOX_DUE_QUERY_UNAVAILABLE');
    const organizationId=binding.organizationId, before=new Date(+now-SESSION_IDLE_MS).toISOString();
    const previous=await this.options.checkpoint?.readIdleSweepCheckpoint(organizationId)??{cursor:null,version:null};
    if(previous.cursor)decodeInboxPageCursor(previous.cursor,organizationId);
    // Durable round-robin over every due snapshot, including old ones. Bounded reads and closures.
    const threads=await this.options.threads.listDueByOrganization({organizationId,after:'1970-01-01T00:00:00.000Z',before,limit:100,...(previous.cursor?{cursor:previous.cursor}:{})});
    let visited=0,lastCursor:string|null=null;
    for(const thread of threads){
      if(closed+failed>=Math.min(limit,10))break;
      visited++;lastCursor=encodeInboxPageCursor({organizationId,updatedAt:thread.updatedAt,conversationId:thread.conversationId});
      if(thread.organizationId!==binding.organizationId||thread.status!=='waiting_person'||thread.mode!=='human')continue;
      scanned++;
      try{
        const scope={organizationId:thread.organizationId,conversationId:thread.conversationId};
        const history=[...await this.options.messages.listConversation({...scope,limit:100})].reverse().filter(x=>x.messageType!=='reaction');
        const inbound=history.find(x=>x.direction==='inbound');
        const outbound=history.find(x=>x.direction==='outbound');
        if(!inbound||!outbound||!['sent','delivered','read'].includes(outbound.deliveryStatus)||
          inbound.channel!=='whatsapp'||outbound.channel!=='whatsapp'||
          inbound.organizationId!==scope.organizationId||outbound.organizationId!==scope.organizationId||
          inbound.conversationId!==scope.conversationId||outbound.conversationId!==scope.conversationId||
          inbound.recipientRef!==binding.phoneNumberId||outbound.senderRef!==binding.phoneNumberId||outbound.recipientRef!==inbound.senderRef||
          createConversationIdFromChannelIdentity({...scope,channel:'whatsapp',connectionRef:binding.connectionRef,channelUserId:inbound.senderRef})!==scope.conversationId)continue;
        const replyAt=Date.parse(outbound.occurredAt),inboundAt=Date.parse(inbound.occurredAt);
        if(!Number.isFinite(replyAt)||!Number.isFinite(inboundAt)||replyAt<=inboundAt||replyAt>cutoff)continue;
        const requestId='human-idle-'+createHash('sha256').update(scope.organizationId+'\n'+scope.conversationId+'\n'+outbound.providerMessageId).digest('hex').slice(0,40);
        const result=await commands.closeHumanIdleSession({...scope,requestId,evidenceRef:outbound.evidenceRef,occurredAt:now,expectedVersion:thread.sourceEventCount});
        if(result)closed++;
      }catch{failed++;}
    }
    const nextCursor=visited<threads.length||threads.length===100?lastCursor??previous.cursor:null;
    await this.options.checkpoint?.writeIdleSweepCheckpoint(organizationId,previous,nextCursor,now);
    return {scanned,closed,failed};
  }
}
