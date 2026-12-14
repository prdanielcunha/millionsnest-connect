import assert from 'node:assert/strict';
import { prepareInboxReplyAttempt, timelineDayKey, timelineDayLabel } from '../features/inbox/liveInboxPresentation';

let generations = 0;
const createId = () => `request-${++generations}`;
const first = prepareInboxReplyAttempt(null, 'org-a:conversation-1', ' Olá! ', createId);
assert.equal(first.text, 'Olá!');
assert.equal(first.requestId, 'request-1');

// A timeout or connection drop cannot cause a fresh provider dispatch ID.
const afterTimeout = prepareInboxReplyAttempt(first, 'org-a:conversation-1', 'Olá!', createId);
assert.equal(afterTimeout.requestId, first.requestId);
assert.equal(generations, 1);

// Changing the message, conversation or organization is a new send intent.
const changedText = prepareInboxReplyAttempt(first, 'org-a:conversation-1', 'Outro texto', createId);
assert.notEqual(changedText.requestId, first.requestId);
const changedConversation = prepareInboxReplyAttempt(first, 'org-a:conversation-2', 'Olá!', createId);
assert.notEqual(changedConversation.requestId, first.requestId);
const changedOrganization = prepareInboxReplyAttempt(first, 'org-b:conversation-1', 'Olá!', createId);
assert.notEqual(changedOrganization.requestId, first.requestId);
assert.throws(() => prepareInboxReplyAttempt(null, 'org-a:conversation-1', '   ', createId), /INBOX_REPLY_DRAFT_REQUIRED/);

// The Inbox must never label a September message as "Today" in October.
const now = new Date('2026-10-08T12:00:00.000Z');
const yesterday = new Date('2026-10-07T12:00:00.000Z');
assert.equal(timelineDayLabel(now.toISOString(), 'pt-BR', 'Hoje', now), 'Hoje');
assert.notEqual(timelineDayLabel(yesterday.toISOString(), 'pt-BR', 'Hoje', now), 'Hoje');
assert.equal(timelineDayKey(now.toISOString(), 'pt-BR'), timelineDayKey(now.toISOString(), 'pt-BR'));
assert.notEqual(timelineDayKey(yesterday.toISOString(), 'pt-BR'), timelineDayKey(now.toISOString(), 'pt-BR'));
assert.equal(timelineDayLabel('invalid', 'pt-BR', 'Hoje', now), '—');
console.log('Live Inbox reply idempotency and calendar labels: passed');

import { LiveInboxClient } from '../core/client/liveInboxClient';
import type { LiveConnectSession } from '../core/client/liveConnectSession';
{
  const originalFetch=globalThis.fetch;
  let token='old',calls=0,forced=0;
  const session={idToken:'stale',expectedOrganizationId:'org-a',getIdToken:async(force=false)=>{if(force){forced++;token='fresh';}return token;}} as LiveConnectSession;
  try{
    globalThis.fetch=(async(_url,init)=>{
      calls++;
      const auth=new Headers(init?.headers).get('Authorization');
      if(auth==='Bearer old')return new Response(JSON.stringify({code:'IDENTITY_REQUIRED'}),{status:401});
      assert.equal(auth,'Bearer fresh');
      return new Response(JSON.stringify({messages:[],olderCursor:null}),{status:200});
    }) as typeof fetch;
    await new LiveInboxClient(session).listMessagesPage('conversation-1');
    assert.equal(calls,2);assert.equal(forced,1);
    token='old';calls=0;forced=0;
    await assert.rejects(new LiveInboxClient(session).sendReply({conversationId:'conversation-1',requestId:'request-1',text:'Olá'}),/IDENTITY_REQUIRED/);
    assert.equal(calls,1);assert.equal(forced,0,'never replay outgoing write');
  }finally{globalThis.fetch=originalFetch;}
}

const quoted=prepareInboxReplyAttempt(first,'org-a:conversation-1','Olá!',createId,'message-a');
assert.notEqual(quoted.requestId,first.requestId);assert.equal(prepareInboxReplyAttempt(quoted,'org-a:conversation-1','Olá!',createId,'message-a').requestId,quoted.requestId);

import { buildInboxSuggestionContext } from '../core/client/inboxSuggestionContext';
import type { LiveInboxMessage } from '../core/client/liveInboxClient';
{
  const messages:LiveInboxMessage[]=Array.from({length:25},(_,i)=>({messageId:'message-'+i,channel:'whatsapp',direction:'inbound',messageType:'text',body:'text '+i,occurredAt:'2026-12-12T00:00:00Z',deliveryStatus:'received',deliveryUpdatedAt:null}));
  const focused=buildInboxSuggestionContext(messages,'message-0');
  assert.equal(focused.messages.length,20);
  assert.equal(focused.selectedMessage?.body,'text 0');
  assert.equal(focused.messages[0].body,'text 0');
  assert.equal(focused.messages.at(-1)?.body,'text 24');
  assert.equal(focused.messages.some(message=>'messageId' in message),false);
  assert.equal(buildInboxSuggestionContext(messages).selectedMessage,undefined);
  assert.throws(()=>buildInboxSuggestionContext(messages,'foreign-message'),/INBOX_SUGGESTION_TARGET_UNAVAILABLE/);
}

import {knowledgeText,relevantInboxKnowledge} from '../core/knowledge/inboxKnowledge';
{
  assert.equal(knowledgeText('contato teste@example.com',500),'');
  assert.equal(knowledgeText('telefone 43999999999',500),'');
  assert.equal(knowledgeText('Convites personalizados',500),'Convites personalizados');
  const entry={id:'a',question:'Convites personalizados safari',answer:'Personalizamos o tema.',createdAt:'2026-12-01T00:00:00Z',validUntil:'2027-03-01T00:00:00Z'};
  assert.equal(relevantInboxKnowledge([entry],'Convites safari',Date.parse('2026-12-13')).length,1);
  assert.equal(relevantInboxKnowledge([entry],'Escala louvor',Date.parse('2026-12-13')).length,0);
  assert.equal(relevantInboxKnowledge([entry],'Convites safari',Date.parse('2027-04-01')).length,0);
}

import {createInboxKnowledgeHandler} from '../core/runtime/connectInboxKnowledgeHttpHandler';
{
  let writes=0,reads=0,sharedWrites=0,canonicalOrg='org-a',product='lumevia',manage=true,supervisor=true,grants:string[]=[];
  const handler=createInboxKnowledgeHandler({
    contextProvider:{resolve:async()=>({status:'resolved',context:{organizationId:canonicalOrg,actorUid:'operator',globalAccess:false,organizationRole:manage&&supervisor?'admin':'member',capabilities:[],permissions:manage&&!supervisor?['connect.inbox.manage',...grants]:[]}})} as any,
    threadStore:{load:async()=>({organizationId:'org-a',conversationId:'thread-a',supportContext:{product}})} as any,
    messageStore:{get:async(input:any)=>input.messageId==='out-a'?{organizationId:'org-a',conversationId:'thread-a',direction:'outbound',messageType:'text',body:'Resposta',deliveryStatus:'sent'}:null} as any,
    store:{list:async(scope)=>{reads++;assert.equal(scope.product,'lumevia');assert.equal(scope.organizationId,'org-a');return [];},approve:async(scope,input)=>{writes++;assert.equal(scope.product,'lumevia');return {id:'a',question:input.question,answer:input.answer,createdAt:'',validUntil:''};},revoke:async()=>{},listResources:async()=>[],addResource:async(scope,input)=>{sharedWrites++;assert.equal(scope.product,'lumevia');return {id:'a',createdAt:'',kind:input.kind,label:input.label,value:input.value};},removeResource:async()=>{sharedWrites++;}}
  });
  const request=async(method:string,body:any={},org='org-a')=>{let status=200;const res={setHeader:()=>{},status:(n:number)=>{status=n;return res;},json:()=>res};await handler({method,body,params:{conversationId:'thread-a'},query:{organizationId:org},headers:{authorization:'Bearer token'}} as any,res as any);return status;};
  assert.equal(await request('GET'),200);assert.equal(reads,1);
  const valid={organizationId:'org-a',action:'approve',reviewed:true,question:'Convites safari',answer:'Personalizamos o tema.',messageId:'out-a'};
  assert.equal(await request('POST',valid),201);assert.equal(writes,1);
  assert.equal(await request('POST',{...valid,reviewed:false}),400);
  assert.equal(await request('POST',{...valid,messageId:'foreign'}),400);
  assert.equal(await request('POST',{...valid,product:'musicscale'}),400);
  canonicalOrg='org-b';assert.equal(await request('POST',valid),403);canonicalOrg='org-a';
  manage=false;assert.equal(await request('GET'),403);manage=true;
  product='nestfinance';assert.equal(await request('POST',{...valid,autoReply:true}),400);assert.equal(writes,1);
  product='lumevia';const resource={organizationId:'org-a',action:'add_resource',kind:'macro',label:'Boas-vindas',value:'Obrigado pelo contato!',reviewed:true};
  supervisor=false;assert.equal(await request('POST',resource),403);assert.equal(sharedWrites,0);
  grants=['connect.inbox.queue.musicscale'];assert.equal(await request('GET'),404);grants=[];
  supervisor=true;assert.equal(await request('POST',{...resource,reviewed:false}),400);assert.equal(await request('POST',resource),201);assert.equal(sharedWrites,1);
}

import {INBOX_LONG_PRESS_MS,movedBeyondInboxPress} from '../features/inbox/inboxGesturePolicy';
assert.equal(INBOX_LONG_PRESS_MS,500);
assert.equal(movedBeyondInboxPress(3,4,0,0),false);
assert.equal(movedBeyondInboxPress(11,0,0,0),true);
assert.equal(movedBeyondInboxPress(8,8,0,0),true);

import {inboxReplyStyleInstruction} from '../core/client/inboxReplyStyle';
import {findInboxKnowledgeCandidates} from '../core/knowledge/inboxKnowledge';
{
 assert.match(inboxReplyStyleInstruction('polish'),/without adding or changing facts/);
 assert.match(inboxReplyStyleInstruction('warm'),/invented promises/);
 const msg=(messageId:string,direction:'inbound'|'outbound',body:string,replyToMessageId?:string):LiveInboxMessage=>({messageId,direction,body,replyToMessageId,channel:'whatsapp',messageType:'text',occurredAt:'2026-12-12T00:00:00Z',deliveryStatus:direction==='inbound'?'received':'sent',deliveryUpdatedAt:null});
 const q=msg('q','inbound','Vocês fazem convites personalizados?');
 const a=msg('a','outbound','Sim, personalizamos conforme o tema da comemoração.','q');
 const privateQ=msg('p','inbound','Meu telefone é 43999999999, pode ligar?');
 const privateA=msg('pa','outbound','Sim, vamos conversar sobre as opções de convite.');
 assert.deepEqual(findInboxKnowledgeCandidates([q,a,privateQ,privateA]).map(x=>x.sourceId),['a']);
 assert.equal(findInboxKnowledgeCandidates([q,{...a,replyToMessageId:'foreign'}]).length,0);
 assert.equal(findInboxKnowledgeCandidates([q,{...a,deliveryStatus:'failed'}]).length,0);
}

import {inboxAudioMime,inboxAudioPayload,INBOX_AUDIO_MAX_BYTES} from '../core/client/inboxAudioPayload';
{
 assert.equal(inboxAudioMime('audio/ogg; codecs=opus'),'audio/ogg');
 assert.equal(inboxAudioMime('audio/x-m4a'),'audio/mp4');
 assert.throws(()=>inboxAudioMime('video/mp4'),/INBOX_AUDIO_FORMAT_UNSUPPORTED/);
 assert.equal(INBOX_AUDIO_MAX_BYTES,10485760);
 const payload=await inboxAudioPayload(new Blob([new Uint8Array([1,2,3])],{type:'audio/ogg'}));
 assert.equal(payload.audioBase64,'AQID');
 await assert.rejects(inboxAudioPayload(new Blob([],{type:'audio/ogg'})),/INBOX_AUDIO_SIZE_UNSUPPORTED/);
 const audio:LiveInboxMessage={messageId:'audio-1',channel:'whatsapp',direction:'inbound',messageType:'audio',body:null,occurredAt:'2026-12-12T00:00:00Z',deliveryStatus:'received',deliveryUpdatedAt:null};
 const result=buildInboxSuggestionContext([audio],'audio-1',{'audio-1':'Quero um orçamento.'});
 assert.equal(result.selectedMessage?.audioTranscript,'Quero um orçamento.');
 assert.equal(result.messages.length,1);
}

import {safeAutomaticKnowledge,exactAutomaticKnowledge,inboxKnowledgeQuestionKey} from '../core/knowledge/inboxKnowledge';
{
 const question='É possível compartilhar o convite por mensagem?',answer='O convite digital pode ser compartilhado por mensagem.';
 const entry={id:'a',question,answer,autoReply:true,createdAt:'2026-12-01T00:00:00Z',validUntil:'2027-03-01T00:00:00Z'};
 const time=Date.parse('2026-12-13');
 assert.equal(safeAutomaticKnowledge(question,answer),true);
 assert.equal(inboxKnowledgeQuestionKey('É possível?'),'e possivel');
 assert.equal(exactAutomaticKnowledge([entry],question,time)?.id,'a');
 assert.equal(exactAutomaticKnowledge([{...entry,autoReply:false}],question,time),null);
 assert.equal(exactAutomaticKnowledge([entry,{...entry,id:'b'}],question,time),null);
 assert.equal(exactAutomaticKnowledge([entry],question,Date.parse('2027-04-01')),null);
 assert.equal(exactAutomaticKnowledge([entry],'É possível compartilhar o convite por email?',time),null);
 assert.equal(safeAutomaticKnowledge('Qual o preço do convite?','O preço é combinado com a equipe.'),false);
 assert.equal(safeAutomaticKnowledge(question,'O convite custa R$ 200 e será entregue amanhã.'),false);
}

import {composerTokenAt,insertComposerValue,composerReferences,composerMacros,filterComposerItems,macroStorageKey,validPersonalMacro,parsePersonalMacros} from '../core/client/inboxComposerCommands';
{
 const draft='Confira @site quando puder';
 const token=composerTokenAt(draft,13)!;
 assert.equal(token.trigger,'@');assert.equal(token.query,'site');
 assert.equal(insertComposerValue(draft,token,'https://example.com')?.text,'Confira https://example.com quando puder');
 assert.equal(composerTokenAt('teste@email.com',15),null);
 assert.equal(composerTokenAt('https://example.com',19),null);
 assert.equal(composerTokenAt('Olá /obrigado',13)?.trigger,'/');
 assert.equal(filterComposerItems(composerReferences('lumevia','pt-BR'),'site')[0].product,'lumevia');
 assert.equal(filterComposerItems(composerReferences('musicscale','pt-BR'),'site')[0].product,'musicscale');
 assert.equal(filterComposerItems(composerReferences(undefined,'pt-BR'),'instagram').length,0);
 assert.equal(filterComposerItems(composerReferences('lumevia','pt-BR'),'instagram')[0].value,'https://www.instagram.com/lumeviastudio/');
 assert.equal(composerReferences('musicscale','pt-BR').some(x=>x.product==='lumevia'),false);
 assert.equal(composerReferences(undefined,'pt-BR').some(x=>x.product==='nestfinance'),false);
 assert.equal(composerReferences('nestfinance','pt-BR')[0].product,'nestfinance');
 assert.notEqual(macroStorageKey('a','org','hub'),macroStorageKey('b','org','hub'));
 assert.notEqual(macroStorageKey('a','org','hub'),macroStorageKey('a','org','lumevia'));
 assert.equal(validPersonalMacro('obrigado','Obrigado pelo contato!'),true);
 assert.equal(validPersonalMacro('cliente','Ligue 43999999999'),false);
 assert.equal(parsePersonalMacros('[{"id":"a","name":"ok","body":"Obrigado!"}]').length,1);
 assert.equal(composerMacros('lumevia','pt-BR',[],[])[0].id,'builtin:event');
 assert.equal(insertComposerValue('x'.repeat(4095)+'@',{trigger:'@',query:'',start:4095,end:4096},'abc'),null);
}

import {composerAiReferences,splitInboxLinks} from '../core/client/inboxComposerCommands';
{
 assert.equal(composerAiReferences('musicscale','pt-BR').every(x=>x.url.includes('musicscale.millionsnest.com')),true);
 assert.equal(composerAiReferences(undefined,'pt-BR').length,0);
 const parts=splitInboxLinks('Veja https://www.millionsnest.com/, obrigado.');
 assert.equal(parts.map(x=>x.text).join(''),'Veja https://www.millionsnest.com/, obrigado.');
 assert.equal(parts.find(x=>x.url)?.url,'https://www.millionsnest.com/');
 assert.equal(splitInboxLinks('https://name:secret@example.com').some(x=>x.url),false);
 assert.equal(splitInboxLinks('javascript:alert(1)').some(x=>x.url),false);
}

import {formatWhatsAppDraft,whatsappInline,whatsappLinePrefix} from '../core/client/whatsappTextFormat';
{
 const bold=formatWhatsAppDraft('Olá mundo',{start:4,end:9},'bold')!;
 assert.equal(bold.text,'Olá *mundo*');assert.equal(bold.text.slice(bold.start,bold.end),'mundo');
 assert.equal(formatWhatsAppDraft(bold.text,{start:bold.start,end:bold.end},'bold')?.text,'Olá mundo');
 assert.equal(formatWhatsAppDraft('A\nB',{start:0,end:3},'number')?.text,'1. A\n2. B');
 assert.equal(formatWhatsAppDraft('- A\n- B',{start:0,end:7},'bullet')?.text,'A\nB');
 assert.equal(formatWhatsAppDraft('A\nB',{start:0,end:3},'quote')?.text,'> A\n> B');
 assert.equal(formatWhatsAppDraft('A',{start:0,end:1},'mono')?.text,'\x60\x60\x60A\x60\x60\x60');
 assert.equal(formatWhatsAppDraft('A',{start:0,end:1},'code')?.text,'\x60A\x60');
 assert.equal(formatWhatsAppDraft('x'.repeat(4096),{start:0,end:4096},'bold'),null);
 assert.deepEqual(whatsappInline('Olá *mundo* e _você_').map(x=>x.kind),['text','bold','text','italic']);
 assert.deepEqual(whatsappInline('https://example.com/a_b_c').map(x=>x.kind),['text']);
 assert.equal(whatsappLinePrefix('- exemplo').kind,'bullet');
 assert.equal(whatsappLinePrefix('2. exemplo').kind,'number');
 assert.equal(whatsappLinePrefix('> exemplo').kind,'quote');
}

assert.equal(formatWhatsAppDraft('\nA',{start:0,end:0},'bullet')?.text,'- \nA');

import {parseComposerFavorites} from '../core/client/inboxComposerCommands';
{
 const items=composerReferences('lumevia','pt-BR');
 assert.equal(filterComposerItems(items,'',['lumevia:instagram'])[0].id,'lumevia:instagram');
 assert.equal(filterComposerItems(items,'site',['lumevia:instagram'])[0].id,'lumevia:site');
 assert.deepEqual(parseComposerFavorites('["team","team","lumevia:site",7,"bad id"]'),['team','lumevia:site']);
 assert.deepEqual(parseComposerFavorites('broken'),[]);
}

import {validateSharedInboxResource} from '../core/knowledge/sharedInboxResources';
import {sharedComposerItems} from '../core/client/inboxComposerCommands';
assert.equal(validateSharedInboxResource('link','Site','https://lumevia.millionsnest.com/#trabalhos')?.kind,'link');
assert.equal(validateSharedInboxResource('link','Site','https://evil-millionsnest.com'),null);
assert.equal(validateSharedInboxResource('link','Site','https://millionsnest.com/?token=secret'),null);
assert.equal(validateSharedInboxResource('macro','Contato','Ligue 43999999999'),null);
assert.equal(validateSharedInboxResource('macro','Olá','Obrigado pelo contato!')?.kind,'macro');
assert.equal(sharedComposerItems([{id:'a',kind:'macro',label:'Olá',value:'Obrigado!',createdAt:''}],'@').length,0);

import {composerRelevance} from '../core/client/inboxComposerCommands';
const contextual=composerMacros('musicscale','pt-BR',[],[]);
assert.equal(filterComposerItems(contextual,'',[],'Preciso consultar cifras e tons')[0].id,'product:cifra');
assert.equal(filterComposerItems(contextual,'',['builtin:ola'],'Preciso consultar cifras e tons')[0].id,'builtin:ola');
assert.equal(composerRelevance(contextual[0],''),0);

import {validateConnectMessageClassification} from '../core/client/connectNestAiClient';
assert.match(inboxReplyStyleInstruction('followup'),/Respect opt-outs/);
assert.equal(validateConnectMessageClassification({intent:'Dúvida comercial',urgency:'normal',requiresHuman:false,confidence:0.8}).intent,'Dúvida comercial');
assert.throws(()=>validateConnectMessageClassification({intent:'Dúvida',urgency:'urgent',requiresHuman:false,confidence:0.9}),/NESTAI_CLASSIFICATION_INVALID/);
assert.throws(()=>validateConnectMessageClassification({intent:'Dúvida',urgency:'normal',requiresHuman:false,confidence:2}),/NESTAI_CLASSIFICATION_INVALID/);

// Regression: the timeline includes the authenticated UID, unlike the draft key.
import { inboxTimelineScope } from '../features/inbox/liveInboxPresentation';
import { readFileSync } from 'node:fs';
const timelineKey=inboxTimelineScope('org-a','uid-a','conversation-1');
assert.equal(timelineKey,inboxTimelineScope('org-a','uid-a','conversation-1'));
assert.notEqual(timelineKey,'org-a:conversation-1');
assert.notEqual(timelineKey,inboxTimelineScope('org-a','uid-b','conversation-1'));
assert.notEqual(timelineKey,inboxTimelineScope('org-b','uid-a','conversation-1'));
assert.notEqual(timelineKey,inboxTimelineScope('org-a','uid-a','conversation-2'));
const liveInboxSource=readFileSync('src/features/inbox/LiveInboxPage.tsx','utf8');
assert.ok(liveInboxSource.includes('const scope=inboxTimelineScope(session.expectedOrganizationId,session.context.user.uid,selectedId)'));
assert.ok(liveInboxSource.includes('timelineScope.current === expectedTimelineScope'));
assert.ok(liveInboxSource.includes('if(!timelineReady||target'));
assert.ok(!/timelineScope\.current\s*[!=]==\s*draftKey/.test(liveInboxSource),'AI and contextual actions must never compare timeline scope to draft key');

import {withInboxAiDeadline} from '../core/client/connectNestAiClient';
assert.equal(await withInboxAiDeadline(Promise.resolve('ready'),100,'TIMEOUT'),'ready');
await assert.rejects(withInboxAiDeadline(new Promise(()=>{}),5,'NESTAI_TEST_TIMEOUT'),/NESTAI_TEST_TIMEOUT/);

// Exercise the actual SDK token exchange and suggestion contract without customer data or live credentials.
{
  const {ConnectNestAiClient}=await import('../core/client/connectNestAiClient');
  const previousWindow=Object.getOwnPropertyDescriptor(globalThis,'window');
  const oldFetch=globalThis.fetch;
  let appChecks=0,hubCalls=0,runCalls=0;
  const session={expectedOrganizationId:'org-synthetic',idToken:'synthetic-id-token'} as LiveConnectSession;
  Object.defineProperty(globalThis,'window',{configurable:true,value:{ConnectFirebaseAuth:{getAppCheckToken:async()=>{appChecks++;return 'synthetic-app-check';}}}});
  const message:LiveInboxMessage={messageId:'synthetic-message',channel:'whatsapp',direction:'inbound',messageType:'text',body:'Olá, gostaria de um orçamento',occurredAt:'2026-12-01T00:00:00Z',deliveryStatus:'received',deliveryUpdatedAt:null};
  try{
    globalThis.fetch=(async(url,init)=>{
      const headers=new Headers(init?.headers),body=JSON.parse(String(init?.body));
      assert.equal(headers.get('x-firebase-appcheck'),'synthetic-app-check');
      if(String(url)==='https://www.millionsnest.com/api/v1/ai/token'){
        hubCalls++;assert.equal(headers.get('authorization'),'Bearer synthetic-id-token');assert.equal(body.organizationId,'org-synthetic');assert.equal(body.appId,'connect');
        return new Response(JSON.stringify({token:'synthetic-nestai-token',expiresIn:300}),{status:200});
      }
      assert.equal(String(url),'https://ai.millionsnest.com/v1/run');runCalls++;assert.equal(headers.get('authorization'),'Bearer synthetic-nestai-token');assert.equal(body.task,'connect.reply.suggest');assert.equal(body.context.organizationId,'org-synthetic');assert.equal(body.input.selectedMessage.body,message.body);assert.equal(body.input.authority.sendMessage,false);
      return new Response(JSON.stringify({result:'Olá! Podemos ajudar com seu orçamento.',meta:{providerClass:'free'}}),{status:200});
    }) as typeof fetch;
    const draft=await new ConnectNestAiClient(session,'pt-BR').suggestReply({conversationId:'synthetic-conversation',messages:[message],replyToMessageId:message.messageId,teamName:'Equipe MillionsNest'});
    assert.match(draft,/orçamento/);assert.ok(draft.endsWith('Equipe MillionsNest'));assert.equal(hubCalls,1);assert.equal(runCalls,1);assert.equal(appChecks,1);
  }finally{globalThis.fetch=oldFetch;if(previousWindow)Object.defineProperty(globalThis,'window',previousWindow);else Reflect.deleteProperty(globalThis,'window');}
}

import {whatsappAttachmentSource,WHATSAPP_VIDEO_SOURCE_LIMIT} from '../core/channels/whatsappMedia';
assert.equal(whatsappAttachmentSource('video/quicktime','convite.MOV')?.maxBytes,WHATSAPP_VIDEO_SOURCE_LIMIT);
assert.equal(whatsappAttachmentSource('','convite.MOV')?.mime,'video/quicktime');
assert.equal(whatsappAttachmentSource('application/octet-stream','convite.mp4')?.mime,'video/mp4');
assert.equal(whatsappAttachmentSource('image/jpeg','foto.jpeg')?.maxBytes,25*1024*1024);
assert.equal(whatsappAttachmentSource('application/pdf','arquivo.pdf')?.maxBytes,25*1024*1024);
assert.equal(whatsappAttachmentSource('application/x-msdownload','arquivo.exe'),undefined);

assert.equal(whatsappAttachmentSource('image/heic','foto.HEIC')?.kind,'image');
assert.equal(whatsappAttachmentSource('audio/webm','voice.webm')?.kind,'audio');
assert.equal(whatsappAttachmentSource('audio/wav','voice.wav')?.maxBytes,25*1024*1024);

import {inboxWhatsAppContactLink} from '../core/client/inboxWhatsAppContactLink';
assert.equal(inboxWhatsAppContactLink('+55 (43) 99999-0000'),'https://wa.me/5543999990000');
for(const value of [null,'','+0 123456789','javascript:alert(1)','https://example.com/123456789','1234','1234567890123456'])assert.equal(inboxWhatsAppContactLink(value),null);
