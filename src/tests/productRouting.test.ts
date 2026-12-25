import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { applyProductRoute, routeProduct, routingId, verifyProductOrigin, parseProductSupportOwners, type ProductRoutingState, type ProductRouteStore } from '../core/routing/productRouting';
import { FirestoreProductRouteStore } from '../core/routing/firestoreProductRouteStore';
import { WhatsAppProductRouting } from '../core/routing/whatsappProductRouting';
import { defaultAgentSettings, reviseAgentSettings } from '../core/agents/productAgentSettings';

assert.deepEqual(parseProductSupportOwners(undefined), {});
assert.deepEqual(parseProductSupportOwners('{"musicscale":"synthetic-owner"}'), { musicscale: 'synthetic-owner' });
for (const raw of ['', 'null', '[]', '{"__proto__":"owner"}', '{"unknown":"owner"}', '{"musicscale":42}', '{"nestfinance":"../tenant"}', '{"nestjourney":" user "}']) {
  assert.throws(() => parseProductSupportOwners(raw), /PRODUCT_SUPPORT_OWNERS_INVALID/);
}
import { WhatsAppConnectionRegistry } from '../core/channels/whatsappConnectionRegistry';
import { createConversationIdFromChannelIdentity, createMessageEvidenceRef, type ConnectMessageContentStore } from '../core/inbox/messageContentStore';
import { InMemoryConnectThreadStore } from '../core/inbox/threadStore';
import { ConnectThreadCommandService } from '../core/inbox/threadService';
const now = new Date('2026-10-14T12:00:00Z');
assert.equal(routeProduct('Olá', null, +now).kind, 'clarify');
for(const app of ['musicscale','nestfinance','nestjourney'] as const)for(const greeting of ['Oi','Olá!','Hello','Hola','trocar de aplicativo','menu geral'])assert.deepEqual(routeProduct(greeting,app,+now),{kind:'clarify',product:null,source:'ambiguous'});
assert.equal(routeProduct('MusicScale e NestFinance', 'musicscale', +now).kind, 'clarify');
assert.equal(routeProduct('NestJourney', 'musicscale', +now).product, 'nestjourney');
assert.equal(routeProduct('documentos pendentes', 'nestfinance', +now).product, 'nestfinance');
assert.equal(routeProduct('Qual é minha próxima escala?', null, +now).product, 'musicscale');
assert.equal(routeProduct('Qual é minha próxima escala?', 'nestfinance', +now).product, 'nestfinance');
assert.equal(routeProduct('Qual é minha próxima escala?', 'nestfinance', +now).kind, 'clarify');
assert.equal(routeProduct('Qual é minha próxima escala?', 'musicscale', +now).kind, 'route');
// Unnamed high-confidence product requests route without granting private app
// access; mixed categories and cross-app context must never silently switch.
for (const [utterance, expected] of [
  ['Preciso conferir um comprovante de oferta', 'nestfinance'],
  ['Como registrar dízimos e despesas?', 'nestfinance'],
  ['Quero acolher um visitante novo', 'nestjourney'],
  ['Como acompanhar uma Casa de Paz?', 'nestjourney'],
  ['Preciso de uma cifra para o louvor', 'musicscale'],
  ['I need my donation receipt', 'nestfinance'],
  ['How can I welcome new visitors for discipleship?', 'nestjourney'],
  ['Need the chords for worship', 'musicscale'],
  ['Quiero registrar diezmos', 'nestfinance'],
  ['Necesito ayuda con discipulado', 'nestjourney'],
] as const) {
  const result = routeProduct(utterance, null, +now);
  assert.equal(result.kind, 'route', utterance);
  assert.equal(result.product, expected, utterance);
  assert.equal(result.source, expected === 'musicscale' ? 'music_intent' : 'domain_intent');
}
for (const text of [
  'Tenho dúvida de comprovante e do discipulado',
  'Quero conferir cifras e despesas',
  'Preciso de ajuda no aplicativo',
]) {
  assert.equal(routeProduct(text, null, +now).kind, 'clarify', text);
}
assert.equal(routeProduct('Meu comprovante não aparece', 'musicscale', +now).kind, 'clarify');
assert.equal(routeProduct('Meu comprovante não aparece', 'musicscale', +now).product, 'musicscale');
assert.equal(routeProduct('Quero acolher visitantes', 'nestfinance', +now).kind, 'clarify');
assert.equal(routeProduct('Obrigado, tudo resolvido', 'nestfinance', +now).product, 'nestfinance');

const secret = 'only-test-origin-key-at-least-32-characters';
const payload = Buffer.from(JSON.stringify({ version: 1, product: 'nestfinance', issuedAt: +now, expiresAt: +now + 600000 })).toString('base64url');
const token = payload + '.' + createHmac('sha256', secret).update('connect-product-origin:v1:' + payload).digest('base64url');
assert.equal(verifyProductOrigin(`[mn-origin:${token}]`, secret, +now), 'nestfinance');
assert.equal(verifyProductOrigin(`[mn-origin:${token}]`, 'different-test-origin-key-at-least-32-chars', +now), null);
assert.equal(verifyProductOrigin(`[mn-origin:${token}]`, secret, +now + 600000), null);
assert.equal(routeProduct(`MusicScale [mn-origin:${token}]`, null, +now, secret).kind, 'clarify');
assert.equal(routeProduct('MusicScale [mn-origin:forged.invalid]', null, +now, secret).kind, 'clarify');
assert.equal(routeProduct('Oi [mn-support:v1:musicscale:app:help]', null, +now).source, 'support_entry');
assert.equal(routeProduct('Music Scale', null, +now).product, 'musicscale');
assert.equal(routeProduct('MusicScale [mn-support:v1:nestfinance:app:help]', null, +now).kind, 'clarify');
let state: ProductRoutingState | null = null;
const input = { organizationId: 'channel-org', conversationId: 'opaque-thread', eventId: 'one', occurredAt: now.toISOString(), text: 'MusicScale' };
const offered = applyProductRoute(null, { ...input, text: 'oi' }, +now).state;
const followUp = { ...input, occurredAt: new Date(+now + 1000).toISOString(), eventId: 'selected', text: '2' };
assert.equal(applyProductRoute(offered, followUp, +now + 1000).decision?.product, null);
assert.equal(applyProductRoute(offered, followUp, +now + 16 * 60_000).decision?.product, null);
assert.equal(applyProductRoute(null, followUp, +now + 1000).decision?.product, null);
state = applyProductRoute(state, input, +now).state;
assert.equal(applyProductRoute(state, input, +now).duplicate, true);
assert.throws(() => applyProductRoute(state, { ...input, organizationId: 'other-org' }, +now), /SCOPE_MISMATCH/);
const switched = applyProductRoute(state, { ...input, eventId: 'two', occurredAt: new Date(+now + 1000).toISOString(), text: 'NestFinance' }, +now);
assert.equal(switched.state.product, 'nestfinance'); assert.equal(switched.state.history.length, 2);
assert.equal(applyProductRoute(switched.state, { ...input, eventId: 'late' }, +now).decision, null);

// Real durable adapter: conflict => reload canonical state, no silent overwrite.
let requests = 0;
const adapter = new FirestoreProductRouteStore('millionsnest', async (_url, init) => {
  requests++;
  return init?.method === 'PATCH' ? new Response('{}', { status: requests < 4 ? 409 : 200 }) : new Response('{}', { status: 404 });
}, { async getAccessToken() { return 'runtime-only'; } });
assert.equal((await adapter.decide(input, +now))?.product, 'musicscale'); assert.equal(requests, 4);
await assert.rejects(() => adapter.decide({ ...input, conversationId: '../org-b' }, +now));

const registry = new WhatsAppConnectionRegistry([{ organizationId: 'channel-org', phoneNumberId: 'phone', connectionRef: 'official', enabled: true }]);
const threads = new InMemoryConnectThreadStore();
let clock = new Date(+now - 10000);
const commands = new ConnectThreadCommandService(threads, () => clock);
const states = new Map<string, ProductRoutingState>();
const routes: ProductRouteStore = { async decide(i, at, key) {
  const scope = routingId(i.organizationId, i.conversationId), next = applyProductRoute(states.get(scope) ?? null, i, at, key);
  states.set(scope, next.state); return next.decision;
} };
let stored: any; const menuOutbox: any[] = []; let deliveryUnavailable = false; const sent = new Map<string, string>(); let forged = false, authorizedOwner = false, directoryUnavailable = false;
let settingsMode: 'default' | 'custom' | 'disabled' | 'unavailable' = 'default';
const routing = new WhatsAppProductRouting({ registry, routes, threads, now: () => clock,
  settingsStore: { async read(scope) {
    assert.equal(scope.organizationId, 'channel-org');
    if (settingsMode === 'unavailable') throw new Error('PRIVATE configuration failure');
    if (settingsMode === 'default') return null;
    const settings = defaultAgentSettings(scope.product, 'configured-owner');
    settings.enabled = settingsMode !== 'disabled';
    settings.overview['pt-BR'] = 'Conhecimento público aprovado da organização.';
    return reviseAgentSettings(null, { ...scope, actorUid: 'synthetic-manager', requestId: 'synthetic_settings_0001', expectedVersion: 0, settings }, now).record;
  }, async save() { throw new Error('router must never write settings'); } },
  messages: { async getByProviderMessageId() { return forged ? { ...stored, organizationId: 'org-b' } : stored; }, async listConversation(scope: {organizationId:string;conversationId:string}) { return menuOutbox.filter(x=>x.organizationId===scope.organizationId&&x.conversationId===scope.conversationId); } } as unknown as ConnectMessageContentStore,
  replies: { async send(i) { if (deliveryUnavailable) throw new Error('PRIVATE_DELIVERY_FAILURE'); sent.set(i.requestId, i.text); if(i.interactive && !menuOutbox.some(x=>x.providerMessageId===i.requestId)) menuOutbox.push({...i,body:i.text,deliveryStatus:'sent',channel:'whatsapp',direction:'outbound',senderRef:i.phoneNumberId,recipientRef:i.recipientPhone,occurredAt:clock.toISOString(),providerMessageId:i.requestId,messageType:(i.interactive.menuId.startsWith('cn-')?'cn-menu:':'lum-menu:')+i.interactive.menuId}); return { kind: 'sent', providerMessageId: 'accepted', messageId: 'id' }; } },
  directory: { async list() { return []; }, async verify() { if (directoryUnavailable) throw new Error('PRIVATE directory failure'); return authorizedOwner; } }, owners: { nestfinance: 'verified-operator' },
});
async function receive(text: string, index: number, occurredAt?: Date, from = 'private-phone') {
  clock = new Date(+now - 10000 + index * 1000);
  const event = { kind: 'message' as const, providerMessageId: `inbound-${index}`, from, phoneNumberId: 'phone', timestamp: String(Math.floor(+clock / 1000)), messageType: 'text', text };
  const scope = { organizationId: 'channel-org', conversationId: createConversationIdFromChannelIdentity({ organizationId: 'channel-org', connectionRef: 'official', channel: 'whatsapp', channelUserId: event.from }) };
  if (!await threads.load(scope)) await commands.open({ ...scope, requestId: 'wa-00-open', evidenceRef: 'open', channel: 'whatsapp', occurredAt: new Date(+clock - 1000) });
  await commands.recordPersonReply({ ...scope, requestId: 'wa-10-in-' + index, evidenceRef: createMessageEvidenceRef('whatsapp', event.providerMessageId) });
  stored = { ...scope, senderRef: event.from, direction: 'inbound', body: text, occurredAt: (occurredAt ?? clock).toISOString() };
  return { event, scope };
}
let current = await receive('Olá', 1); assert.equal((await routing.route([current.event])).length, 0); assert([...sent.values()][0].includes('qual aplicativo'));
const sentCount = sent.size; await routing.route([current.event]); assert.equal(sent.size, sentCount);
current = await receive('Qual é minha próxima escala no MusicScale?', 2); assert.equal((await routing.route([current.event])).length, 1);
current = await receive('NestFinance: documento pendente', 3); assert.equal((await routing.route([current.event])).length, 0); assert([...sent.values()].at(-1)?.includes('atendimento humano'));
assert.equal((await threads.load(current.scope))?.assignedTo, undefined, 'unverified support owner never receives assignment');
assert.equal((await threads.load(current.scope))?.status, 'waiting_team', 'owner unavailable enters the real team queue');
assert.equal((await threads.load(current.scope))?.mode, 'human');
assert.equal((await threads.load(current.scope))?.automationPaused, true);
const reviewEvents = (await threads.readEvents(current.scope)).filter(event => event.eventType === 'HUMAN_REVIEW_REQUESTED');
assert.equal(reviewEvents.length, 1); await routing.route([current.event]);
assert.equal((await threads.readEvents(current.scope)).filter(event => event.eventType === 'HUMAN_REVIEW_REQUESTED').length, 1);
current = await receive('NestJourney: preciso de acompanhamento', 4); assert.equal((await routing.route([current.event])).length, 0);
assert.equal((await threads.load(current.scope))?.status, 'waiting_team', 'an inbound reply cannot remove an unclaimed human request from the queue');
current = await receive('MusicScale: qual é minha próxima escala?', 5); forged = true; await assert.rejects(() => routing.route([current.event]), /EVIDENCE_MISMATCH/); forged = false;
assert.equal((await routing.route([current.event])).length, 0, 'product switches must not resume automation after human review is requested');
current = await receive('NestFinance', 6, new Date(+now - 25 * 3600000)); const countBefore = sent.size; assert.equal((await routing.route([current.event])).length, 0); assert.equal(sent.size, countBefore, 'expired Meta service window cannot send');
authorizedOwner = true; current = await receive('NestFinance: falar com atendente', 7, undefined, 'synthetic-second-phone'); await routing.route([current.event]); assert.equal((await threads.load(current.scope))?.assignedTo?.ref, 'verified-operator');
current = await receive('MusicScale: qual é minha próxima escala?', 8, undefined, 'synthetic-second-phone'); assert.equal((await routing.route([current.event])).length, 0, 'human assignment blocks automation');
assert.equal(states.get(routingId(current.scope.organizationId, current.scope.conversationId))?.product, 'musicscale', 'product switch persists while human retains control');
directoryUnavailable = true; current = await receive('NestFinance: falar com atendente', 9, undefined, 'synthetic-third-phone'); await routing.route([current.event]);
assert.equal((await threads.load(current.scope))?.status, 'waiting_team', 'unavailable directory also queues instead of assigning or dropping the request');
assert.equal((await threads.load(current.scope))?.assignedTo, undefined);
current = await receive('Preciso de suporte sobre o NestFinance.', 10, undefined, 'synthetic-public-help-phone');
const beforePublicHelp = sent.size;
const beforePublicHelpMode = (await threads.load(current.scope))?.mode;
await routing.route([current.event]);
assert.equal(sent.size, beforePublicHelp + 1);
assert([...sent.values()].some(text => text.includes('Você está no suporte do NestFinance')));
assert.equal((await threads.load(current.scope))?.mode, beforePublicHelpMode, 'public entry help preserves the existing control mode');
await routing.route([current.event]); assert.equal(sent.size, beforePublicHelp + 1, 'same event has the same durable reply key');
current = await receive('Qual é meu saldo no NestFinance?', 11, undefined, 'synthetic-public-help-phone');
await routing.route([current.event]); assert.equal((await threads.load(current.scope))?.status, 'waiting_team', 'private questions transfer to actual human queue');
current = await receive('synthetic-sensitive-caption', 12, undefined, 'synthetic-media-help-phone');
const beforeMedia = sent.size;
stored = { ...stored, media: { id: '1234' } };
await routing.route([{ ...current.event, messageType: 'audio' }]);
assert.equal((await threads.load(current.scope))?.status, 'waiting_team', 'available media enters human review');
assert.equal(sent.size, beforeMedia, 'available media does not trigger a resend request');
await routing.route([{ ...current.event, messageType: 'audio' }]);
assert.equal((await threads.readEvents(current.scope)).filter(event => event.eventType === 'HUMAN_REVIEW_REQUESTED').length, 1);
directoryUnavailable = false; settingsMode = 'custom';
current = await receive('O que é o NestJourney?', 13, undefined, 'synthetic-configured-profile');
await routing.route([current.event]);
assert([...sent.values()].at(-1)?.includes('Conhecimento público aprovado da organização.'));
assert([...sent.values()].at(-1)?.endsWith('https://nestjourney.millionsnest.com'), 'official URL cannot be configured');
current = await receive('NestJourney: acompanhamento privado', 14, undefined, 'synthetic-configured-owner');
await routing.route([current.event]); assert.equal((await threads.load(current.scope))?.assignedTo?.ref, 'configured-owner');
settingsMode = 'disabled';
current = await receive('MusicScale: qual é minha próxima escala?', 15, undefined, 'synthetic-disabled-profile');
assert.equal((await routing.route([current.event])).length, 0, 'disabled agent cannot forward a domain tool request');
assert.equal((await threads.load(current.scope))?.mode, 'human');
settingsMode = 'unavailable'; const beforeUnavailable = sent.size;
current = await receive('O que é o NestFinance?', 16, undefined, 'synthetic-unavailable-profile');
assert.equal((await routing.route([current.event])).length, 0);
assert.equal((await threads.load(current.scope))?.status, 'waiting_team');
assert.equal(sent.size, beforeUnavailable + 1, 'storage failure acknowledges only the human queue');
assert.match([...sent.values()].at(-1)!, /Não consegui consultar/);
assert.doesNotMatch([...sent.values()].at(-1)!, /rotinas financeiras|nestfinance\.millionsnest\.com/);
assert(![...sent.values()].some(text => text.includes('PRIVATE')));
assert(!JSON.stringify([...states.values()]).includes('private-phone')); assert(!JSON.stringify([...states.values()]).includes('documento pendente'));
console.log('Product routing: same number/3 apps, clarification, persistent switches, signed-origin verification, tenant isolation, delayed retries, Meta window, verified human owner and human control passed.');


const { publicProductSupportReply } = await import('../core/agents/productAgentProfiles');
assert.match(publicProductSupportReply('musicscale', 'Quais são as funcionalidades do MusicScale?', 'pt-BR') ?? '', /cifras/);
assert.match(publicProductSupportReply('nestjourney', 'Como funciona o NestJourney?', 'pt-BR') ?? '', /discipulado/);
assert.match(publicProductSupportReply('nestfinance', 'Obrigado', 'pt-BR') ?? '', /Por nada/);
assert.equal(publicProductSupportReply('nestfinance', 'Qual é meu saldo?', 'pt-BR'), null);


settingsMode = 'default'; deliveryUnavailable = true;
current = await receive('O que é NestFinance?', 17, undefined, 'synthetic-delivery-failure');
const failedDeliveryCount = sent.size;
await routing.route([current.event]);
assert.equal(sent.size, failedDeliveryCount);
assert.equal((await threads.load(current.scope))?.status, 'waiting_team', 'failed provider delivery remains visible to a human');
assert.equal((await threads.load(current.scope))?.mode, 'human');
assert((await threads.readEvents(current.scope)).some(event => event.payload.reasonCode === 'automatic_reply_delivery_requires_review'));
deliveryUnavailable = false;


// Public catalog: only commercial choices; forged and obsolete menus cannot misroute.
{
  const phone='native-selector-phone';
  const start=await receive('Olá',18,undefined,phone);
  await routing.route([start.event]);
  const menu=menuOutbox.at(-1);
  assert.equal(menu.interactive.rows.length,4);
  assert.deepEqual(menu.interactive.rows.map((row:any)=>row.title),['Lumévia Studio','MusicScale','MillionsNest','Falar com atendente']);
  const invalid=await receive('',19,undefined,phone);
  const before=sent.size;
  await routing.route([{...invalid.event,messageType:'interactive',interactiveReply:{id:menu.interactive.rows[3].id,title:'untrusted',parentMessageId:'wrong-parent'}}]);
  assert.equal(sent.size,before);
  assert.notEqual((await threads.load(invalid.scope))?.mode,'human');
  const help=await receive('',20,undefined,phone);
  await routing.route([{...help.event,messageType:'interactive',interactiveReply:{id:menu.interactive.rows[3].id,title:'MusicScale',parentMessageId:menu.providerMessageId}}]);
  assert.equal((await threads.load(help.scope))?.status,'waiting_team');
  assert.equal((await threads.load(help.scope))?.mode,'human');
  assert.match([...sent.values()].at(-1)!,/Encaminhei/);
  const hub=await receive('Olá',21,undefined,'native-hub-phone');
  await routing.route([hub.event]);
  const otherMenu=menuOutbox.at(-1);
  const pick=await receive('',22,undefined,'native-hub-phone');
  await routing.route([{...pick.event,messageType:'interactive',interactiveReply:{id:otherMenu.interactive.rows[2].id,title:'NestJourney',parentMessageId:otherMenu.providerMessageId}}]);
  assert.equal((await threads.load(pick.scope))?.supportContext?.product,'hub');
  assert.match([...sent.values()].at(-1)!,/MillionsNest/);
  const lum=await receive('Olá',23,undefined,'native-lumevia-phone');
  await routing.route([lum.event]);
  const lumMenu=menuOutbox.at(-1);
  const chooseLum=await receive('1',24,undefined,'native-lumevia-phone');
  await routing.route([chooseLum.event]);
  assert.equal((await threads.load(chooseLum.scope))?.supportContext?.product,'lumevia');
  assert.equal(menuOutbox.at(-1).interactive.menuId,'home');
  assert.notEqual(lumMenu.providerMessageId,menuOutbox.at(-1).providerMessageId);
  const old=await receive('Olá',25,undefined,'obsolete-menu-phone');
  await routing.route([old.event]);
  const oldMenu=menuOutbox.at(-1);
  oldMenu.messageType=oldMenu.messageType.replace(/-v2$/,'');
  const stale=await receive('2',26,undefined,'obsolete-menu-phone');
  await routing.route([stale.event]);
  assert.equal((await threads.load(stale.scope))?.supportContext?.product,undefined);
  assert.match(menuOutbox.at(-1).messageType,/-v2$/);
  const {connectProductMenu,parseConnectMenu,connectMenuChoice}=await import('../core/routing/connectProductMenu');
  for(const locale of ['pt-BR','en-US','es-ES'] as const){
    const fresh=connectProductMenu('a'.repeat(64),locale);
    assert.ok(Boolean(fresh.interactive.listButton)&&(fresh.interactive.listButton??'').length<=20);
    assert.ok(fresh.interactive.rows.every(row=>row.title.length<=24&&(row.description?.length??0)<=72));
    const parsed=parseConnectMenu('cn-menu:'+fresh.interactive.menuId)!;
    assert.deepEqual(['1','2','3','4'].map(n=>connectMenuChoice(parsed,n,false)),['lumevia','musicscale','hub','human']);
    assert.equal(connectMenuChoice(parsed,'5',false),undefined);
  }
}
{
  const phone='greeting-after-music';
  const first=await receive('MusicScale',30,undefined,phone);
  await routing.route([first.event]);
  const greeting=await receive('Oi',31,undefined,phone);
  await routing.route([greeting.event]);
  assert.equal(menuOutbox.at(-1).interactive.rows.length,4);
  assert.equal(states.get(routingId(greeting.scope.organizationId,greeting.scope.conversationId))?.product,null);
  const next=await receive('2',32,undefined,phone);
  await routing.route([next.event]);
  assert.equal((await threads.load(next.scope))?.supportContext?.product,'musicscale');
}
// Manual closing stays available by text; a forged old close is not a menu action.
{
  const phone='session-close-test';
  const start=await receive('Oi',40,undefined,phone);
  await routing.route([start.event]);
  const menu=menuOutbox.at(-1);
  const forgedClose=await receive('',41,undefined,phone);
  await routing.route([{...forgedClose.event,messageType:'interactive',interactiveReply:{id:menu.interactive.rows[3].id.replace(/:human$/,':close'),title:'Encerrar conversa',parentMessageId:menu.providerMessageId}}]);
  assert.notEqual((await threads.load(start.scope))?.status,'resolved');
  const close=await receive('Encerrar',42,undefined,phone);
  await routing.route([close.event]);
  assert.equal((await threads.load(start.scope))?.status,'resolved');
  assert.ok((await threads.load(start.scope))?.automatedSessionClosedAt);
  assert.match([...sent.values()].at(-1)!,/Conversa encerrada/);
}

// The worker closes only a confirmed human reply after 24h without a customer response.
{
  const {WhatsAppIdleSessionSweep,SESSION_IDLE_MS}=await import('../core/routing/whatsappSessionLifecycle');
  const {createConversationIdFromChannelIdentity}=await import('../core/inbox/messageContentStore');
  const {InMemoryConnectThreadStore}=await import('../core/inbox/threadStore');
  const {ConnectThreadCommandService}=await import('../core/inbox/threadService');
  const store=new InMemoryConnectThreadStore(),records=new Map<string,any[]>(),messagesSent:any[]=[];
  const binding=registry.singleActiveBinding()!;
  const at=new Date('2026-12-01T12:00:00Z');
  assert.equal(SESSION_IDLE_MS,24*60*60_000);
  let tick=new Date(+at+SESSION_IDLE_MS-1);
  const service=new ConnectThreadCommandService(store,()=>tick);
  const create=async (sender:string,human:boolean,webQuote=false,answered=false,responded=false,startedAt=at)=>{
    const at=startedAt;
    const scope={organizationId:binding.organizationId,conversationId:createConversationIdFromChannelIdentity({organizationId:binding.organizationId,connectionRef:binding.connectionRef,channel:'whatsapp',channelUserId:sender})};
    const evidenceRef='evidence-'+sender;
    await service.open({...scope,requestId:'open-'+sender,evidenceRef,channel:'whatsapp',occurredAt:at});
    if(webQuote)await service.recordSupportContext({...scope,requestId:'quote-'+sender,evidenceRef,occurredAt:at,supportContext:{product:'lumevia',source:'website',topic:'sales'}});
    await service.recordPersonReply({...scope,requestId:'reply-'+sender,evidenceRef,occurredAt:at});
    if(human)await service.requestHumanReview({...scope,requestId:'review-'+sender,evidenceRef,occurredAt:at,reasonCode:'support_nestfinance_error'});
    else await service.waitForPerson({...scope,requestId:'wait-'+sender,evidenceRef,occurredAt:at});
    if(answered)await service.recordHumanReplySent({...scope,requestId:'human-'+sender,evidenceRef:'human-evidence-'+sender,occurredAt:new Date(+at+1000)});
    if(responded)await service.recordPersonReply({...scope,requestId:'new-in-'+sender,evidenceRef:'new-in-'+sender,occurredAt:new Date(+at+2000)});
    records.set(scope.conversationId,[
      {...scope,channel:'whatsapp',direction:'inbound',providerMessageId:'in-'+sender,senderRef:sender,recipientRef:binding.phoneNumberId,occurredAt:at.toISOString(),evidenceRef},
      {...scope,channel:'whatsapp',direction:'outbound',providerMessageId:'out-'+sender,senderRef:binding.phoneNumberId,recipientRef:sender,occurredAt:new Date(+at+1000).toISOString(),evidenceRef:'human-evidence-'+sender,messageType:answered?'text':'cn-menu:cn-'+'a'.repeat(32)+'-pt-v2',deliveryStatus:'sent',body:answered?'Como posso ajudar?':'4. Falar com atendente'}
    ]);
    return scope;
  };
  const idle=await create('synthetic-idle',false),human=await create('synthetic-human',true),quote=await create('synthetic-quote',false,true),answered=await create('synthetic-answered',true,true,true),responded=await create('synthetic-responded',true,false,true,true);
  const sweep=new WhatsAppIdleSessionSweep({registry,threads:store,messages:{async listConversation(q:any){return records.get(q.conversationId)??[];}} as any,replies:{async send(input:any){messagesSent.push(input);return {kind:'sent',providerMessageId:'test',messageId:'test'};}},now:()=>tick});
  assert.equal((await sweep.run(10)).closed,0);
  tick=new Date(+at+SESSION_IDLE_MS+2000);
  assert.equal((await sweep.run(10)).closed,1);
  assert.equal(messagesSent.length,0);
  assert.notEqual((await store.load(idle))?.status,'resolved');
  assert.equal((await store.load(answered))?.status,'resolved');
  assert.equal((await store.load(answered))?.supportContext?.product,'lumevia');
  assert.notEqual((await store.load(responded))?.status,'resolved');
  assert.equal((await store.load(human))?.status,'waiting_team');
  assert.notEqual((await store.load(quote))?.status,'resolved');
  assert.equal((await sweep.run(10)).closed,0);assert.equal(messagesSent.length,0);
  const reopened=await service.reopen({...answered,requestId:'restart-idle',evidenceRef:'new-message',occurredAt:new Date(+tick+10)});
  assert.equal(reopened.projection.mode,'human');
  assert.equal(reopened.projection.automatedSessionClosedAt,undefined);
  assert.equal(reopened.projection.humanIdleClosedAt,undefined);
  assert.equal(reopened.projection.supportContext?.product,'lumevia');
  const old=await create('synthetic-old',true,false,true);
  tick=new Date(+at+10*86400000);
  assert.equal((await sweep.run(10)).closed,1,'old answered threads are not excluded by the 48-hour boundary');
  assert.equal((await store.load(old))?.status,'resolved');
  assert.ok((await store.load(old))?.humanIdleClosedAt);
  assert.notEqual((await store.load(responded))?.status,'resolved');
  assert.equal(messagesSent.length,0);
  // Friday 18:00 BRT -> Monday 18:00 BRT. Weekend replies start counting Monday 00:00.
  const friday=await create('synthetic-friday',true,false,true,false,new Date('2026-12-11T20:59:59Z'));
  const sunday=await create('synthetic-sunday',true,false,true,false,new Date('2026-12-13T15:59:59Z'));
  const unanswered=await create('synthetic-unanswered-weekend',true,false,true,true,new Date('2026-12-11T20:59:59Z'));
  for(const time of ['2026-12-13T02:59:59Z','2026-12-14T02:59:59Z','2026-12-14T20:59:59Z']){
    tick=new Date(time);
    assert.equal((await sweep.run(10)).closed,0,time);
    const state=(await store.load(friday))!;
    assert.equal(await service.closeHumanIdleSession({...friday,requestId:'no-early-close',evidenceRef:'human-evidence-synthetic-friday',occurredAt:tick,expectedVersion:state.sourceEventCount}),null,time);
    assert.equal(state.status,'waiting_person');
  }
  tick=new Date('2026-12-14T21:00:00Z');
  assert.equal((await sweep.run(10)).closed,1);
  assert.equal((await store.load(friday))?.status,'resolved');
  assert.equal((await store.load(sunday))?.status,'waiting_person');
  tick=new Date('2026-12-15T02:59:59Z');
  assert.equal((await sweep.run(10)).closed,0);
  tick=new Date('2026-12-15T03:00:00Z');
  assert.equal((await sweep.run(10)).closed,1);
  assert.equal((await store.load(sunday))?.status,'resolved');
  assert.notEqual((await store.load(unanswered))?.status,'resolved');
  assert.equal(messagesSent.length,0);
}


// A voluntary close is different from inactivity, including legacy sales or
// human queues. The explicit request closes the chat, not any domain order.
{
  const {isCloseCommand}=await import('../core/routing/whatsappSessionLifecycle');
  for(const value of ['Encerrar','FINALIZAR!','Terminar','Fechar','Sair','Fim','Tchau','Até logo','quero encerrar a conversa','pode finalizar o atendimento','encerrar, por favor','End conversation','bye','Cerrar','Adiós']) assert.equal(isCloseCommand(value),true,value);
  for(const value of ['cancelar','cancelar pedido','quero cancelar a escala','encerrar orçamento','fim de semana','tchau música','fechar caixa','finalizar pagamento','não quero encerrar'])assert.equal(isCloseCommand(value),false,value);
  const phone='legacy-queue-voluntary-close';
  const start=await receive('Oi',50,undefined,phone);
  await commands.recordSupportContext({...start.scope,requestId:'wa-11-quote',evidenceRef:'old-quote',supportContext:{product:'lumevia',source:'website',topic:'sales'}});
  await commands.requestHumanReview({...start.scope,requestId:'wa-15-quote',evidenceRef:'old-quote',reasonCode:'lumevia_website_quote_received'});
  await commands.requestHumanReview({...start.scope,requestId:'wa-16-human',evidenceRef:'old-quote',reasonCode:'lumevia_human_requested'});
  const beforeGreeting=sent.size;
  const greeting=await receive('Oi',51,undefined,phone);
  await routing.route([greeting.event]);
  assert.equal(sent.size,beforeGreeting,'tracked lead waiting for a human must not receive a repeated generic menu or closing prompt');
  assert.equal((await threads.load(start.scope))?.status,'waiting_team');
  const close=await receive('Encerrar',52,undefined,phone);
  await routing.route([close.event]);
  assert.equal((await threads.load(start.scope))?.status,'resolved');
  assert.match([...sent.values()].at(-1)!,/Conversa encerrada/);
  assert.ok((await threads.readEvents(start.scope)).some(e=>e.payload.supportContext?.topic==='sales'));
}

{
  const {InMemoryConnectThreadStore}=await import('../core/inbox/threadStore');
  const {ConnectThreadCommandService}=await import('../core/inbox/threadService');
  const store=new InMemoryConnectThreadStore();
  const at=new Date('2026-12-01T12:00:00Z'),clock=new Date(+at+3600_000);
  const service=new ConnectThreadCommandService(store,()=>clock);
  for(let n=0;n<101;n++)await service.open({organizationId:'due-org',conversationId:'fresh-'+n,requestId:'new-'+n,evidenceRef:'new-'+n,channel:'whatsapp',occurredAt:clock});
  await service.open({organizationId:'due-org',conversationId:'due',requestId:'due',evidenceRef:'due',channel:'whatsapp',occurredAt:at});
  const rows=await store.listDueByOrganization({organizationId:'due-org',after:new Date(+at-23*3600_000).toISOString(),before:at.toISOString(),limit:100});
  assert.deepEqual(rows.map(x=>x.conversationId),['due']);
}

for (const [index, messageType, body, media, issue, reason] of [
  [201, 'unsupported', undefined, undefined, undefined, undefined],
  [202, 'location', '0, -51.2', undefined, undefined, 'whatsapp_content_human_review'],
  [203, 'reaction', '👍', undefined, undefined, undefined, undefined],
  [204, 'unknown', undefined, undefined, 131051, undefined],
  [205, 'unsupported', '[unsupported]', undefined, 131051, undefined],
  [206, 'unsupported', undefined, undefined, 131060, 'whatsapp_content_missing'],
  [207, 'image', undefined, { id: '1234' }, undefined, 'whatsapp_content_human_review'],
] as const) {
  const incoming = await receive('', index, undefined, `contact-${index}`);
  const { text: _text, ...base } = incoming.event;
  const event = { ...base, messageType, ...(issue ? { contentIssue: { code: issue } } : {}) };
  stored = { ...stored, messageType, body, media, contentIssue: event.contentIssue };
  const before = sent.size;
  await routing.route([event]);
  await routing.route([event]);
  const thread = await threads.load(incoming.scope);
  assert.equal(thread?.status === 'waiting_team', Boolean(reason), messageType);
  assert.equal(sent.size - before, reason === 'whatsapp_content_missing' ? 1 : 0, messageType);
  if (reason === 'whatsapp_content_missing') assert.match([...sent.values()].at(-1) ?? '', /Pode reenviar/);
  if (messageType === 'unknown' || issue === 131051) {
    assert.notEqual(thread?.mode, 'human', 'unsupported diagnostic must not disable routing');
    const next = await receive('Olá', index + 30, undefined, event.from);
    await routing.route([next.event]);
    assert.equal(sent.size, before + 1, 'valid follow-up still receives the usual menu');
  }
}

// A signed referral is retained for sales, but an unsupported notification is
// not an invitation to send a generic message, even if Meta redelivers it.
{
  const incoming = await receive('', 250, undefined, 'unsupported-tracked-ad-fixture');
  const evidenceRef = createMessageEvidenceRef('whatsapp', incoming.event.providerMessageId);
  await commands.recordSupportContext({...incoming.scope,requestId:'unsupported-ad-context',evidenceRef,supportContext:{product:'lumevia',source:'ad',topic:'sales'}});
  await commands.requestHumanReview({...incoming.scope,requestId:'unsupported-ad-review',evidenceRef,reasonCode:'support_lumevia_sales'});
  const event={...incoming.event,messageType:'unknown',text:undefined,lumeviaAd:true as const,contentIssue:{code:131051}};
  stored={...stored,messageType:'unknown',body:undefined,contentIssue:event.contentIssue};
  const before=sent.size;
  await routing.route([event]);
  await routing.route([event]);
  assert.equal(sent.size,before,'provider-only ad notice does not send an automatic reply');
  assert.equal((await threads.load(incoming.scope))?.supportContext?.product,'lumevia');
  assert.equal((await threads.load(incoming.scope))?.status,'waiting_team','tracked lead remains visible for human review');
}

// Calendar boundary regression: UTC rollover is not the Sao Paulo weekday rollover.
{
  const {humanIdleWeekdayCutoff}=await import('../core/inbox/humanIdleWeekdayPolicy');
  const cases:[string,string|null][]=[
    ['2026-12-12T02:59:59.999Z','2026-12-11T02:59:59.999Z'],
    ['2026-12-12T03:00:00.000Z',null],
    ['2026-12-14T02:59:59.999Z',null],
    ['2026-12-14T03:00:00.000Z','2026-12-11T03:00:00.000Z'],
    ['2026-12-14T21:00:00.000Z','2026-12-11T21:00:00.000Z'],
    ['2026-12-15T03:00:00.000Z','2026-12-14T03:00:00.000Z'],
    ['2027-01-04T15:00:00.000Z','2027-01-01T15:00:00.000Z'],
  ];
  for(const [now,expected] of cases)assert.equal(humanIdleWeekdayCutoff(Date.parse(now)),expected===null?null:Date.parse(expected),now);
}


// A tracked app lead with an ambiguous question must not see the public picker.
{
 const tracked=await receive('MusicScale e NestFinance',200,undefined,'tracked-ambiguous-fixture');
 await commands.recordSupportContext({...tracked.scope,requestId:'tracked-app-context-fixture',evidenceRef:createMessageEvidenceRef('whatsapp',tracked.event.providerMessageId),supportContext:{product:'nestfinance',source:'app',topic:'help'}});
 const before=sent.size,menusBefore=menuOutbox.length;
 await routing.route([tracked.event]);
 assert.equal(sent.size,before+1);
 assert.equal(menuOutbox.length,menusBefore);
 assert.match([...sent.values()].at(-1)!,/sua dúvida é sobre NestFinance/);
 assert.doesNotMatch([...sent.values()].at(-1)!,/MusicScale|Lumévia/);
 assert.equal((await threads.load(tracked.scope))?.supportContext?.source,'app');
}


// Finance contextual intake must not intercept a legacy product menu choice.
{
  const phone='finance-numeric-menu-fixture';
  const start=await receive('Oi',301,undefined,phone);
  await commands.recordSupportContext({...start.scope,requestId:'finance-context-fixture',evidenceRef:createMessageEvidenceRef('whatsapp',start.event.providerMessageId),supportContext:{product:'nestfinance',source:'app',topic:'help'}});
  const {connectProductMenu}=await import('../core/routing/connectProductMenu');
  const menu=connectProductMenu('b'.repeat(64),'pt-BR');
  const parent={...start.scope,channel:'whatsapp',direction:'outbound',senderRef:'phone',recipientRef:phone,providerMessageId:'finance-menu-fixture',occurredAt:clock.toISOString(),deliveryStatus:'sent',messageType:'cn-menu:'+menu.interactive.menuId,body:menu.text};
  const history=[
    ...['Paguei 120 de energia','Recebi 50 de doação'].map((body,i)=>({...start.scope,channel:'whatsapp',direction:'inbound',senderRef:phone,recipientRef:'phone',providerMessageId:'finance-history-'+i,occurredAt:new Date(+clock-(i+1)*60000).toISOString(),messageType:'text',body})),
    parent,
  ];
  const replies:string[]=[];
  const financeRouter=new WhatsAppProductRouting({registry,routes,threads,now:()=>clock,financeContextualIntakeEnabled:true,
    messages:{async getByProviderMessageId(){return stored;},async listConversation(){return history;}} as unknown as ConnectMessageContentStore,
    replies:{async send(i){replies.push(i.requestId);return {kind:'sent',providerMessageId:'accepted',messageId:'id'};}},
    directory:{async list(){return [];},async verify(){return false;}},
  });
  const choice=await receive('2',302,undefined,phone);
  stored={...stored,channel:'whatsapp',recipientRef:'phone',providerMessageId:choice.event.providerMessageId,messageType:'text'};
  await financeRouter.route([choice.event]);
  assert.equal((await threads.load(choice.scope))?.supportContext?.product,'musicscale');
  assert.ok(!replies.some(id=>id.startsWith('finance-context-')),'numeric menu choice must not produce a finance question');
}


// Integration: an actual intake prompt binds a later yes to its provider ID,
// with no domain mutation and no response to a different contact's context.
{
  const {applyFinanceIntake}=await import('../core/routing/nestFinanceIntakeContinuation');
  type FinanceState=import('../core/routing/nestFinanceIntakeContinuation').FinanceIntakeState;
  const dialogue=new Map<string,FinanceState>();
  const history: any[]=[];
  const replies:{id:string;text:string}[]=[];
  const financeRoutes:ProductRouteStore={...routes,async advanceFinanceIntake(input,at){
    const key=routingId(input.organizationId,input.conversationId);
    const result=applyFinanceIntake(dialogue.get(key)??null,input,at);
    dialogue.set(key,result.state);
    return result.decision;
  }};
  const financeRouter=new WhatsAppProductRouting({registry,routes:financeRoutes,threads,now:()=>clock,financeContextualIntakeEnabled:true,
    messages:{async getByProviderMessageId(){return stored;},async listConversation(scope){return history.filter(m=>m.organizationId===scope.organizationId&&m.conversationId===scope.conversationId);}} as unknown as ConnectMessageContentStore,
    replies:{async send(i){const providerMessageId='provider-'+i.requestId;replies.push({id:i.requestId,text:i.text});history.push({...i,providerMessageId,channel:'whatsapp',direction:'outbound',senderRef:i.phoneNumberId,recipientRef:i.recipientPhone,deliveryStatus:'sent',messageType:'text',body:i.text,occurredAt:clock.toISOString()});return {kind:'sent',providerMessageId,messageId:'id'};}},
    directory:{async list(){return [];},async verify(){return false;}},
  });
  const phone='finance-continuation-fixture';
  const first=await receive('Contagem de dízimos e ofertas',310,undefined,phone);
  stored={...stored,channel:'whatsapp',recipientRef:'phone',providerMessageId:first.event.providerMessageId,messageType:'text'};
  await financeRouter.route([first.event]);
  assert.match(replies.at(-1)!.text,/conferir a contagem/);
  assert.equal((await threads.load(first.scope))?.supportContext?.product,'nestfinance');
  const key=routingId(first.scope.organizationId,first.scope.conversationId);
  assert.equal(dialogue.get(key)?.pending.length,1);
  const answer=await receive('sim',311,undefined,phone);
  stored={...stored,channel:'whatsapp',recipientRef:'phone',providerMessageId:answer.event.providerMessageId,messageType:'text'};
  await financeRouter.route([answer.event]);
  assert.match(replies.at(-1)!.text,/sessão autorizada/);
  assert.equal(dialogue.get(key)?.pending.length,0);
  assert.ok(replies.at(-1)!.id.startsWith('finance-continuation-'));
  const other=await receive('sim',312,undefined,'finance-other-contact');
  stored={...stored,channel:'whatsapp',recipientRef:'phone',providerMessageId:other.event.providerMessageId,messageType:'text'};
  const beforeOther=replies.filter(r=>r.id.startsWith('finance-continuation-')).length;
  await financeRouter.route([other.event]);
  assert.equal(replies.filter(r=>r.id.startsWith('finance-continuation-')).length,beforeOther);
  const human=await receive('Contagem de dízimos e ofertas',313,undefined,'finance-human-owned');
  stored={...stored,channel:'whatsapp',recipientRef:'phone',providerMessageId:human.event.providerMessageId,messageType:'text'};
  await commands.requestHumanReview({...human.scope,requestId:'finance-human-review-fixture',evidenceRef:createMessageEvidenceRef('whatsapp',human.event.providerMessageId),reasonCode:'operator_review'});
  const beforeHuman=replies.filter(r=>r.id.startsWith('finance-context-')).length;
  await financeRouter.route([human.event]);
  assert.equal(replies.filter(r=>r.id.startsWith('finance-context-')).length,beforeHuman);
}


// Credits use explicit app selection and a fresh linked projection; do not
// consume ordinary finance messages or reply after operator takeover.
{
 const outputs:{id:string;text:string}[]=[];let reads=0,expired=false;
 const creditRouter=new WhatsAppProductRouting({registry,routes,threads,now:()=>clock,
   creditPreview:async()=>{reads++;return {text:'MusicScale\nMensagens: 186',validUntilMs:+clock+(expired?-1:10000)};},
   messages:{async getByProviderMessageId(){return stored;},async listConversation(){return [];}} as unknown as ConnectMessageContentStore,
   replies:{async send(i){outputs.push({id:i.requestId,text:i.text});return {kind:'sent',providerMessageId:'accepted',messageId:'id'};}},
   directory:{async list(){return [];},async verify(){return false;}},
 });
 const run=async(text:string,n:number,phone:string)=>{
  const fixture=await receive(text,n,undefined,phone);
  stored={...stored,channel:'whatsapp',recipientRef:'phone',providerMessageId:fixture.event.providerMessageId,messageType:'text'};
  await creditRouter.route([fixture.event]);
  return fixture;
 };
 await run('Saldo de créditos Connect MusicScale',401,'credit-fixture-1');
 assert.equal(reads,1);assert.match(outputs.at(-1)!.text,/186/);
 assert.ok(outputs.at(-1)!.id.startsWith('connect-credit-read-'));
 await run('Saldo NestFinance',402,'credit-fixture-2');assert.equal(reads,1);
 expired=true;await run('Saldo Connect MusicScale',403,'credit-fixture-3');
 assert.equal(reads,2);assert.doesNotMatch(outputs.at(-1)!.text,/186/);
 const human=await receive('Saldo Connect MusicScale',404,undefined,'credit-fixture-4');
 stored={...stored,channel:'whatsapp',recipientRef:'phone',providerMessageId:human.event.providerMessageId,messageType:'text'};
 await commands.requestHumanReview({...human.scope,requestId:'credit-human-review-fixture',evidenceRef:createMessageEvidenceRef('whatsapp',human.event.providerMessageId),reasonCode:'operator_review'});
 await creditRouter.route([human.event]);assert.equal(reads,2);
}
