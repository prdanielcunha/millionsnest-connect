import {timingSafeEqual} from 'node:crypto';
import type express from 'express';
import {createConversationIdFromChannelIdentity,createMessageEvidenceRef,createProviderMessageIndexId,type ConnectMessageContentStore} from '../inbox/messageContentStore';
import {ConnectThreadCommandService} from '../inbox/threadService';
import type {ConnectThreadStore} from '../inbox/threadStore';

export type TelegramConfig={botId:string;organizationId:string;webhookSecret:string};
const positive=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[1-9][0-9]{0,15}$/.test(v)&&Number.isSafeInteger(Number(v));
const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
export function readTelegramConfig(env:NodeJS.ProcessEnv):TelegramConfig|null{
 if(env.CONNECT_TELEGRAM_ENABLED!=='true'||env.CONNECT_HOMOLOGATION_READ_ONLY==='true')return null;
 const botId=env.CONNECT_TELEGRAM_BOT_ID?.trim()??'',organizationId=env.CONNECT_TELEGRAM_ORGANIZATION_ID?.trim()??'',webhookSecret=env.CONNECT_TELEGRAM_WEBHOOK_SECRET?.trim()??'';
 if(!id(botId)||!/^[A-Za-z0-9_-]{1,180}$/.test(organizationId)||!/^[A-Za-z0-9_-]{32,256}$/.test(webhookSecret))return null;
 return {botId,organizationId,webhookSecret};
}
// Telegram message_id is scoped to a chat, not globally unique.
export function telegramProviderId(botId:string,chatId:string,messageId:number):string{
 if(!id(botId)||!id(chatId)||!positive(messageId))throw Error('TELEGRAM_MESSAGE_ID_INVALID');
 return botId+':'+chatId+':'+messageId;
}
export function createTelegramWebhook(config:TelegramConfig,messages:Pick<ConnectMessageContentStore,'put'>,store:ConnectThreadStore):express.RequestHandler{
 const threads=new ConnectThreadCommandService(store);
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  const provided=Buffer.from(req.get('X-Telegram-Bot-Api-Secret-Token')??''),expected=Buffer.from(config.webhookSecret);
  if(provided.length!==expected.length||!timingSafeEqual(provided,expected)){res.sendStatus(403);return;}
  if(!Buffer.isBuffer(req.body)){res.sendStatus(400);return;}
  let update:Record<string,unknown>;
  try{update=obj(JSON.parse(req.body.toString('utf8')));}catch{res.sendStatus(400);return;}
  const m=obj(update.message),chat=obj(m.chat),sender=obj(m.from),now=Date.now();
  // Only ordinary direct user-to-bot messages. No groups, business chats,
  // callbacks, edits, bot echoes, forum topics or service events.
  if(!positive(update.update_id)||chat.type!=='private'||!positive(chat.id)||sender.id!==chat.id||
   sender.is_bot!==false||String(chat.id)===config.botId||m.sender_chat||m.business_connection_id||m.message_thread_id||
   m.is_topic_message||m.direct_messages_topic||!positive(m.message_id)||!positive(m.date)||m.date*1000>now+60000){res.sendStatus(204);return;}
  const text=typeof m.text==='string'?m.text.trim():typeof m.caption==='string'?m.caption.trim():'';
  const media=['photo','video','voice','audio','document','sticker','animation','video_note','location','contact'].some(k=>Object.hasOwn(m,k));
  if(!text&&!media){res.sendStatus(204);return;}
  try{
   const senderRef=String(chat.id),providerMessageId=telegramProviderId(config.botId,senderRef,m.message_id);
   const scope={organizationId:config.organizationId,conversationId:createConversationIdFromChannelIdentity({organizationId:config.organizationId,channel:'telegram',connectionRef:config.botId,channelUserId:senderRef})};
   const messageId=createProviderMessageIndexId('telegram',providerMessageId),evidenceRef=createMessageEvidenceRef('telegram',providerMessageId);
   const {record}=await messages.put({...scope,schemaVersion:1,messageId,channel:'telegram',direction:'inbound',providerMessageId,senderRef,recipientRef:config.botId,messageType:media?'attachment':'text',body:text||undefined,occurredAt:new Date(m.date*1000).toISOString(),recordedAt:new Date(now).toISOString(),deliveryStatus:'received',evidenceRef});
   if(record.organizationId!==scope.organizationId||record.conversationId!==scope.conversationId||record.channel!=='telegram'||record.direction!=='inbound'||record.senderRef!==senderRef||record.recipientRef!==config.botId||record.providerMessageId!==providerMessageId)throw Error('TELEGRAM_SCOPE_MISMATCH');
   let thread=await threads.getThread(scope);
   const command={...scope,evidenceRef,occurredAt:new Date(Math.max(Date.parse(record.recordedAt),thread?Date.parse(thread.updatedAt)+1:0))};
   if(!thread)thread=(await threads.open({...command,requestId:'tg-00-'+messageId,channel:'telegram'})).projection;
   if(thread.status==='archived'){res.sendStatus(204);return;}
   if(thread.status==='resolved'){
    if((await store.readEvents(scope)).some(e=>e.evidenceRef===evidenceRef)){res.sendStatus(204);return;}
    await threads.reopen({...command,requestId:'tg-01-'+messageId,reasonCode:'telegram_new_message'});
   }
   const received=await threads.recordPersonReply({...command,requestId:'tg-10-'+messageId});
   if(!received.projection.assignedTo&&!['archived','resolved'].includes(received.projection.status))await threads.requestHumanReview({...command,requestId:'tg-15-'+messageId,reasonCode:'telegram_received'});
   res.sendStatus(204);
  }catch{res.sendStatus(503);}
 };
}
export type TelegramReplyChannel={botId:string;organizationId:string;sendText(input:{recipientId:string;text:string}):Promise<{providerMessageId:string}>};
export function createTelegramReplyChannel(env:NodeJS.ProcessEnv,fetchImpl:typeof fetch=fetch):TelegramReplyChannel|undefined{
 const c=readTelegramConfig(env),token=env.CONNECT_TELEGRAM_BOT_TOKEN?.trim()??'';
 if(!c||env.CONNECT_TELEGRAM_REPLY_ENABLED!=='true'||!new RegExp('^'+c.botId+':[A-Za-z0-9_-]{20,160}$').test(token))return undefined;
 return {botId:c.botId,organizationId:c.organizationId,async sendText({recipientId,text}){
  if(!id(recipientId)||recipientId===c.botId)throw Error('TELEGRAM_RECIPIENT_CONTEXT_MISSING');
  if(!text.trim()||text.length>4096||text.includes(String.fromCharCode(0)))throw Error('TELEGRAM_REPLY_TEXT_INVALID');
  // Bot API token is part of the provider URL; never propagate fetch errors,
  // provider bodies or URL strings to the caller or logs.
  try{
   const r=await fetchImpl('https://api.telegram.org/bot'+token+'/sendMessage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:Number(recipientId),text,link_preview_options:{is_disabled:true}}),redirect:'error',signal:AbortSignal.timeout(8000)});
   if(!r.ok)throw Error('TELEGRAM_PROVIDER_UNCONFIRMED');
   const raw=await r.text();if(raw.length>65536)throw Error('TELEGRAM_PROVIDER_UNCONFIRMED');
   const v=obj(JSON.parse(raw)),result=obj(v.result);
   if(v.ok!==true||obj(result.chat).id!==Number(recipientId)||!positive(result.message_id))throw Error('TELEGRAM_PROVIDER_UNCONFIRMED');
   return {providerMessageId:telegramProviderId(c.botId,recipientId,result.message_id)};
  }catch{throw Error('TELEGRAM_PROVIDER_UNCONFIRMED');}
 }};
}
