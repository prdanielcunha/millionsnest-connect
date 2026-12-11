import type { ConnectMessageContentRecord } from '../inbox/messageContentStore';
import { createConversationIdFromChannelIdentity } from '../inbox/messageContentStore';
import type { ConnectThreadStore } from '../inbox/threadStore';
import { ConnectThreadCommandService } from '../inbox/threadService';
import type { ConnectMessageContentStore } from '../inbox/messageContentStore';
import type { WhatsAppConnectionRegistry } from '../channels/whatsappConnectionRegistry';
import type { WhatsAppAssistReplyService } from '../inbox/whatsappAssistReplyService';
import type { SupportLocale } from './supportIntake';
import { createHash } from 'node:crypto';

export const SESSION_IDLE_MS=12*60*60_000;
export const closeLabels={'pt-BR':'Encerrar conversa','en-US':'End conversation','es-ES':'Cerrar conversación'} as const;
export const closeCopy={
  'pt-BR':{manual:'Conversa encerrada. Obrigado pelo contato! Quando precisar, é só enviar uma nova mensagem. Estaremos por aqui.',idle:'Encerramos esta conversa automática após 12 horas sem interação. Quando precisar, basta enviar uma nova mensagem. Estaremos por aqui.',pending:'Seu atendimento está registrado para nossa equipe. Você pode aguardar ou escrever “Encerrar” para fechar esta conversa e iniciar outra depois. Isso não cancela pedidos ou pagamentos.'},
  'en-US':{manual:'Conversation closed. Thank you for reaching out! Send a new message whenever you need us.',idle:'We closed this automated conversation after 12 hours of inactivity. Send a new message whenever you need us.',pending:'Your request is recorded for our team. You can wait or type “End conversation” to close this chat and start another later. This does not cancel orders or payments.'},
  'es-ES':{manual:'Conversación cerrada. ¡Gracias por contactarnos! Envíanos un nuevo mensaje cuando lo necesites.',idle:'Cerramos esta conversación automática tras 12 horas sin interacción. Envíanos un nuevo mensaje cuando lo necesites.',pending:'Tu solicitud está registrada para nuestro equipo. Puedes esperar o escribir “Cerrar conversación” para cerrar este chat y comenzar otro después. Esto no cancela pedidos ni pagos.'},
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
/** Same private canonical conversation and dispatch reservation; no new storage or timer. */
export class WhatsAppIdleSessionSweep {
  constructor(private readonly options:{registry:WhatsAppConnectionRegistry;threads:ConnectThreadStore;messages:ConnectMessageContentStore;replies:Pick<WhatsAppAssistReplyService,'send'>;now?:()=>Date}){}
  async run(limit:number){
    const binding=this.options.registry.singleActiveBinding();
    let scanned=0,closed=0,failed=0;
    if(!binding)return {scanned,closed,failed};
    const now=(this.options.now??(()=>new Date()))();
    const commands=new ConnectThreadCommandService(this.options.threads,()=>now);
    // Bound the actual storage query to the due interval, oldest first.
    const query={organizationId:binding.organizationId,after:new Date(+now-24*3600_000).toISOString(),before:new Date(+now-SESSION_IDLE_MS).toISOString(),limit:100};
    if(!this.options.threads.listDueByOrganization)throw new Error('INBOX_DUE_QUERY_UNAVAILABLE');
    const threads=await this.options.threads.listDueByOrganization(query);
    for(const thread of threads){
      if(closed+failed>=Math.min(limit,10))break;
      const age=+now-Date.parse(thread.updatedAt);
      if(thread.organizationId!==binding.organizationId||thread.assignedTo||['resolved','archived'].includes(thread.status)||thread.supportContext?.source==='website'||thread.supportContext?.topic==='sales'||thread.mode==='human'&&thread.supportContext?.product!=='lumevia'||
        !Number.isFinite(age)||age<SESSION_IDLE_MS||age>=24*3600_000)continue;
      scanned++;
      try{
        const scope={organizationId:thread.organizationId,conversationId:thread.conversationId};
        const history=[...await this.options.messages.listConversation({...scope,limit:20})].reverse();
        const inbound=history.find(x=>x.direction==='inbound');
        const outbound=history.find(x=>x.direction==='outbound');
        if(!inbound||!outbound||!isSessionMenu(outbound)||inbound.channel!=='whatsapp'||outbound.channel!=='whatsapp'||
          inbound.organizationId!==scope.organizationId||outbound.organizationId!==scope.organizationId||
          inbound.conversationId!==scope.conversationId||outbound.conversationId!==scope.conversationId||
          inbound.recipientRef!==binding.phoneNumberId||outbound.senderRef!==binding.phoneNumberId||outbound.recipientRef!==inbound.senderRef||
          createConversationIdFromChannelIdentity({...scope,channel:'whatsapp',connectionRef:binding.connectionRef,channelUserId:inbound.senderRef})!==scope.conversationId||
          inbound.evidenceRef!==thread.lastEvidenceRef)continue;
        const idle=+now-Math.max(Date.parse(inbound.occurredAt),Date.parse(outbound.occurredAt));
        const serviceAge=+now-Date.parse(inbound.occurredAt);
        if(!Number.isFinite(idle)||idle<SESSION_IDLE_MS||serviceAge>=24*3600_000||serviceAge<0)continue;
        const requestId='idle-session-'+createHash('sha256').update(scope.organizationId+'\n'+scope.conversationId+'\n'+inbound.providerMessageId).digest('hex').slice(0,40);
        const result=await commands.closeAutomatedSession({...scope,requestId,evidenceRef:inbound.evidenceRef,occurredAt:now,reasonCode:'automated_session_idle',expectedVersion:thread.sourceEventCount});
        if(!result)continue;
        const fresh=await this.options.threads.load(scope);
        if(!fresh?.automatedSessionClosedAt||fresh.lastEventId!==result.lastEventId)continue;
        await this.options.replies.send({...scope,requestId,phoneNumberId:binding.phoneNumberId,recipientPhone:inbound.senderRef,text:closeCopy[sessionLocale(outbound.body??'')].idle});
        closed++;
      }catch{failed++;}
    }
    return {scanned,closed,failed};
  }
}
