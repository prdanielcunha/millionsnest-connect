// Dev-only browser fixture. Never uses production credentials or customer data.
import React from 'react';
import {createRoot} from 'react-dom/client';
import {Shell} from '../src/components/layout/Shell';
import {LiveInboxPage} from '../src/features/inbox/LiveInboxPage';
import {LiveInboxClient,type LiveInboxConversation,type LiveInboxMessage} from '../src/core/client/liveInboxClient';
import {ConnectPushClient} from '../src/core/client/connectPushClient';
import type {LiveConnectSession} from '../src/core/client/liveConnectSession';
import '../src/index.css';
import '../src/connect-light.css';
const org={id:'fixture-org',name:'Organização de teste'};
const context={mode:'LIVE_CORE',user:{uid:'fixture-user',name:'Operador de teste',systemRole:'ceo',capabilities:[]},activeOrganization:org,availableOrganizations:[org],memberships:[],appAccess:[]} as unknown as LiveConnectSession['context'];
const session={idToken:'fixture-not-a-real-token',expectedOrganizationId:org.id,entrySource:'direct',organizationSelectionRequired:false,context,selectOrganization:async()=>{throw Error('fixture only')},sendMessage:async()=>{throw Error('no sending in fixture')}} as LiveConnectSession;
const thread:LiveInboxConversation={schemaVersion:1,organizationId:org.id,conversationId:'fixture-thread',contact:{displayName:'Contato de teste',source:'whatsapp_profile'},status:'in_progress',mode:'human',automationPaused:true,assignedTo:{type:'user',ref:'fixture-user'},openedAt:'2026-12-12T12:00:00Z',updatedAt:'2026-12-13T12:00:00Z',lastEventId:'fixture-last',sourceEventCount:41,lastEvidenceRef:'fixture-evidence',supportContext:{product:'lumevia',source:'whatsapp',topic:'sales'}};
const message=(n:number):LiveInboxMessage=>({messageId:'fixture-'+n,channel:'whatsapp',direction:n%2?'inbound':'outbound',messageType:'text',body:'Mensagem de teste '+n+' · Histórico de conversa para medir espaço e rolagem.',occurredAt:new Date(Date.UTC(2026,11,13,12,n+5)).toISOString(),deliveryStatus:n%2?'received':'delivered',deliveryUpdatedAt:null});
const messages=Array.from({length:40},(_,i)=>message(i+1));
if(new URLSearchParams(location.search).has('unsupported')){
 messages.push({...message(41),messageType:'unknown',body:undefined,contentIssue:{code:131051}});
}
if(new URLSearchParams(location.search).has('attachments')){
 messages.push({...message(41),messageType:'image',attachment:{filename:'foto-fixture.png'},body:'Foto de teste'});
 messages.push({...message(42),messageType:'document',attachment:{filename:'documento-fixture.pdf'},body:'Documento de teste'});
}
LiveInboxClient.prototype.downloadAttachment=async(_thread,id)=>{
 if(id==='fixture-41'){
  const canvas=document.createElement('canvas');canvas.width=32;canvas.height=24;
  const ctx=canvas.getContext('2d')!;ctx.fillStyle='#2463a0';ctx.fillRect(0,0,32,24);
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('fixture image encoding')),'image/png'));
  return {blob,filename:'foto-fixture.png'};
 }
 if(id==='fixture-42')return {blob:new Blob(['%PDF-1.4\n% fixture only\n%%EOF'],{type:'application/pdf'}),filename:'documento-fixture.pdf'};
 throw Error('fixture attachment not found');
};
LiveInboxClient.prototype.getReadiness=async()=>({organizationId:org.id,authoritySource:'fixture',state:'available',durableInboxEnabled:true,storageState:'read_write_confirmed',foundations:[{id:'message_content_store',status:'ready'},{id:'human_reply',status:'ready'}],blockers:[]});
LiveInboxClient.prototype.listConversationsPage=async()=>({conversations:[thread],nextCursor:null,canSupervise:false});
LiveInboxClient.prototype.listConversations=async()=>[thread];
LiveInboxClient.prototype.listOperators=async()=>[];
LiveInboxClient.prototype.listMessages=async()=>messages.slice(-1);
LiveInboxClient.prototype.listMessagesPage=async(_id,_limit,cursor)=>({messages:cursor?[message(-2),message(-1),message(0)]:messages,olderCursor:cursor?null:'fixture-older'});
ConnectPushClient.prototype.unread=async()=>({});
ConnectPushClient.prototype.markRead=async()=>{};
createRoot(document.getElementById('root')!).render(<Shell context={context} currentLang="pt-BR" onChangeLang={()=>{}} onSelectOrg={()=>{}} activeRoute="inbox" onNavigate={()=>{}} isLive experienceProfile="ceo"><LiveInboxPage session={session} currentLang="pt-BR"/></Shell>);
