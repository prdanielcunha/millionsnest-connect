import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { normalizeWhatsAppWebhookEnvelope, type WhatsAppInboundMessage } from '../core/channels/whatsappOfficial';
import { MetaWhatsAppProvider } from '../core/channels/metaWhatsAppProvider';
import { WhatsAppConnectionRegistry } from '../core/channels/whatsappConnectionRegistry';
import { createConversationIdFromChannelIdentity } from '../core/inbox/messageContentStore';
import { FirestoreProductRouteStore } from '../core/routing/firestoreProductRouteStore';
import { routeProduct } from '../core/routing/productRouting';
import { WhatsAppAssistOrchestrator } from '../core/runtime/whatsappAssistOrchestrator';
import { applyMusicDialogue, type MusicDialogueState, type MusicDialogueInput } from '../core/runtime/whatsappMusicDialogue';
import { ConnectCoreService } from '../core/runtime/connectCore';

const origin = '2026-11-29T17:00:00Z';
let nowMs = Date.parse(origin);
const scope = { organizationId: 'test-org', conversationId: 'test-conversation' };
const input = (question: string, eventId: string, locale: MusicDialogueInput['locale'] = 'pt-BR'): MusicDialogueInput =>
  ({ ...scope, question, eventId, locale, occurredAt: new Date(nowMs).toISOString() });

const utterances: Array<{ expected: RegExp; messages: string[] }> = [
  { expected: /próxima escala/i, messages: [
    'Poderia informar minha próxima escala, por favor?', 'Qual é a escala que vem agora?',
    'Qual a escala que vem aí?', 'Qual escala vai vir depois?', 'Quando vou tocar?', 'Que dia eu canto?',
    'Qnd q vou tocar?', 'q dia vou cantar', 'Tem algo pra mim no louvor? quando eu sirvo?',
    'Quando é minha vez no louvor?', 'to escalado?', 'tô na escala?', 'tô na ecsala?',
    'ql minha prox esc', 'oq tem pra mim na proixma escla?', 'prx eskala pfv',
  ] },
  { expected: /escala de hoje/i, messages: [
    'Pode me informar a escala de hoje?', 'ql ecsala hj', 'eu vou tocar hj?', 'tô escalado hj?',
    'eu canto hoje?', 'Hoje eu ministro no louvor?', 'qual escaala de hje', 'Tem esc hoje?',
  ] },
  { expected: /escala de amanhã/i, messages: [
    'Gostaria de consultar a minha escala de amanhã.', 'escala amn pfv', 'amanhaa eu canto?',
    'vou tocar amanhã', 'amanhã tô esclado', 'vou servir amanhã?',
  ] },
  { expected: /repertório/i, messages: [
    'Qual é o repertório previsto?', 'manda o repertoro', 'Quais louvores vamos cantar hoje?',
    'o que vamos tocar?', 'o que a gente vai cantar?', 'Set list pf', 'Lista dos louvores', 'quais músicas vou tocar?',
  ] },
  { expected: /tom de “Meu Alvo”/i, messages: [
    'Poderia conferir o tom do louvor Meu Alvo?', 'qual tom de Meu Alvo?',
    'tom Meu Alvo', 'em q tom Meu Alvo', 'tommm de Meu Alvo pfv', 'Qual o tom da música “Meu Alvo”?',
  ] },
  { expected: /cifra de “Meu Alvo”/i, messages: [
    'envia a cifra de Meu Alvo', 'manda a sifra Meu Alvo', 'cifa de Meu Alvo?', 'Quais os acordes de Meu Alvo?',
  ] },
  { expected: /letra de “Meu Alvo”/i, messages: [
    'Você pode me enviar a letra de Meu Alvo?', 'ltera Meu Alvo', 'letr de Meu Alvo pfv', 'Gostaria da letra da música Meu Alvo',
  ] },
  { expected: /status da sua presença/i, messages: [
    'Como está minha confirmação de presença?', 'já dei ok?', 'já respondi à escala?', 'qual minha precensa?',
    'vc sabe se já confirmei?', 'qual o status do meu aceite?', 'já confirmei a presença hoje?',
  ] },
];
let count = 0;
for (const { expected, messages } of utterances) {
  for (const text of messages) {
    const result = applyMusicDialogue(null, input(text, 'a'), nowMs);
    assert.equal(result.decision?.kind, 'prompt', text);
    assert.match(result.decision?.kind === 'prompt' ? result.decision.text : '', expected, text);
    assert.match(result.decision?.kind === 'prompt' ? result.decision.text : '', /Responda Sim ou Não/, text);
    count++;
  }
}
assert.equal(routeProduct('ql ecsala hj', null, nowMs).product, 'musicscale');
assert.equal(routeProduct('reppertorio pfv', null, nowMs).product, 'musicscale');
assert.equal(routeProduct('quero saber meu dízimo', null, nowMs).product, 'nestfinance');

let state: MusicDialogueState | null = null;
let event = 0;
const say = (text: string, eventId = String(++event)) => {
  const result = applyMusicDialogue(state, input(text, eventId), nowMs);
  state = result.state;
  return result.decision;
};
const prompt = (text: string, pattern: RegExp) => {
  const response = say(text);
  assert.equal(response?.kind, 'prompt', text);
  assert.match(response?.kind === 'prompt' ? response.text : '', pattern, text);
};
prompt('oi', /Outro assunto/);
prompt('ql escala hj', /escala de hoje.*Sim ou Não/);
prompt('n', /9\. Outro assunto/);
prompt('5', /nome da música/);
prompt('Meu Alvo', /tom de “Meu Alvo”/);
assert.deepEqual(say('isso mesmo', 'approved'), { kind: 'query', question: 'tom de Meu Alvo', locale: 'pt-BR' });
assert.deepEqual(say('qualquer', 'approved'), { kind: 'query', question: 'tom de Meu Alvo', locale: 'pt-BR' });
prompt('sim', /Sobre o que você quer perguntar/);
prompt('3', /data completa/);
prompt('06/12/2026', /06\/12\/2026.*Sim ou Não/);
nowMs += 16 * 60_000;
prompt('sim', /Ainda não consegui entender/);
prompt('9', /seu jeito/);
prompt('qnd vou cantar', /próxima escala/);
assert.equal(say('trocar igreja')?.kind, 'link');
prompt('pode sim', /Outro assunto/);
prompt('Qual a escala do João?', /Outro assunto/);
prompt('escala hoje e amanhã', /Outro assunto/);
prompt('apaga minha escala', /Outro assunto/);
assert.throws(() => applyMusicDialogue(state, { ...input('sim', 'target'), organizationId: 'foreign' }, nowMs), /SCOPE_MISMATCH/);
const english = applyMusicDialogue(null, input('What is my next schedule?', 'english', 'en-US'), nowMs).decision;
assert.match(english?.kind === 'prompt' ? english.text : '', /next schedule.*Yes or No/);
const spanish = applyMusicDialogue(null, input('Cuál es mi próximo turno?', 'spanish', 'es-ES'), nowMs).decision;
assert.match(spanish?.kind === 'prompt' ? spanish.text : '', /próximo turno.*Sí o No/);

for (const [question, language, label, confirmation] of [
  ['Minhas próximas escalas', 'pt-BR', /suas próximas escalas/i, 'sim'],
  ['What are my upcoming schedules?', 'en-US', /your upcoming schedules/i, 'yes'],
  ['Cuáles son mis próximos turnos?', 'es-ES', /tus próximos turnos/i, 'sí'],
] as const) {
  const result = applyMusicDialogue(null, input(question, 'upcoming-request', language), nowMs);
  assert.equal(result.decision?.kind, 'prompt', question);
  assert.match(result.decision?.kind === 'prompt' ? result.decision.text : '', label);
  const confirmed = applyMusicDialogue(result.state, { ...input(confirmation, 'upcoming-confirm', language), occurredAt: new Date(nowMs + 1000).toISOString() }, nowMs + 1000);
  assert.deepEqual(confirmed.decision, { kind: 'query', question: 'minhas próximas escalas', locale: language });
}

const sender = '5543999000000';
const phoneNumberId = '87940';
const channelOrg = 'test-connection-org';
const conversationId = createConversationIdFromChannelIdentity({ organizationId: channelOrg, connectionRef: 'primary', channel: 'whatsapp', channelUserId: sender });
const providerMessageId = 'wamid.audio';
const envelope = normalizeWhatsAppWebhookEnvelope({ object: 'whatsapp_business_account', entry: [{ changes: [{ value: {
  metadata: { phone_number_id: phoneNumberId },
  messages: [{ from: sender, id: providerMessageId, type: 'audio', timestamp: String(Math.floor(nowMs / 1000)), audio: { id: '12345', mime_type: 'audio/ogg; codecs=opus' }, text: { body: 'fake injected text' } }],
} }] }] });
assert.equal(envelope.length, 1);
assert.equal((envelope[0] as WhatsAppInboundMessage).audioMediaId, '12345');
assert.equal((envelope[0] as WhatsAppInboundMessage).text, undefined);

const fetchCalls: string[] = [];
const ogg = Buffer.from('OggSfake-audio-for-transport');
const mediaProvider = new MetaWhatsAppProvider({ accessToken: 'test-token', graphApiVersion: 'v26.0', fetchImpl: async (url, init) => {
  fetchCalls.push(String(url));
  assert.equal(init?.redirect, 'error');
  if (String(url).startsWith('https://graph.facebook.com/')) return Response.json({
    id: '12345', file_size: ogg.byteLength, mime_type: 'audio/ogg', url: 'https://lookaside.fbsbx.com/whatsapp_business/attachments/safe',
  });
  return new Response(new Uint8Array(ogg), { headers: { 'Content-Type': 'audio/ogg' } });
} });
assert.deepEqual(await mediaProvider.downloadVoiceMessage(phoneNumberId, '12345'), ogg);
assert.ok(fetchCalls[0].endsWith('12345?phone_number_id=87940'));
const foreignProvider = new MetaWhatsAppProvider({ accessToken: 'test-token', graphApiVersion: 'v26.0', fetchImpl: async url => {
  assert.ok(String(url).startsWith('https://graph.facebook.com/'));
  return Response.json({ id: '12345', file_size: 90, mime_type: 'audio/ogg', url: 'https://external.example/audio' });
} });
await assert.rejects(() => foreignProvider.downloadVoiceMessage(phoneNumberId, '12345'), /ORIGIN_DENIED/);

const documents = new Map<string, { updateTime: string; fields: Record<string, { stringValue?: string; timestampValue?: string }> }>();
let revision = 0;
const store = new FirestoreProductRouteStore('test-project', async (resource, init) => {
  const url = new URL(String(resource));
  const previous = documents.get(url.pathname);
  if (init?.method === 'PATCH') {
    if (previous ? url.searchParams.get('currentDocument.updateTime') !== previous.updateTime : url.searchParams.get('currentDocument.exists') !== 'false') {
      return Response.json({ error: { status: 'FAILED_PRECONDITION' } }, { status: 400 });
    }
    const doc = { ...JSON.parse(String(init.body)), updateTime: String(++revision) };
    documents.set(url.pathname, doc);
    return Response.json(doc);
  }
  return previous ? Response.json(previous) : new Response(null, { status: 404 });
}, { getAccessToken: async () => 'fake' });

const voicePool = { organizationId: 'voice-test-org', phoneNumberId: '550000', eventId: 'first' };
assert.equal(await store.reserveMusicVoice(voicePool, nowMs), 'reserved');
assert.equal(await store.reserveMusicVoice(voicePool, nowMs), 'duplicate');
for (let n = 1; n < 59; n++) {
  assert.equal(await store.reserveMusicVoice({ ...voicePool, eventId: `earlier-${n}` }, nowMs), 'reserved');
}
const lastVoiceSlots = await Promise.all([
  store.reserveMusicVoice({ ...voicePool, eventId: 'race-a' }, nowMs),
  store.reserveMusicVoice({ ...voicePool, eventId: 'race-b' }, nowMs),
]);
assert.deepEqual(lastVoiceSlots.sort(), ['limit', 'reserved']);
assert.equal(await store.reserveMusicVoice({ ...voicePool, eventId: 'next-period' }, nowMs + 32 * 86_400_000), 'reserved');

const replies: string[] = [];
let toolCalls = 0;
let transcriptions = 0;
let bindingAllowed = true;
const originals = new Map<string, WhatsAppInboundMessage>();
const nativeOutbox: any[] = [];
const core = new ConnectCoreService({ async resolve() { return { status: 'resolved', context: {
  actorUid: 'authorized-user', organizationId: 'church', organizationRole: 'member', systemRole: null,
  globalAccess: false, capabilities: [], permissions: ['scales.read'], appAccess: { musicscale: true },
} }; } }, { async getNextSchedule(request) {
  toolCalls++;
  assert.equal(request.organizationId, 'church');
  assert.equal(request.scheduleScope, 'today');
  return { status: 'success', auditId: 'test-audit', data: { schedules: [] }, humanSummary: 'Você tem uma escala hoje.' };
} }, { async record() {} });
const orchestrator = new WhatsAppAssistOrchestrator({
  registry: new WhatsAppConnectionRegistry([{ organizationId: channelOrg, phoneNumberId, connectionRef: 'primary', enabled: true }]),
  musicDialogue: store,
  voice: {
    download: (number, mediaId) => mediaProvider.downloadVoiceMessage(number, mediaId),
    transcribe: async audio => { transcriptions++; assert.deepEqual(audio, ogg); return 'Ql ecsala hj?'; },
  },
  core,
  messageStore: { async getByProviderMessageId({ providerMessageId: id }: { providerMessageId: string }) {
    const outbound = nativeOutbox.find(message => message.providerMessageId === id);
    if (outbound) return outbound;
    const message = originals.get(id);
    return message ? {
      organizationId: channelOrg, conversationId, direction: 'inbound', senderRef: sender, recipientRef: phoneNumberId,
      channel: 'whatsapp', providerMessageId: id, occurredAt: new Date(Number(message.timestamp) * 1000).toISOString(),
      messageType: message.messageType, body: message.text,
    } : null;
  }, async listConversation() { return nativeOutbox; } } as any,
  bindingStore: { async get() { return bindingAllowed ? { grantRef: 'ref', grantSecret: 'secret', targetOrganizationId: 'church', expiresAtMs: nowMs + 10_000 } : null; } } as any,
  hubClient: { async exchangeGrant() { return { organizationId: 'church', userId: 'authorized-user', customToken: 'token' }; } } as any,
  tokenExchanger: { async exchange() { return 'id-token'; } } as any,
  replyService: { async send(message: { text: string; interactive?: { menuId: string; rows: { id: string; title: string }[] } }) { replies.push(message.text); if (message.interactive) nativeOutbox.push({ organizationId: channelOrg, conversationId, channel: 'whatsapp', direction: 'outbound', senderRef: phoneNumberId, recipientRef: sender, occurredAt: new Date(nowMs).toISOString(), providerMessageId: 'native-' + nativeOutbox.length, messageType: 'ms-menu:' + message.interactive.menuId, interactive: message.interactive }); } } as any,
  now: () => new Date(nowMs),
  linkRootSecret: 'test-root-secret-with-more-than-thirty-two-characters',
  publicOrigin: 'https://connect.millionsnest.com',
});

const audio = envelope[0] as WhatsAppInboundMessage;
originals.set(providerMessageId, audio);
await orchestrator.afterIngest(await orchestrator.prepareVoiceEvents(envelope));
assert.equal(transcriptions, 1);
assert.equal(toolCalls, 0);
assert.match(replies.at(-1)!, /escala de hoje.*Sim ou Não/);
assert.equal((await orchestrator.prepareVoiceEvents(envelope)).length, 0);
assert.equal(transcriptions, 1);
nowMs += 1_000;
const approval = { ...audio, messageType: 'text', audioMediaId: undefined, providerMessageId: 'wamid.yes', timestamp: String(Math.floor(nowMs / 1000)), text: 'Simm!' };
originals.set(approval.providerMessageId, approval);
await orchestrator.afterIngest([approval]);
assert.equal(toolCalls, 1);
assert.match(replies.at(-1)!, /Você tem uma escala hoje/);
const actionId = createHash('sha256').update(approval.providerMessageId).digest('hex').slice(0, 32);
assert.equal((await store.readMusicAction({ organizationId: channelOrg, conversationId, eventId: actionId }, nowMs))?.kind, 'query');
assert.ok([...documents.values()].every(doc => !doc.fields.recordJson.stringValue?.includes('Ql ecsala hj?')));
const beforeUnlinked = fetchCalls.length;
bindingAllowed = false;
const unlinked = { ...audio, providerMessageId: 'wamid.unlinked', timestamp: approval.timestamp };
originals.set(unlinked.providerMessageId, unlinked);
assert.deepEqual(await orchestrator.prepareVoiceEvents([unlinked]), [unlinked]);
await store.decide({ organizationId: channelOrg, conversationId, eventId: 'select-music', occurredAt: new Date(nowMs).toISOString(), text: 'MusicScale' }, nowMs);
await orchestrator.prepareVoiceEvents([unlinked]);
assert.equal(fetchCalls.length, beforeUnlinked);
assert.match(replies.at(-1)!, /primeiro vincule sua conta/);
console.log(`MusicScale WhatsApp dialogue passed: ${count} question variants, confirmation, retries, expiry, tenant routing and simulated voice.`);


// Numeric choices are scoped to the active menu; actual write workflows remain
// protected by the existing domain authorization and explicit confirmation.
{
  const start = applyMusicDialogue(null, input('menu', 'real-menu'), nowMs);
  assert.match(start.decision?.kind === 'prompt' ? start.decision.text : '', /10\. Ver escalas anteriores ou clonar[\s\S]*11\. Registrar minha presença/);
  const history = applyMusicDialogue(start.state, input('10', 'real-history'), nowMs);
  assert.equal(history.state.pending?.kind, 'history-confirm');
  assert.equal(applyMusicDialogue(history.state, input('sim', 'real-history-confirm'), nowMs).decision?.kind, 'history');
  const attendance = applyMusicDialogue(start.state, input('11', 'real-attendance'), nowMs);
  assert.equal(attendance.decision?.kind, 'attendance-preview');
  const song = applyMusicDialogue(start.state, input('5', 'real-song'), nowMs);
  const wrongNumber = applyMusicDialogue(song.state, input('11', 'wrong-menu'), nowMs);
  assert.equal(wrongNumber.state.pending?.kind, 'song');
  assert.equal(wrongNumber.decision?.kind, 'prompt');
  const confirmation = applyMusicDialogue(start.state, input('2', 'read-next'), nowMs);
  const wrongConfirmation = applyMusicDialogue(confirmation.state, input('5', 'wrong-confirmation'), nowMs);
  assert.equal(wrongConfirmation.state.pending?.kind, 'confirmation');
  const reset = applyMusicDialogue(history.state, input('menu', 'history-reset'), nowMs);
  assert.equal(reset.state.pending?.kind, 'menu');
  assert.notEqual(applyMusicDialogue(reset.state, input('sim', 'old-confirm'), nowMs).decision?.kind, 'history');
  for (const locale of ['en-US', 'es-ES'] as const) {
    const localized = applyMusicDialogue(null, input('menu', 'localized-' + locale, locale), nowMs);
    const choice = applyMusicDialogue(localized.state, input('11', 'localized-attendance-' + locale, locale), nowMs);
    assert.equal(choice.decision?.kind, 'attendance-preview');
  }
}


// Native options are tied to a persisted dialogue event and its exact step.
{
  const id = (n: number) => createHash('sha256').update(String(n)).digest('hex').slice(0, 32);
  const first = applyMusicDialogue(null, input('menu', id(101)), nowMs);
  assert.equal(first.decision?.kind, 'prompt');
  if (first.decision?.kind !== 'prompt') throw Error('Missing native menu');
  assert.equal(first.decision.interactive?.rows.length, 7);
  const pick = (previous: MusicDialogueState, n: number, selectionId: string) => applyMusicDialogue(previous, { ...input('menu', id(n)), selectionId }, nowMs);
  const row = first.decision.interactive!.rows[1];
  const songs = pick(first.state, 102, row.id);
  assert.equal(songs.state.pending?.kind, 'category');
  assert.equal(songs.decision?.kind, 'prompt');
  if (songs.decision?.kind !== 'prompt') throw Error('Missing songs menu');
  assert.equal(songs.decision.interactive?.rows.length, 5);
  const key = pick(songs.state, 103, songs.decision.interactive!.rows[1].id);
  assert.equal(key.state.pending?.kind, 'song');
  const stale = pick(songs.state, 104, row.id);
  assert.equal(stale.state.pending?.kind, 'menu');
  assert.equal(stale.decision?.kind, 'prompt');
  const attendance = pick(first.state, 105, first.decision.interactive!.rows[2].id);
  assert.equal(attendance.state.pending?.kind, 'category');
  const preview = applyMusicDialogue(attendance.state, input('2', id(106)), nowMs);
  assert.equal(preview.decision?.kind, 'attendance-preview');
  const history = pick(first.state, 107, first.decision.interactive!.rows[3].id);
  assert.equal(history.state.pending?.kind, 'history-confirm');
  if (history.decision?.kind !== 'prompt') throw Error('Missing history confirmation');
  assert.equal(history.decision.interactive?.rows.length, 3);
  assert.equal(pick(history.state, 108, history.decision.interactive!.rows[0].id).decision?.kind, 'history');
}


// Integration with the actual orchestrator's 32-character event digest and
// persisted outbound parent; a native tap must make the same real tool call.
{
  bindingAllowed = true;
  const nativeInbound = async (name: string, text: string, selected?: { id: string; title: string; parentMessageId: string }) => {
    nowMs += 1000;
    const evt = { ...audio, audioMediaId: undefined, messageType: selected ? 'interactive' : 'text',
      providerMessageId: 'wamid.native-' + name, timestamp: String(Math.floor(nowMs / 1000)), text,
      ...(selected ? { interactiveReply: selected } : {}) };
    originals.set(evt.providerMessageId, evt);
    await orchestrator.afterIngest([evt]);
  };
  await nativeInbound('menu', 'menu');
  const home = nativeOutbox.at(-1);
  assert.ok(home?.interactive.rows.length === 7);
  await nativeInbound('category', 'menu', { ...home.interactive.rows[0], parentMessageId: home.providerMessageId });
  const schedule = nativeOutbox.at(-1);
  assert.notEqual(schedule.providerMessageId, home.providerMessageId);
  await nativeInbound('today', 'menu', { ...schedule.interactive.rows[0], parentMessageId: schedule.providerMessageId });
  const confirm = nativeOutbox.at(-1);
  assert.equal(confirm.interactive.rows.length, 3);
  const before = toolCalls;
  await nativeInbound('obsolete', 'menu', { ...home.interactive.rows[0], parentMessageId: home.providerMessageId });
  assert.equal(toolCalls, before);
  await nativeInbound('confirm', 'menu', { ...confirm.interactive.rows[0], parentMessageId: confirm.providerMessageId });
  assert.equal(toolCalls, before + 1);
}


// Native result menus are persisted with the actual choices, not inferred from
// user-visible text. A selected row maps to the corresponding domain record.
{
  const id = (n: number) => createHash('sha256').update('result-' + n).digest('hex').slice(0,32);
  const scoped = { organizationId: 'result-org', conversationId: 'result-chat' };
  const send = (n: number, question: string, selectionId?: string) => store.advanceMusicDialogue({ ...scoped, question, locale: 'pt-BR', eventId: id(n), occurredAt: new Date(nowMs + n*1000).toISOString(), selectionId }, nowMs + n*1000);
  await send(1, 'escalas passadas');
  assert.equal((await send(2, 'sim'))?.kind, 'history');
  const choices = Array.from({length: 6}, (_, i) => ({ id: 'scale-' + i, revision: 'rev', date: '2026-11-15', time: '19:30', event: 'Culto ' + i, location: 'Cambé', songCount: 3, hasBand: true }));
  const scope = {...scoped,eventId:id(2)};
  await store.completeMusicLookup(scope,{kind:'history-select',choices,actorUid:'leader',targetOrganizationId:'church'},'Escalas encontradas',nowMs+2000);
  const history = await store.readMusicAction(scope, nowMs+2000);
  assert.equal(history?.kind,'prompt');
  if (history?.kind !== 'prompt') throw Error('Missing history');
  assert.equal(history.interactive?.rows.length,8);
  assert.equal(history.interactive?.rows[0].description,'Culto 0 · Cambé');
  const date = await send(3,'menu',history.interactive!.rows[6].id);
  assert.match(date?.kind === 'prompt' ? date.text : '',/DD\/MM\/AAAA/);
  const search = await send(4,'15/11/2026');
  assert.equal(search?.kind,'prompt');
  assert.deepEqual(await send(5,'sim'),{kind:'history',date:'2026-11-15',locale:'pt-BR'});
  await send(6,'menu');
  assert.equal((await send(7,'responder à escala'))?.kind,'attendance-preview');
  const target = {id:'s1',date:'2026-12-12',time:'19:30',actorUid:'user1',organizationId:'church'};
  const previewScope = {...scoped,eventId:id(7)};
  await store.completeMusicLookup(previewScope,{kind:'attendance-choice',target},'Como você quer responder?',nowMs+7000);
  const preview = await store.readMusicAction(previewScope,nowMs+7000);
  assert.equal(preview?.kind,'prompt');
  if (preview?.kind !== 'prompt') throw Error('Missing attendance');
  assert.deepEqual(preview.interactive?.rows.map(row=>row.title),['Vou participar','Talvez','Não posso ir']);
  const confirm = await send(8,'menu',preview.interactive!.rows[1].id);
  assert.equal(confirm?.kind,'prompt');
  if (confirm?.kind !== 'prompt') throw Error('Missing confirmation');
  const saved = await send(9,'menu',confirm.interactive!.rows[0].id);
  assert.equal(saved?.kind,'attendance-save');
  if(saved?.kind === 'attendance-save') assert.equal(saved.status,'maybe');
}
