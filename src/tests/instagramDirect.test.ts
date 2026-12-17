import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { createInstagramDirectHandlers, readInstagramDirectConfig } from '../core/channels/instagramDirect';
import { createInstagramHumanReplyChannel } from '../core/channels/instagramReply';
import { InMemoryConnectThreadStore } from '../core/inbox/threadStore';
import type { ConnectMessageContentRecord } from '../core/inbox/messageContentStore';

const env = {
  CONNECT_INSTAGRAM_DIRECT_ENABLED: 'true',
  CONNECT_INSTAGRAM_ACCOUNT_ID: '111111',
  CONNECT_INSTAGRAM_ORGANIZATION_ID: 'test-org',
  CONNECT_INSTAGRAM_APP_SECRET: 'a'.repeat(32),
  CONNECT_INSTAGRAM_VERIFY_TOKEN: 'b'.repeat(32),
};
const config = readInstagramDirectConfig(env);
assert.ok(config);
assert.equal(readInstagramDirectConfig({ ...env, CONNECT_HOMOLOGATION_READ_ONLY: 'true' }), null);
assert.equal(readInstagramDirectConfig({ ...env, CONNECT_INSTAGRAM_ORGANIZATION_ID: '' }), null);
assert.equal(createInstagramHumanReplyChannel(env), undefined);
assert.equal(createInstagramHumanReplyChannel({...env,CONNECT_INSTAGRAM_ACCESS_TOKEN:'mock-token',CONNECT_INSTAGRAM_GRAPH_API_VERSION:'v27.0'}),undefined,'independent outbound opt-in required');

const threads = new InMemoryConnectThreadStore();
const stored = new Map<string, ConnectMessageContentRecord>();
const handlers = createInstagramDirectHandlers(config, {
  async put(record) {
    const prior = stored.get(record.messageId);
    if (prior) return { kind: 'duplicate', record: prior };
    stored.set(record.messageId, record);
    return { kind: 'created', record };
  },
}, threads);
const app = express();
app.get('/webhook', handlers.verify);
app.post('/webhook', express.raw({ type: 'application/json' }), handlers.receive);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');

try {
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/webhook`;
  const challenge = '?hub.mode=subscribe&hub.challenge=1234&hub.verify_token=';
  assert.equal((await fetch(url + challenge + 'invalid')).status, 403);
  const verified = await fetch(url + challenge + config.verifyToken);
  assert.equal(verified.status, 200);
  assert.equal(await verified.text(), '1234');

  const timestamp = Date.now();
  const messaging = {
    sender: { id: '222222' }, recipient: { id: config.accountId },
    timestamp, message: { mid: 'direct-message-1', text: 'Olá, gostaria de um orçamento.' },
  };
  const envelope = JSON.stringify({
    object: 'instagram',
    entry: [
      { id: '333333', messaging: [{ ...messaging, message: { mid: 'foreign', text: 'Foreign' } }] },
      { id: config.accountId, messaging: [
        { ...messaging, recipient: { id: '333333' } },
        { ...messaging, message: { ...messaging.message, is_echo: true } },
        { ...messaging, message: { ...messaging.message, mid: '\\bad-id' } },
        messaging,
      ] },
    ],
  });
  const request = (signature: string) => fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': signature },
    body: envelope,
  });
  const validSignature = `sha256=${createHmac('sha256', config.appSecret).update(envelope).digest('hex')}`;
  assert.equal((await request(`sha256=${'0'.repeat(64)}`)).status, 403);
  assert.equal(stored.size, 0);
  assert.equal((await request(validSignature)).status, 204);
  assert.equal((await request(validSignature)).status, 204);
  assert.equal(stored.size, 1);
  const [message] = stored.values();
  assert.equal(message.channel, 'instagram');
  assert.equal(message.organizationId, config.organizationId);
  assert.equal(message.body, messaging.message.text);
  const inbox = await threads.listByOrganization({ organizationId: config.organizationId });
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].status, 'waiting_team');
  assert.equal(inbox[0].sourceEventCount, 3);
  assert.deepEqual(await threads.listByOrganization({ organizationId: 'another-org' }), []);
} finally {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}

let requests = 0;
const channel = createInstagramHumanReplyChannel({
  ...env, CONNECT_INSTAGRAM_REPLY_ENABLED:'true', CONNECT_INSTAGRAM_ACCESS_TOKEN: 'mock-token', CONNECT_INSTAGRAM_GRAPH_API_VERSION: 'v27.0',
}, async (url, init) => {
  requests++;
  assert.equal(url, 'https://graph.instagram.com/v27.0/111111/messages');
  assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer mock-token');
  assert.equal(init?.redirect, 'error');
  assert.deepEqual(JSON.parse(String(init?.body)), { recipient: { id: '222222' }, message: { text: 'Olá!' } });
  return Response.json({ message_id: 'provider-outbound-1' });
});
assert.ok(channel);
await assert.rejects(channel.sendText({ recipientId: '111111', text: 'Olá!' }), /RECIPIENT_CONTEXT_MISSING/);
assert.deepEqual(await channel.sendText({ recipientId: '222222', text: 'Olá!' }), { providerMessageId: 'provider-outbound-1' });
assert.equal(requests, 1);
console.log('Instagram Direct: webhook, isolamento, reentrega e adapter de resposta verificados.');
