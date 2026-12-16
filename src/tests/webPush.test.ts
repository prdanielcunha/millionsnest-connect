import assert from 'node:assert/strict';
import { InboxFollowUpSweep } from '../core/push/inboxFollowUpSweep';
import { generateKeyPairSync } from 'node:crypto';
import webPush from 'web-push';
import { pushId, validateSubscription, privatePushPayload, isQuiet, type PushDevice } from '../core/push/pushPolicy';
import { createPushRouter } from '../core/push/pushHttpRouter';
import type { PushStore } from '../core/push/firestorePushStore';
import { FirestorePushStore } from '../core/push/firestorePushStore';
import { InboxPushService, createWebPushSender } from '../core/push/inboxPushService';
import { WhatsAppConnectionRegistry } from '../core/channels/whatsappConnectionRegistry';
import { createConversationIdFromChannelIdentity, createMessageEvidenceRef } from '../core/inbox/messageContentStore';
import { InMemoryConnectThreadStore } from '../core/inbox/threadStore';
import { ConnectThreadCommandService } from '../core/inbox/threadService';
import type { CanonicalCoreContext } from '../core/runtime/connectCore';

const key = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).publicKey.export({ format: 'jwk' });
const p256dh = Buffer.concat([Buffer.from([4]), Buffer.from(key.x!, 'base64url'), Buffer.from(key.y!, 'base64url')]).toString('base64url');
const subscription = { endpoint: 'https://web.push.apple.com/test', keys: { p256dh, auth: Buffer.alloc(16).toString('base64url') } };
assert.deepEqual(validateSubscription(subscription), subscription);
for (const endpoint of ['http://web.push.apple.com/x', 'https://localhost/x', 'https://web.push.apple.com.evil.test/x', 'https://web.push.apple.com:444/x', 'https://user:pass@web.push.apple.com/x', 'https://127.0.0.1/x']) {
  assert.throws(() => validateSubscription({ ...subscription, endpoint }));
}
assert.throws(() => validateSubscription({ ...subscription, keys: { ...subscription.keys, auth: 'short' } }));
const vapid = webPush.generateVAPIDKeys();
assert.equal(typeof createWebPushSender(vapid.publicKey, vapid.privateKey, 'mailto:ops@example.test'), 'function');
const readStates = new Map<string, Record<string, { eventId: string; recordedAt: string }>>();
const store: PushStore & { devices: PushDevice[]; claims: Set<string>; statuses: string[] } = {
  async deliveryStatus() { return 'accepted_by_push_service'; },
  async readMarkers(org, uid) { return readStates.get(JSON.stringify([org, uid])) ?? {}; },
  async markRead(org, uid, conversationId, eventId) {
    const key = JSON.stringify([org, uid]);
    readStates.set(key, { ...(readStates.get(key) ?? {}), [conversationId]: { eventId, recordedAt: new Date().toISOString() } });
  },
  devices: [], claims: new Set(), statuses: [],
  async get(id) { return this.devices.find(d => d.id === id) ?? null; },
  async save(d) { this.devices = [...this.devices.filter(old => old.id !== d.id), d]; },
  async renew(device, expiresAt) {
    this.devices = this.devices.map(current => current.id === device.id ? { ...current, expiresAt } : current);
    return true;
  },
  async list(org) { return this.devices.filter(d => d.organizationId === org); },
  async remove(org, uid, id) {
    const found = this.devices.find(d => d.id === id);
    if (found && (found.organizationId !== org || found.actorUid !== uid)) throw new Error('PUSH_DEVICE_SCOPE_DENIED');
    this.devices = this.devices.filter(d => d.id !== id);
  },
  async claim(id) { if (this.claims.has(id)) return false; this.claims.add(id); return true; },
  async result(_id, status) { this.statuses.push(status); },
};
let context: CanonicalCoreContext = { actorUid: 'operator', organizationId: 'org-a', globalAccess: false,
  systemRole: null, organizationRole: 'admin', permissions: [], capabilities: [], appAccess: { musicscale: false } };
let router = createPushRouter({ async resolve() { return { status: 'resolved', context }; } }, store, vapid.publicKey);
async function request(method: string, body?: unknown, suffix = '', authenticated = true) {
  const query = Object.fromEntries(new URLSearchParams(suffix.split('?')[1] || ''));
  const req = { method, body, query, params: { deviceId: suffix.replace('/', '') }, headers: authenticated ? { authorization: 'Bearer transient' } : {} };
  const res = { locals: {} as Record<string, any>, statusCode: 200, body: undefined as any,
    setHeader() {}, status(code: number) { this.statusCode = code; return this; },
    json(value: any) { this.body = value; return this; }, end() { return this; } };
  let allowed = false;
  await (router as any).stack[0].handle(req, res, () => { allowed = true; });
  if (allowed) {
    const layer = (router as any).stack.find((l: any) => l.route?.methods[method.toLowerCase()] && l.route.path === (method === 'DELETE' ? '/:deviceId' : suffix.startsWith('/unread') ? '/unread' : suffix.startsWith('/read') ? '/read' : suffix === '/renew' ? '/renew' : '/'));
    await layer.route.stack[0].handle(req, res);
  }
  return { status: res.statusCode, text: async () => JSON.stringify(res.body) };
}
assert.equal((await request('GET', undefined, '?organizationId=org-a', false)).status, 401);
assert.equal((await request('GET', undefined, '?organizationId=org-b')).status, 403);
const body = { organizationId: 'org-a', subscription, enabled: true, quietStart: 22, quietEnd: 8, timeZone: 'UTC' };
assert.equal((await request('POST', { ...body, actorUid: 'injected' })).status, 400);
assert.equal((await request('POST', body)).status, 201);
// Expired device records must not prevent an operator from returning after
// reinstalling the PWA; re-registering an existing device needs no new slot.
const originalDevices=store.devices.slice();
store.devices.push(...Array.from({length:10},(_,i)=>({...originalDevices[0],id:pushId('expired-'+i),expiresAt:'2000-01-01T00:00:00Z'})));
assert.equal((await request('POST',body)).status,201);
store.devices=originalDevices.slice();
store.devices.push(...Array.from({length:9},(_,i)=>({...originalDevices[0],id:pushId('active-'+i)})));
assert.equal((await request('POST',body)).status,201,'existing device can be updated at capacity');
const extraSubscription={...subscription,endpoint:'https://web.push.apple.com/new-synthetic'};
assert.equal((await request('POST',{...body,subscription:extraSubscription})).status,409,'new device still respects active capacity');
store.devices=originalDevices;
const response = await (await request('GET', undefined, '?organizationId=org-a')).text();
assert(!response.includes(subscription.endpoint)); assert(!response.includes(p256dh));
const renewal = { organizationId: 'org-a', deviceId: pushId(subscription.endpoint), subscription };
assert.equal((await request('POST', { ...renewal, subscription: { ...subscription, keys: { ...subscription.keys, auth: Buffer.alloc(16, 1).toString('base64url') } } }, '/renew')).status, 409);
assert.equal((await request('POST', renewal, '/renew')).status, 204);
assert.equal(store.devices[0].quietEnd, 8, 'renewal preserves the existing quiet hours');

context = { ...context, actorUid: 'other' };
assert.equal((await request('POST', renewal, '/renew')).status, 409);
assert.equal((await request('DELETE', { organizationId: 'org-a' }, '/' + pushId(subscription.endpoint))).status, 403);
context = { ...context, actorUid: 'operator', organizationRole: 'member' };
assert.equal((await request('POST', body)).status, 403);
context = { ...context, organizationRole: 'admin' };
assert.equal((await request('DELETE', { organizationId: 'org-a' }, '/' + pushId(subscription.endpoint))).status, 204);

const now = new Date('2026-10-14T12:00:00Z');
const device: PushDevice = { id: pushId(subscription.endpoint), organizationId: 'org-a', actorUid: 'operator', subscription,
  enabled: true, quietStart: 22, quietEnd: 8, timeZone: 'UTC', expiresAt: '2026-11-01T00:00:00Z' };
assert(isQuiet(device, new Date('2026-10-14T23:00:00Z'))); assert(!isQuiet(device, now));
const registry = new WhatsAppConnectionRegistry([{ phoneNumberId: 'phone-id', organizationId: 'org-a', connectionRef: 'connection', enabled: true }]);
const threads = new InMemoryConnectThreadStore();
const commands = new ConnectThreadCommandService(threads, () => now);
const scope = { organizationId: 'org-a', conversationId: createConversationIdFromChannelIdentity({ organizationId: 'org-a', channel: 'whatsapp', connectionRef: 'connection', channelUserId: 'sensitive-phone' }) };
await commands.open({ ...scope, requestId: 'wa-00-open', evidenceRef: 'open', channel: 'whatsapp' });
await commands.recordPersonReply({ ...scope, requestId: 'wa-10-message', evidenceRef: createMessageEvidenceRef('whatsapp', 'message-id') });
store.devices = [device, { ...device, id: 'other-org-device', organizationId: 'org-b' }];
let sends = 0, eligible = true;
const directory = { async list() { return []; }, async verify() { return eligible; } };
const events = [{ kind: 'message' as const, phoneNumberId: 'phone-id', providerMessageId: 'message-id', from: 'sensitive-phone', text: 'sensitive-content', timestamp: '1791979200', messageType: 'text' as const }];
const push = new InboxPushService(store, threads, directory, async (_device, payload) => {
  sends++; assert(!payload.includes('sensitive')); assert(!payload.includes('message-id')); assert(payload.includes('/inbox?'));
}, registry, () => now);
await Promise.all(Array.from({ length: 20 }, () => push.afterIngest(events)));
assert.equal(sends, 1); assert.equal(store.statuses[0], 'accepted_by_push_service');
router = createPushRouter({ async resolve() { return { status: 'resolved', context }; } }, store, vapid.publicKey, threads);
let unreadResponse = await (await request('POST', { organizationId: 'org-a', conversationIds: [scope.conversationId] }, '/unread')).text();
const inbound = JSON.parse(unreadResponse).unread[scope.conversationId];
assert(inbound.eventId);
assert.equal((await request('POST', { organizationId: 'org-a', conversationId: scope.conversationId, expectedEventId: 'stale' }, '/read')).status, 409);
assert.equal((await request('POST', { organizationId: 'org-a', conversationId: scope.conversationId, expectedEventId: inbound.eventId }, '/read')).status, 204);
unreadResponse = await (await request('POST', { organizationId: 'org-a', conversationIds: [scope.conversationId] }, '/unread')).text();
assert.deepEqual(JSON.parse(unreadResponse).unread, {});
context = { ...context, actorUid: 'other-operator' };
unreadResponse = await (await request('POST', { organizationId: 'org-a', conversationIds: [scope.conversationId] }, '/unread')).text();
assert(JSON.parse(unreadResponse).unread[scope.conversationId]);
context = { ...context, actorUid: 'operator' };
store.claims.clear(); await push.afterIngest(events); assert.equal(sends, 1, 'loaded message suppresses stale alert');
assert.equal((await request('POST', { organizationId: 'org-a', conversationIds: ['../other-org'] }, '/unread')).status, 400);
readStates.clear();
store.claims.clear(); eligible = false; await push.afterIngest(events); assert.equal(sends, 1);
eligible = true; store.devices = [{ ...device, quietStart: 11, quietEnd: 13 }]; await push.afterIngest(events); assert.equal(sends, 1);
store.devices = [device];
const failed = new InboxPushService(store, threads, directory, async () => { throw { statusCode: 410 }; }, registry, () => now);
await failed.afterIngest(events); assert.equal(store.devices.length, 0); assert.equal(store.statuses.at(-1), 'expired');
assert(!privatePushPayload({ ...scope, messageId: 'opaque' }).includes('sensitive'));
store.claims.clear();
store.devices = [{ ...device, actorUid: 'broken-operator' }, { ...device, id: pushId('another-valid-endpoint') }];
const isolatedFailure = new InboxPushService(store, threads, {
  async list() { return []; },
  async verify({ uid }) { if (uid === 'broken-operator') throw new Error('HUB_UNAVAILABLE'); return true; },
}, async () => { sends++; }, registry, () => now);
await isolatedFailure.afterIngest(events);
assert.equal(sends, 2, 'broken recipient lookup does not block another eligible device');
// Regression: the canonical thread can be resolved or reassigned after the
// first read while Hub/operator and device checks are in flight. A matching
// lastEventId alone must never authorize delivery to the former operator.
store.devices = [device];
readStates.clear();
store.claims.clear();
const snapshot = await threads.load(scope);
assert(snapshot);
for (const patch of [
  { status: 'resolved' as const },
  { assignedTo: { type: 'user' as const, ref: 'different-operator' } },
]) {
  let reads = 0;
  const changingThreads = { async load() {
    reads++;
    return reads > 2 ? { ...snapshot, ...patch } : snapshot;
  } };
  const sendCount = sends;
  const revalidated = new InboxPushService(store, changingThreads as unknown as InMemoryConnectThreadStore,
    directory, async () => { sends++; }, registry, () => now);
  await revalidated.afterIngest(events);
  assert(reads >= 3, 'test reaches the late thread authority recheck');
  assert.equal(sends, sendCount, 'stale status or assignee must suppress Web Push before claiming delivery');
}
const fs = new FirestorePushStore('millionsnest', async () => new Response('{}', { status: 409 }), { async getAccessToken() { return 'runtime-token'; } });
assert.equal(await fs.claim('duplicate', now.toISOString()), false);
await assert.rejects(() => new FirestorePushStore('millionsnest', async () => new Response('{}', { status: 403 }), { async getAccessToken() { return 'runtime-token'; } }).claim('id', now.toISOString()));
console.log('Web Push: provider SSRF guard, Hub authority, tenant/device isolation, 20 duplicates, quiet hours, revoked operators, privacy and expiry passed.');

// Fresh source proof must run after even the durable push reservation. A
// revocation during slow device/Hub lookups therefore never reaches transport.
{
  const activeThreads = new InMemoryConnectThreadStore();
  const activeCommands = new ConnectThreadCommandService(activeThreads, () => now);
  await activeCommands.open({ ...scope, requestId: 'journey-source-proof-open', evidenceRef: 'opaque', channel: 'whatsapp' });
  let authorized = true, sent = 0;
  const statuses: string[] = [];
  const sourceStore: PushStore = { ...store,
    async list() { return [device]; }, async get() { return device; },
    async claim() { authorized = false; return true; },
    async result(_id, status) { statuses.push(status); },
  };
  const guarded = new InboxPushService(sourceStore, activeThreads, directory, async () => { sent++; }, registry, () => now);
  eligible = true;
  const outcome = await guarded.notifyAutomation({ ...scope, recipientUid: 'operator', eventId: 'synthetic-source-event',
    authorizeBeforeSend: async () => authorized });
  assert.equal(sent, 0, 'source revoked after reservation cannot reach Web Push transport');
  assert.equal(outcome.failed, 1);assert.deepEqual(statuses, ['suppressed_source_authority']);
}
console.log('Journey source proof after durable push claim: revocation blocks actual sender invocation. No real device delivery claimed.');

{
 const old=await threads.load(scope);assert(old);
 const followUpAt=new Date(+now-3600000).toISOString();
 const due={...old,mode:'human' as const,status:'waiting_person' as const,assignedTo:{type:'user' as const,ref:'operator'},followUpAt};
 let current=due;
 const followThreads={async load(){return current},async listByOrganization(){return [due]}};
 store.devices=[device];store.claims.clear();eligible=true;
 let delivered=0;
 const reminderPush=new InboxPushService(store,followThreads as unknown as InMemoryConnectThreadStore,directory,async (_d,payload)=>{delivered++;assert(payload.includes('retorno'));assert(!payload.includes('sensitive'));},registry,()=>now);
 const sweep=new InboxFollowUpSweep({organizationId:'org-a',threads:followThreads as unknown as InMemoryConnectThreadStore,push:reminderPush,now:()=>now});
 await sweep.run(10);await sweep.run(10);assert.equal(delivered,1,'scheduled waiting-person reminder deduplicated');
 store.claims.clear();current={...due,assignedTo:{type:'user',ref:'other'}};await sweep.run(10);assert.equal(delivered,1,'reassigned reminder suppressed');
 current=due;eligible=false;await sweep.run(10);assert.equal(delivered,1,'revoked queue access suppressed');
 eligible=true;store.devices=[{...device,quietStart:11,quietEnd:13}];await sweep.run(10);assert.equal(delivered,1,'quiet hours respected');
}
