import {testHubPricing} from './hubLumeviaPricing.test';
import { testLumeviaPricingStore } from './lumeviaPricingStore.test';
import { readFileSync } from 'node:fs';
import { LUMEVIA_PRICES, LUMEVIA_PRICING_VERSION, LUMEVIA_CATALOG, LUMEVIA_REFERENCE } from '../core/routing/lumeviaPricing';
import assert from 'node:assert/strict';
import express from 'express';
import { LUMEVIA_WEBSITE_QUOTE_GREETING, lumeviaSupportContext, lumeviaMenuChoice, lumeviaSalesReply, lumeviaContinuationAllowed } from '../core/routing/lumeviaSales';
import { SUPPORT_PRODUCTS, SUPPORT_TOPICS, additionalPublicSupportContext, parseSupportContext, supportMarker, supportQueueReply, supportDescription, supportResendReply } from '../core/routing/supportIntake';
import { createPublicSupportContactHttpHandler } from '../core/routing/publicSupportContactHttpHandler';
import { WhatsAppInboxIngestor } from '../core/inbox/whatsappInboxIngestor';
import { WhatsAppConnectionRegistry } from '../core/channels/whatsappConnectionRegistry';
import { InMemoryConnectThreadStore } from '../core/inbox/threadStore';
import { ConnectThreadCommandService } from '../core/inbox/threadService';
import { createConversationIdFromChannelIdentity, type ConnectMessageContentStore } from '../core/inbox/messageContentStore';

for (const product of Object.keys(SUPPORT_PRODUCTS)) for (const topic of SUPPORT_TOPICS) {
  const context = { product, source: 'app', topic } as Parameters<typeof supportMarker>[0];
  assert.deepEqual(parseSupportContext('hello\n' + supportMarker(context)), context);
}
for (const text of ['[mn-support:v1:__proto__:app:help]', '[mn-support:v1:hub:other:help]', '[mn-support:v2:hub:app:help]', '[mn-support:v1:hub:app:help]\n[mn-support:v1:musicscale:app:error]', 'hello']) assert.equal(parseSupportContext(text), null);
let providerReads = 0;
const bindings = [{ organizationId: 'official-org', phoneNumberId: 'phone-id', connectionRef: 'official', enabled: true }];
const app = express();
app.get('/contact', createPublicSupportContactHttpHandler({ bindings, provider: { async getDisplayPhoneNumber(id) { assert.equal(id, 'phone-id'); providerReads++; return '16505550100'; } } }));
app.get('/ambiguous', createPublicSupportContactHttpHandler({ bindings: [...bindings, { ...bindings[0], phoneNumberId: 'another' }], provider: { async getDisplayPhoneNumber() { throw new Error('must not guess'); } } }));
const server = app.listen(0, '127.0.0.1');
await new Promise<void>(resolve => server.once('listening', resolve));
const origin = `http://127.0.0.1:${(server.address() as any).port}`;
try {
  const response = await fetch(origin + '/contact?product=hub&source=website');
  assert.equal(response.status, 200); const html = await response.text();
  assert(html.includes('Como podemos ajudar?')); assert(html.includes('name="topic"')); assert.equal(providerReads, 0);
  for (const locale of ['pt-BR', 'en-US', 'es-ES']) {
    const r = await fetch(origin + `/contact?product=musicscale&source=app&topic=error&locale=${locale}&open=1`, { redirect: 'manual' });
    assert.equal(r.status, 302); assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
    const url = new URL(r.headers.get('location')!); assert.equal(url.origin, 'https://wa.me'); assert.equal(url.pathname, '/16505550100');
    assert.deepEqual(parseSupportContext(url.searchParams.get('text')!), { product: 'musicscale', source: 'app', topic: 'error' });
  }
  const quoteResponse = await fetch(origin + '/contact?product=lumevia&source=website&topic=sales&open=1', { redirect: 'manual' });
  assert.equal(quoteResponse.status, 302);
  assert.equal(new URL(quoteResponse.headers.get('location')!).searchParams.get('text'), LUMEVIA_WEBSITE_QUOTE_GREETING);
  assert.equal(providerReads, 1, 'bounded cache avoids a provider lookup on every click');
  for (const query of ['product=__proto__', 'product=<script>', 'phone=16505550199', 'organizationId=other-org', 'topic=help&topic=error', 'source=https://evil.test', 'product=lumevia&source=ad', 'open=https://evil.test']) assert.equal((await fetch(origin + '/contact?' + query)).status, 400, query);
  assert.equal((await fetch(origin + '/ambiguous?open=1')).status, 503);
} finally { server.close(); }

const now = new Date('2026-10-23T12:00:00Z');
const threads = new InMemoryConnectThreadStore();
const registry = new WhatsAppConnectionRegistry(bindings);
const messages: any[] = [];
const store = { async put(message: any) { messages.push(message); } } as unknown as ConnectMessageContentStore;
const ingest = new WhatsAppInboxIngestor(registry, store, threads, () => now);
const scope = { organizationId: 'official-org', conversationId: createConversationIdFromChannelIdentity({ organizationId: 'official-org', connectionRef: 'official', channel: 'whatsapp', channelUserId: 'synthetic-caller' }) };
const event = { kind: 'message' as const, providerMessageId: 'support-1', from: 'synthetic-caller', phoneNumberId: 'phone-id', timestamp: String(+now / 1000), messageType: 'text', text: supportMarker({ product: 'hub', source: 'website', topic: 'access' }) };
await ingest.ingest([event]);
let thread = await threads.load(scope);
assert.deepEqual(thread?.supportContext, { product: 'hub', source: 'website', topic: 'access' });
assert.equal(thread?.mode, 'human'); assert.equal(thread?.status, 'waiting_team'); assert.equal(thread?.assignedTo, undefined);
const count = thread!.sourceEventCount; await ingest.ingest([event]); assert.equal((await threads.load(scope))?.sourceEventCount, count);
const command = new ConnectThreadCommandService(threads, () => now);
await command.assign({ ...scope, requestId: 'wa-20-assign', evidenceRef: 'synthetic', assigneeType: 'user', assigneeRef: 'existing-operator', occurredAt: new Date(+now + 1000) });
await ingest.ingest([{ ...event, providerMessageId: 'support-2', timestamp: String((+now + 2000) / 1000), text: supportMarker({ product: 'musicscale', source: 'app', topic: 'error' }) }]);
thread = await threads.load(scope); assert.equal(thread?.assignedTo?.ref, 'existing-operator'); assert.equal(thread?.supportContext?.product, 'musicscale'); assert.equal(thread?.mode, 'human');
assert.equal((await threads.load({ ...scope, organizationId: 'another-org' })), null);
assert(!(await threads.readEvents(scope)).some(e => JSON.stringify(e).includes('synthetic-caller')), 'no contact PII in routing events');
console.log('Support intake passed: nine products, six topics, three locales, public fixed-provider redirect, injection/ambiguity rejection, cached GET-only metadata, durable human queue, retries, existing assignee and tenant isolation.');

const salesCaller = 'sales-test-caller';
const salesScope = { ...scope, conversationId: createConversationIdFromChannelIdentity({ organizationId: scope.organizationId, connectionRef: 'official', channel: 'whatsapp', channelUserId: salesCaller }) };
const replies: { text: string; requestId: string }[] = [];
const salesIngest = new WhatsAppInboxIngestor(registry, store, threads, () => now, undefined, {
  replies: { async send(input) {
    assert.equal(input.organizationId, scope.organizationId);
    assert.equal(input.recipientPhone, salesCaller);
    if (replies.some(reply => reply.requestId === input.requestId)) {
      return { kind: 'duplicate', providerMessageId: 'sales-reply', messageId: 'sales-reply' };
    }
    replies.push(input);
    return { kind: 'sent', providerMessageId: 'sales-reply', messageId: 'sales-reply' };
  } },
  onFailure() { assert.fail('unexpected reply failure'); },
});
const quote = { ...event, from: salesCaller, providerMessageId: 'sales-1', text: LUMEVIA_WEBSITE_QUOTE_GREETING + '\n\n*Nome:* Daniel Barbosa\n*Formato:* Filme de Convite\n*Tema:* Trem' };
await salesIngest.ingest([quote]);
await salesIngest.ingest([quote]);
await salesIngest.ingest([{ ...quote, providerMessageId: 'sales-2', text: 'Lumévia, obrigado pelas informações!' }]);
assert.equal(replies.length, 1, 'only the first inquiry gets an automated reply');
assert.match(replies[0].text, /^Oi, Daniel!/);
assert.match(replies[0].text, /Preços e formatos[\s\S]+Falar com a equipe/);
assert.equal((await threads.load(salesScope))?.status, 'waiting_team');
assert.deepEqual(lumeviaSupportContext(quote.text), { product: 'lumevia', source: 'website', topic: 'sales' });
assert.deepEqual(lumeviaSupportContext(supportMarker({ product: 'lumevia', source: 'website', topic: 'sales' })), { product: 'lumevia', source: 'website', topic: 'sales' });
assert.deepEqual(lumeviaSupportContext('Oi, Lumévia! Gostaria de pedir um orçamento.'), { product: 'lumevia', source: 'whatsapp', topic: 'sales' });
assert.equal((await threads.load(salesScope))?.supportContext?.product, 'lumevia');
const direct = { ...event, from: 'direct-sales-caller', providerMessageId: 'sales-direct', text: 'Lumévia, pode me mostrar exemplos de convites em vídeo?' };
const directIngest = new WhatsAppInboxIngestor(registry, store, threads, () => now, undefined, {
  replies: { async send(input) {
    replies.push(input);
    return { kind: 'sent', providerMessageId: 'direct-reply', messageId: 'direct-reply' };
  } },
  onFailure() { assert.fail('unexpected direct reply failure'); },
});
await directIngest.ingest([direct]);
assert.match(replies[1].text, /MP4.*link/);
await directIngest.ingest([{ ...direct, from: 'stale-sales-caller', providerMessageId: 'sales-stale', timestamp: String(+now / 1000 - 86400) }]);
assert.equal(replies.length, 2, 'expired inbound events do not cause outbound messages');
await directIngest.ingest([{ ...direct, from: 'first-price-caller', providerMessageId: 'sales-first-price', text: 'Lumévia, quanto custa um convite?' }]);
assert.ok(replies.at(-1)!.text.includes('R$ 99,90'), 'first direct price inquiry receives actual prices');

const option = (providerMessageId: string, text: string) => ({ ...quote, providerMessageId, text });
await salesIngest.ingest([option('sales-new-quote', quote.text)]);
assert.match(replies.at(-1)!.text, /Recebemos seu pedido/);
await salesIngest.ingest([option('sales-prices', '1'), option('sales-portfolio', '2'), option('sales-deadline', '3')]);
assert.match(replies.at(-3)!.text, /Filme de Convite/);
assert.ok(replies.at(-3)!.text.includes('R$ 59,90'));
assert.ok(replies.at(-3)!.text.includes('R$ 99,90'));
assert.ok(replies.at(-3)!.text.includes('R$ 189,90'));
assert.match(replies.at(-2)!.text, /#trabalhos/);
assert.match(replies.at(-1)!.text, /prazo depende/);
await salesIngest.ingest([option('sales-natural-price', 'Preços?')]);
assert.ok(replies.at(-1)!.text.includes('R$ 99,90'));
await salesIngest.ingest([option('sales-extra', 'Quanto custa uma cena adicional?')]);
assert.ok(replies.at(-1)!.text.includes('R$ 29,90'));
assert.ok(!replies.at(-1)!.text.includes('R$ 189,90'));
await salesIngest.ingest([option('sales-payment', 'Como funciona o pagamento?')]);
assert.match(replies.at(-1)!.text,/50% na encomenda/);
await salesIngest.ingest([option('sales-policy', 'Quantos ajustes estão incluídos?')]);
assert.match(replies.at(-1)!.text,/1 rodada/);
await salesIngest.ingest([option('sales-specific-price', 'Qual o preço do convite interativo?')]);
assert.match(replies.at(-1)!.text, /Filme \+ Convite Interativo[\s\S]*R\$ 99,90/);
assert.doesNotMatch(replies.at(-1)!.text, /R\$ 59,90/);
await salesIngest.ingest([option('sales-delivery', 'Como recebo o convite?')]);
assert.match(replies.at(-1)!.text, /MP4[\s\S]*link/);
await salesIngest.ingest([option('sales-deadline-natural', 'Dá tempo pra sábado?')]);
assert.match(replies.at(-1)!.text, /conferir a disponibilidade/);
await salesIngest.ingest([option('sales-human', '4')]);
assert.match(replies.at(-1)!.text, /equipe da Lumévia Studio vai continuar/);
assert.equal((await threads.load(salesScope))?.status, 'waiting_team');
const beforeStop = replies.length;
await salesIngest.ingest([option('sales-after-human', 'menu')]);
assert.equal(replies.length, beforeStop, 'explicit human handoff stops the menu');

const later = { ...quote, timestamp: String(+now / 1000 + 1) };
await salesIngest.ingest([{ ...later, providerMessageId: 'sales-quote-after-old-handoff' }]);
assert.equal(replies.length, beforeStop + 1, 'a new quote resets an older handoff');
assert.match(replies.at(-1)!.text, /^Oi, Daniel!/);
await salesIngest.ingest([{ ...later, providerMessageId: 'sales-price-after-new-quote', text: 'Preços?' }]);
assert.ok(replies.at(-1)!.text.includes('R$ 99,90'));

const previouslyQueued = { ...direct, from: 'previously-queued-caller', providerMessageId: 'sales-prior-support',
  text: supportMarker({ product: 'hub', source: 'website', topic: 'help' }) };
await directIngest.ingest([previouslyQueued]);
const priorReplies = replies.length;
await directIngest.ingest([{ ...previouslyQueued, providerMessageId: 'sales-prior-support-quote', text: quote.text }]);
assert.equal(replies.length, priorReplies + 1, 'a website quote receives an acknowledgement in an unassigned support conversation');
assert.match(replies.at(-1)!.text, /^Oi, Daniel!/);

const separateBuyer = { ...quote, from: 'separate-buyer', timestamp: String(+now / 1000 + 2) };
const fullQuote = quote.text + '\n*Data do evento:* 19/12/2026\n' +
  supportMarker({ product: 'hub', source: 'website', topic: 'help' });
await directIngest.ingest([{ ...separateBuyer, providerMessageId: 'new-buyer-quote', text: fullQuote }]);
assert.match(replies.at(-1)!.text, /Filme de Convite · evento em 19\/12\/2026/);
await directIngest.ingest([{ ...separateBuyer, providerMessageId: 'new-buyer-order', text: 'O link da minha encomenda não abre' }]);
assert.match(replies.at(-1)!.text, /equipe acompanhar/);
const buyerHandoffCount = replies.length;
await directIngest.ingest([{ ...separateBuyer, providerMessageId: 'new-buyer-after-handoff', text: 'Preços?' }]);
assert.equal(replies.length, buyerHandoffCount);

const pricingSource = JSON.parse(readFileSync(new URL('../../config/lumevia-pricing.v1.json', import.meta.url), 'utf8'));
assert.equal(pricingSource.version, LUMEVIA_PRICING_VERSION);
assert.deepEqual(pricingSource.products, LUMEVIA_PRICES);

assert.deepEqual(pricingSource,LUMEVIA_CATALOG);
assert.equal(readFileSync(new URL('../../docs/LUMEVIA_PRICING.md',import.meta.url),'utf8'),LUMEVIA_REFERENCE);
await testLumeviaPricingStore();
await testHubPricing();

assert.equal(lumeviaMenuChoice('Qual o andamento do meu projeto?'), 'tracking');
assert.equal(lumeviaMenuChoice('Minhas tarefas'), 'studio');
assert.ok(lumeviaSalesReply('5', { product: 'lumevia', source: 'whatsapp', topic: 'help' }).includes('/conta/'));
assert.ok(lumeviaSalesReply('Minhas tarefas', { product: 'lumevia', source: 'whatsapp', topic: 'help' }).includes('/studio/operations.html'));


assert.deepEqual(additionalPublicSupportContext('Quero conhecer os planos do NestLocal'), { product: 'nestlocal', source: 'whatsapp', topic: 'sales' });
assert.equal(additionalPublicSupportContext('NestAffiliate e MusicScale'), null);
assert.equal(additionalPublicSupportContext('NestLocal [mn-support:invalid]'), null);
assert.equal(additionalPublicSupportContext('MusicScale'), null);
assert.match(supportQueueReply({ product: 'nestfinance', source: 'app', topic: 'error' }, 'Preciso de suporte', 'Ana Maria'), /^Oi, Ana![\s\S]*NestFinance[\s\S]*Em qual tela/);
assert.match(supportResendReply('lumevia', 'pt-BR'), /Equipe Lumévia Studio/);
assert.match(supportResendReply(undefined, 'pt-BR'), /Equipe Millionsnest/);
assert.match(supportResendReply('musicscale', 'pt-BR'), /Equipe MusicScale/);
assert.equal(parseSupportContext('[mn-support:v1:lumevia:ad:sales]'), null);
assert.match(supportQueueReply(null, 'Hello, I need help'), /^Hi!/);
assert.match(supportQueueReply(null, 'Hola, necesito ayuda'), /^¡Hola!/);
const supportCaller = { ...event, from: 'additional-support-caller', providerMessageId: 'additional-support-1', text: 'Quero conhecer os planos do NestLocal' };
const beforeAdditionalSupport = replies.length;
await directIngest.ingest([supportCaller]);
assert.equal(replies.length, beforeAdditionalSupport + 1);
assert.match(replies.at(-1)!.text, /NestLocal[\s\S]*registrado/);
await directIngest.ingest([supportCaller]);
assert.equal(replies.length, beforeAdditionalSupport + 1, 'retry must not send a second acknowledgement');
await directIngest.ingest([{ ...event, from: 'billing-support-caller', providerMessageId: 'additional-support-billing', text: supportMarker({ product: 'musicscale', source: 'app', topic: 'billing' }) }]);
assert.match(replies.at(-1)!.text, /MusicScale[\s\S]*assinatura ou cobrança/);
const afterSupportAck = replies.length;
await directIngest.ingest([{ ...supportCaller, from: 'expired-support-caller', providerMessageId: 'additional-support-expired', timestamp: String(+now / 1000 - 86400) }]);
assert.equal(replies.length, afterSupportAck, 'expired support request cannot send an acknowledgement');


assert.equal(lumeviaSupportContext('Quero um convite de aniversário')?.product, 'lumevia');
assert.equal(lumeviaSupportContext('Quero um convite de aniversário no MusicScale'), null);
assert.equal(lumeviaMenuChoice('O tema é safari e vai fazer 2 anos'), 'details');
assert.equal(lumeviaMenuChoice('Tem confirmação de presença?'), 'features');
assert.equal(lumeviaContinuationAllowed('Qual o preço do NestFinance?'), false);
assert.equal(lumeviaContinuationAllowed('trocar de aplicativo'), false);
assert.equal(lumeviaContinuationAllowed('O tema é safari'), true);
assert.match(supportQueueReply({ product: 'nestlocal', source: 'whatsapp', topic: 'sales' }, 'Quais planos?'), /orçamentos, catálogo/);
assert.match(supportQueueReply({ product: 'nestaffiliate', source: 'whatsapp', topic: 'help' }, 'Como funciona?'), /aprovação humana/);
const naturalBuyer = { ...quote, from: 'natural-buyer', providerMessageId: 'natural-buyer-quote' };
await directIngest.ingest([naturalBuyer]);
await directIngest.ingest([{ ...naturalBuyer, providerMessageId: 'natural-buyer-details', text: 'O tema é safari e vai fazer 2 anos' }]);
assert.match(replies.at(-1)!.text, /qual é a data da celebração/i);
await directIngest.ingest([{ ...naturalBuyer, providerMessageId: 'natural-buyer-features', text: 'Tem confirmação de presença?' }]);
assert.match(replies.at(-1)!.text, /confirmação de presença/);
const beforeCrossApp = replies.length;
await directIngest.ingest([{ ...naturalBuyer, providerMessageId: 'natural-buyer-cross-app', text: 'Qual o preço do NestFinance?' }]);
assert.equal(replies.length, beforeCrossApp, 'explicit different product must not receive a Lumévia price reply');

{
  const menuReplies: Array<Parameters<import('../core/inbox/whatsappAssistReplyService').WhatsAppAssistReplyService['send']>[0]> = [];
  const records: import('../core/inbox/messageContentStore').ConnectMessageContentRecord[] = [];
  const activeThreads = new InMemoryConnectThreadStore();
  let sequence = 0;
  const time = () => new Date(+now + sequence * 2000);
  const interactiveIngest = new WhatsAppInboxIngestor(registry, {
    async put(record: typeof records[number]) { records.push(record); },
    async listConversation(scope: { organizationId: string; conversationId: string }) {
      return records.filter(record => record.organizationId === scope.organizationId && record.conversationId === scope.conversationId);
    },
  } as unknown as ConnectMessageContentStore, activeThreads, time, undefined, {
    interactiveMenus: true,
    replies: { async send(input) {
      const providerMessageId = `native-${menuReplies.length + 1}`;
      menuReplies.push(input);
      records.push({
        ...input, schemaVersion: 1, messageId: providerMessageId, providerMessageId,
        channel: 'whatsapp', direction: 'outbound', senderRef: input.phoneNumberId, recipientRef: input.recipientPhone,
        messageType: input.interactive ? `lum-menu:${input.interactive.menuId}` : 'text',
        body: input.text, deliveryStatus: 'sent', evidenceRef: 'test',
        occurredAt: time().toISOString(), recordedAt: time().toISOString(),
      });
      return { kind: 'sent', providerMessageId, messageId: providerMessageId };
    } },
    onFailure(reason) { assert.fail(reason); },
  });
  const send = async (text: string, selection?: { id: string; title: string; parentMessageId: string }, sender = 'native-customer') => {
    sequence++;
    await interactiveIngest.ingest([{ ...event, from: sender, providerMessageId: `in-${sequence}`,
      timestamp: String(+time() / 1000), messageType: selection ? 'interactive' : 'text',
      text: selection ? undefined : text, interactiveReply: selection }]);
  };
  const currentMenu = () => menuReplies.at(-1)?.interactive;
  const tap = (index: number) => {
    const row = currentMenu()!.rows[index];
    return send('', { id: row.id, title: row.title, parentMessageId: `native-${menuReplies.length}` });
  };
  // New visitors can reach a human from a short welcome without navigating the full catalogue.
  await send(LUMEVIA_WEBSITE_QUOTE_GREETING,undefined,'welcome-customer');
  assert.equal(currentMenu()?.menuId,'welcome');
  assert.equal(currentMenu()?.rows.length,3);
  assert.match(currentMenu()!.body,/Equipe Lumévia Studio[\s\S]*tema[\s\S]*Sem compromisso/);
  assert.deepEqual(currentMenu()!.rows.map(row=>row.title),['Ver valores','Ver exemplos','Falar com a equipe']);
  await send('Safári',undefined,'welcome-customer');
  assert.equal(menuReplies.at(-1)?.interactive,undefined);
  assert.match(menuReplies.at(-1)!.text,/equipe da Lumévia Studio vai continuar/);
  const welcomeRecord=records.filter(record=>record.direction==='inbound').at(-1)!;
  assert.equal((await activeThreads.load({organizationId:welcomeRecord.organizationId,conversationId:welcomeRecord.conversationId}))?.status,'waiting_team');
  const beforeWelcomeHuman=menuReplies.length;
  await send('Quero uma girafinha',undefined,'welcome-customer');
  assert.equal(menuReplies.length,beforeWelcomeHuman,'human handoff does not repeat menus');

  await send(LUMEVIA_WEBSITE_QUOTE_GREETING+'\n\n*Tema:* Safári',undefined,'theme-customer');
  assert.equal(currentMenu()?.menuId,'welcome');
  assert.match(currentMenu()!.body,/tema Safári/);
  assert.match(currentMenu()!.body,/qual é a data da festa/);
  assert.doesNotMatch(currentMenu()!.body,/Você já tem um tema em mente/);
  await send(LUMEVIA_WEBSITE_QUOTE_GREETING+'\n\n*Tema:* Dinossauros\n*Data do evento:* 19/12/2026',undefined,'theme-date-customer');
  assert.match(currentMenu()!.body,/Dinossauros[\s\S]*19\/12\/2026/);
  assert.doesNotMatch(currentMenu()!.body,/qual é a data da festa|Você já tem um tema em mente/);
  await send(LUMEVIA_WEBSITE_QUOTE_GREETING+'\n\n*Tema:* Texto privado de teste',undefined,'custom-theme-customer');
  assert.doesNotMatch(currentMenu()!.body,/Texto privado de teste|Você já tem um tema em mente/);

  await send(fullQuote);
  assert.equal(currentMenu()?.menuId, 'format-cinema');
  assert.match(currentMenu()!.body, /Daniel[\s\S]+19\/12\/2026[\s\S]+R\$ 59,90/);
  const firstButton = currentMenu()!.rows[1];
  const originalFormatMessageId = 'native-'+menuReplies.length;
  await tap(2);
  assert.equal(currentMenu()?.menuId, 'home');
  assert.equal(currentMenu()?.rows.length, 8);
  await send('1');
  assert.equal(currentMenu()?.menuId, 'formats');
  await send('1');
  assert.equal(currentMenu()?.menuId, 'format-cinema', '1 in a submenu selects the first format');
  await send('', { ...firstButton, parentMessageId: originalFormatMessageId });
  assert.match(currentMenu()!.body, /menu anterior/);
  await tap(2);
  await tap(2);
  assert.match(currentMenu()!.body, /19\/12\/2026/);
  await send('Menu');
  await tap(0);
  await tap(1);
  assert.equal(currentMenu()?.menuId, 'format-cinema-experience');
  await tap(1);
  assert.match(menuReplies.at(-1)!.text, /equipe da Lumévia Studio vai continuar/);
  assert.equal(menuReplies.at(-1)!.interactive, undefined);
  assert.match(records.filter(record => record.direction === 'inbound').at(-1)!.body!, /Pedir proposta · Filme \+ Interativo/);
  const previous = menuReplies.length;
  await send('Oi');
  assert.equal(menuReplies.length,previous,'real human handoff must not be interrupted by a greeting');
  await send('menu');
  await send('', { ...firstButton, parentMessageId: originalFormatMessageId }, 'other-customer');
  assert.equal(menuReplies.length, previous, 'handoff and sender isolation prevent unexpected replies');
  await send(fullQuote,undefined,'bot-only-customer');
  // Resolve scope from stored canonical record (fixture registry is authoritative).
  const last=records.filter(record=>record.direction==='inbound').at(-1)!;
  const scope={organizationId:last.organizationId,conversationId:last.conversationId};
  assert.equal((await activeThreads.load(scope))?.mode,'human');
  const beforeGreeting=menuReplies.length;
  await send('Oi',undefined,'bot-only-customer');
  assert.equal(menuReplies.length,beforeGreeting+1,'tracked website greeting stays with Lumévia');
  assert.equal(currentMenu()?.menuId,'welcome');
  assert.equal(currentMenu()?.rows.length,3);
  assert.equal((await activeThreads.load(scope))?.supportContext?.source,'website');
  console.log('Lumévia native WhatsApp navigation passed.');
}


{
  const {WhatsAppProductRouting}=await import('../core/routing/whatsappProductRouting');
  const {applyProductRoute,routingId}=await import('../core/routing/productRouting');
  const localThreads=new InMemoryConnectThreadStore();
  const records:any[]=[], replies:any[]=[], states=new Map<string,any>();
  let tick=new Date(+now+100000),seq=0;
  const msgStore={async put(record:any){records.push(record);},async getByProviderMessageId(q:any){return records.find(r=>r.providerMessageId===q.providerMessageId)??null;},async listConversation(q:any){return records.filter(r=>r.organizationId===q.organizationId&&r.conversationId===q.conversationId);}} as unknown as ConnectMessageContentStore;
  const sendReply={async send(input:any){const providerMessageId='synthetic-out-'+(replies.length+1);replies.push(input);records.push({...input,channel:'whatsapp',direction:'outbound',providerMessageId,senderRef:input.phoneNumberId,recipientRef:input.recipientPhone,messageType:input.interactive?(input.interactive.menuId.startsWith('cn-')?'cn-menu:':'lum-menu:')+input.interactive.menuId:'text',body:input.text,deliveryStatus:'sent',occurredAt:tick.toISOString()});return {kind:'sent' as const,providerMessageId,messageId:providerMessageId};}};
  const ingestor=new WhatsAppInboxIngestor(registry,msgStore,localThreads,()=>tick,undefined,{interactiveMenus:true,replies:sendReply,onFailure(reason){assert.fail(reason);}});
  const router=new WhatsAppProductRouting({registry,threads:localThreads,messages:msgStore,replies:sendReply,now:()=>tick,directory:{async list(){return [];},async verify(){return false;}},routes:{async decide(input,at,secret){const key=routingId(input.organizationId,input.conversationId),next=applyProductRoute(states.get(key)??null,input,at,secret);states.set(key,next.state);return next.decision;}}});
  const user='synthetic-legacy-lumevia';
  const send=async(text:string,interactiveReply?:{id:string;title:string;parentMessageId:string})=>{
    tick=new Date(+tick+2000);const evt={...event,from:user,providerMessageId:'synthetic-in-'+(++seq),timestamp:String(+tick/1000),messageType:interactiveReply?'interactive':'text',text:interactiveReply?undefined:text,interactiveReply};
    await ingestor.ingest([evt]);await router.route([evt]);
  };
  const adEvt = { ...event, from: 'synthetic-ad-buyer', providerMessageId: 'ad-greeting', timestamp: String(+tick/1000), text: 'Oi', lumeviaAd: true as const };
  const replyCount = replies.length;
  await ingestor.ingest([adEvt]);
  await router.route([adEvt]);
  assert.equal(replies.length, replyCount + 1, 'only the Lumévia router responds to its ad');
  assert.match(replies.at(-1).interactive.body, /Equipe Lumévia Studio/);
  assert.equal(replies.at(-1).interactive.menuId,'welcome');
  assert.equal(replies.at(-1).interactive.rows.length,3);
  const adScope = { organizationId: bindings[0].organizationId, conversationId: createConversationIdFromChannelIdentity({
    organizationId: bindings[0].organizationId, channel: 'whatsapp', connectionRef: bindings[0].connectionRef, channelUserId: adEvt.from,
  }) };
  const adContext = (await localThreads.load(adScope))?.supportContext;
  assert.deepEqual(adContext, { product: 'lumevia', source: 'ad', topic: 'sales' });
  assert.match(supportDescription(adContext!, 'pt-BR'), /Lumévia Studio · Anúncio/);
  assert.deepEqual(replies.at(-1).interactive.rows.map((r:any)=>r.title),['Ver valores','Ver exemplos','Falar com a equipe']);
  assert.doesNotMatch(replies.at(-1).text,/MusicScale|NestFinance|Millions[Nn]est/);
  // Repeat greeting without referral metadata: stay with the originating ad.
  tick=new Date(+tick+2000);
  const followAd={...adEvt,providerMessageId:'ad-follow-greeting',timestamp:String(+tick/1000),lumeviaAd:undefined,text:'Boa tarde!'};
  await ingestor.ingest([followAd]);await router.route([followAd]);
  assert.equal(replies.length,replyCount+2,'one contextual reply, never the ecosystem menu');
  assert.equal(replies.at(-1).interactive.menuId,'welcome');
  assert.equal(replies.at(-1).interactive.rows.length,3);
  assert.doesNotMatch(replies.at(-1).text,/MusicScale|NestFinance|Millions[Nn]est/);
  assert.deepEqual((await localThreads.load(adScope))?.supportContext,adContext);
  // An explicit app entry likewise stays with the named product on greetings.
  const appFrom='synthetic-app-visitor';
  const appMessage={...event,from:appFrom,providerMessageId:'app-tracked-entry',timestamp:String(+tick/1000),text:'Olá! Preciso de atendimento sobre MusicScale.\n[mn-support:v1:musicscale:app:help]'};
  await ingestor.ingest([appMessage]);await router.route([appMessage]);
  const appScope={organizationId:bindings[0].organizationId,conversationId:createConversationIdFromChannelIdentity({organizationId:bindings[0].organizationId,connectionRef:bindings[0].connectionRef,channel:'whatsapp',channelUserId:appFrom})};
  assert.equal((await localThreads.load(appScope))?.supportContext?.product,'musicscale');
  assert.equal((await localThreads.load(appScope))?.supportContext?.source,'app');
  const appReplyCount=replies.length;
  tick=new Date(+tick+2000);
  const appGreeting={...appMessage,providerMessageId:'app-tracked-greeting',timestamp:String(+tick/1000),text:'Oi!'};
  await ingestor.ingest([appGreeting]);await router.route([appGreeting]);
  assert.equal((await localThreads.load(appScope))?.supportContext?.product,'musicscale');
  assert.equal((await localThreads.load(appScope))?.supportContext?.source,'app');
  assert.ok(replies.slice(appReplyCount).every(r=>!r.interactive?.menuId?.startsWith('cn-')||r.interactive.menuId.endsWith('-musicscale')));
  // Commercial journey from the exact delivered three-button menu.
  const chooseAd=async(index:number)=>{
    const parent=records.filter(r=>r.direction==='outbound'&&r.recipientRef===adEvt.from).at(-1);
    const delivered=replies.filter(r=>r.recipientPhone===adEvt.from).at(-1);
    const row=delivered.interactive.rows[index];
    tick=new Date(+tick+2000);
    const evt={...adEvt,lumeviaAd:undefined,providerMessageId:'ad-choice-'+(++seq),timestamp:String(+tick/1000),messageType:'interactive',text:undefined,interactiveReply:{id:row.id,title:row.title,parentMessageId:parent.providerMessageId}};
    const before=replies.length;
    await ingestor.ingest([evt]);await router.route([evt]);
    assert.equal(replies.length,before+1,'one response per commercial choice');
    assert.ok(!replies.at(-1).interactive?.menuId?.startsWith('cn-'));
    assert.doesNotMatch(replies.at(-1).text,/MusicScale|NestFinance|Millions[Nn]est/);
  };
  await chooseAd(1);
  assert.match(replies.at(-1).text,/lumevia\.millionsnest\.com\/#trabalhos/);
  assert.equal(replies.at(-1).interactive.menuId,'next');
  await chooseAd(0);
  assert.match(replies.at(-1).text,/equipe da Lumévia Studio vai continuar/);
  assert.equal(replies.at(-1).interactive,undefined);
  assert.equal((await localThreads.load(adScope))?.status,'waiting_team');
  assert.deepEqual((await localThreads.load(adScope))?.supportContext,adContext);
  const beforeMedia=replies.length;
  const caption = { ...adEvt, from: 'synthetic-caption', providerMessageId: 'ad-caption', messageType: 'image', text: undefined, userCaption: 'Quanto custa o convite?', displayBody: 'Quanto custa o convite?' };
  await ingestor.ingest([caption]);
  await router.route([caption]);
  assert.equal(replies.length, beforeMedia + 1);
  assert.equal(records.find(record => record.providerMessageId === caption.providerMessageId).messageType, 'image');
  assert.equal(replies.at(-1).interactive.menuId, 'formats');
  const missing = { ...adEvt, from: 'synthetic-ad-without-content', providerMessageId: 'ad-missing', messageType: 'unsupported', text: undefined };
  await ingestor.ingest([missing]);
  await router.route([missing]);
  assert.equal(replies.length, beforeMedia + 2);
  assert.match(replies.at(-1).text, /Equipe Lumévia Studio.*Pode reenviar/);
  await send(fullQuote);
  const sc={organizationId:bindings[0].organizationId,conversationId:createConversationIdFromChannelIdentity({organizationId:bindings[0].organizationId,connectionRef:bindings[0].connectionRef,channel:'whatsapp',channelUserId:user})};
  assert.equal((await localThreads.load(sc))?.mode,'human');
  await send('Encerrar');
  assert.equal((await localThreads.load(sc))?.status,'resolved');
  assert.match(replies.at(-1).text,/Conversa encerrada/);
  await send('Oi');
  assert.equal(replies.at(-1).interactive.rows.length,4);
  assert.equal(replies.at(-1).interactive.rows[0].title,'Lumévia Studio');
  assert.equal((await localThreads.load(sc))?.supportContext,undefined);
  await send('1');
  assert.equal(replies.at(-1).interactive.menuId,'home');
  await send('Oi');
  assert.equal(replies.at(-1).interactive.rows[0].title,'Lumévia Studio','prior closed sessions must not trap a fresh bot-only menu');
  await send('1');
  assert.equal(replies.at(-1).interactive.menuId,'home');
  const lastMenu=replies.at(-1).interactive, lastId=records.at(-1).providerMessageId;
  await send('',{id:lastMenu.rows.at(-1).id,title:'Encerrar conversa',parentMessageId:lastId});
  assert.equal((await localThreads.load(sc))?.status,'resolved');
  await send('Olá');
  assert.equal(replies.at(-1).interactive.rows[0].title,'Lumévia Studio');
  assert.equal((await localThreads.load(sc))?.mode,'approval');

  await send('Encerrar');
  tick = new Date(+tick + 2000);
  const returningAd = { ...missing, from: user, providerMessageId: 'returning-ad', timestamp: String(+tick / 1000) };
  await ingestor.ingest([returningAd]);
  await router.route([returningAd]);
  assert.equal((await localThreads.load(sc))?.supportContext?.source, 'ad');
  assert.match(replies.at(-1).text, /Equipe Lumévia Studio.*Pode reenviar/);
  await send(fullQuote);
  assert.equal((await localThreads.load(sc))?.supportContext?.source, 'website');
  assert.match(replies.at(-1).text, /Equipe Lumévia Studio/);
}

{
  const {LUMEVIA_GUIDE,lumeviaGuide,lumeviaGuideMatches,lumeviaGuideReferences}=await import('../core/knowledge/lumeviaOperatorGuide');
  assert.ok(LUMEVIA_GUIDE.length>=35,'commercial knowledge covers common inquiries');
  assert.equal(new Set(LUMEVIA_GUIDE.map(e=>e.id)).size,LUMEVIA_GUIDE.length);
  assert.ok(lumeviaGuideMatches(LUMEVIA_GUIDE,'Quais temas vocês fazem?').some(e=>e.id==='theme'));
  assert.ok(lumeviaGuideMatches(LUMEVIA_GUIDE,'aceita pix?').some(e=>e.id==='pix'));
  assert.ok(lumeviaGuideMatches(LUMEVIA_GUIDE,'vídeo de exemplo').some(e=>e.id==='video-example'));
  assert.ok(lumeviaGuide(null).every(e=>!e.live&&!/R\$\s*\d/.test(e.answer)));
  const live=lumeviaGuide(LUMEVIA_CATALOG);
  assert.ok(live.some(e=>e.id==='live-product-cinema'&&e.answer.includes('R$ 59,90')));
  const changed={...LUMEVIA_CATALOG,products:LUMEVIA_CATALOG.products.filter(p=>p.id==='cinema').map(p=>({...p,launchCents:7890}))};
  const updated=lumeviaGuide(changed);
  assert.ok(updated.some(e=>e.id==='live-product-cinema'&&e.answer.includes('R$ 78,90')));
  assert.ok(!updated.some(e=>e.id==='live-product-signature'));
  assert.ok(lumeviaGuideReferences(changed,'preço Cinema').length<=4);
  const {composerMacros}=await import('../core/client/inboxComposerCommands');
  assert.ok(composerMacros('lumevia','pt-BR',[],[]).some(e=>e.id==='product:lumevia:theme'));
  assert.ok(!composerMacros('musicscale','pt-BR',[],[]).some(e=>e.id.startsWith('product:lumevia:')));
}

{
 const {buildLumeviaProposal,loadLumeviaPublicVideo,LUMEVIA_VIDEO_LIMIT}=await import('../core/knowledge/lumeviaCommercialTools');
 const {LUMEVIA_CATALOG}=await import('../core/routing/lumeviaPricing');
 const input={productId:'cinema',price:'79,90',theme:'Safári',delivery:'Até 20/12/2026',referenceId:'casal'};
 const proposal=buildLumeviaProposal(LUMEVIA_CATALOG,input);
 assert.match(proposal,/R\$ 79,90/);
 assert.match(proposal,/50% na encomenda e 50% após aprovação/);
 assert.match(proposal,/demonstração/);
 assert.throws(()=>buildLumeviaProposal(null,input));
 assert.throws(()=>buildLumeviaProposal(LUMEVIA_CATALOG,{...input,price:'1,00'}));
 assert.throws(()=>buildLumeviaProposal(LUMEVIA_CATALOG,{...input,delivery:''}));
 assert.throws(()=>buildLumeviaProposal(LUMEVIA_CATALOG,{...input,referenceId:'https://example.invalid'}));
 const video=await loadLumeviaPublicVideo('casal',async(url,opts)=>{
   assert.equal(url,'https://lumevia.millionsnest.com/assets/vitrine/helena-e-tomas.mp4');
   assert.equal(opts?.credentials,'omit');
   return new Response(new Uint8Array([0,0,0,4]),{headers:{'content-type':'video/mp4'}});
 });
 assert.equal(video.name,'helena-e-tomas.mp4');assert.equal(video.type,'video/mp4');
 await assert.rejects(()=>loadLumeviaPublicVideo('unknown',async()=>{throw Error('unexpected fetch')}));
 await assert.rejects(()=>loadLumeviaPublicVideo('casal',async()=>new Response('not a video',{headers:{'content-type':'text/html'}})));
 await assert.rejects(()=>loadLumeviaPublicVideo('casal',async()=>new Response(new Uint8Array([1]),{headers:{'content-type':'video/mp4','content-length':String(LUMEVIA_VIDEO_LIMIT+1)}})));
 console.log('Lumévia commercial draft and bounded public video passed.');
}

for(const [product,name] of [['nestbalance','NestBalance'],['nestlive','NestLive']] as const){
 const ctx=additionalPublicSupportContext('Olá, preciso de ajuda com '+name);
 assert.deepEqual(ctx,{product,source:'whatsapp',topic:'help'});
 assert.match(supportQueueReply(ctx,'Olá'),new RegExp('Equipe '+name));
 assert.match(supportResendReply(product,'pt-BR'),new RegExp('Equipe '+name));
}
assert.equal(additionalPublicSupportContext('NestBalance e NestFinance'),null);
assert.equal(parseSupportContext('[mn-support:v1:nestbalance:ad:sales]'),null);
