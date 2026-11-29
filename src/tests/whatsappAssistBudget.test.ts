import assert from 'node:assert/strict';
import { FirestoreAssistReplyDispatchStore } from '../core/inbox/firestoreAssistReplyDispatchStore';

type Document = { fields: Record<string, { stringValue: string }>; updateTime: string };
const documents = new Map<string, Document>();
let revision = 0;
const fetchImpl: typeof fetch = async (input, init) => {
  const url = new URL(String(input));
  if (init?.method === 'GET') {
    const name = decodeURI(url.pathname.slice('/v1/'.length));
    return documents.has(name) ? Response.json(documents.get(name)) : new Response(null, { status: 404 });
  }
  const { writes } = JSON.parse(String(init?.body));
  for (const { update, currentDocument } of writes) {
    const previous = documents.get(update.name);
    if (currentDocument.exists === false ? previous : previous?.updateTime !== currentDocument.updateTime) {
      return Response.json({ error: { status: 'FAILED_PRECONDITION' } }, { status: 400 });
    }
  }
  for (const { update } of writes) {
    documents.set(update.name, { fields: update.fields, updateTime: String(++revision) });
  }
  return Response.json({});
};

const store = new FirestoreAssistReplyDispatchStore({ fetchImpl, tokenProvider: {
  async getAccessToken() { return 'test-token'; },
} });
const input = {
  organizationId: 'tenant', conversationId: 'conversation', phoneNumberId: 'phone-a',
  now: '2026-11-29T12:00:00Z', bodyFingerprint: 'test-body',
};
const initial = await store.begin({ ...input, requestId: 'initial' });
assert.equal(initial.kind, 'created');
const budget = [...documents.values()].find(document => document.fields.dayCounts);
assert.ok(budget);
const day = Math.floor(Date.parse(input.now) / 86_400_000);
budget.fields.dayCounts.stringValue = JSON.stringify({ [day]: 899, [day - 32]: 900 });

const concurrent = await Promise.allSettled(['a', 'b'].map(requestId => store.begin({ ...input, requestId })));
assert.equal(concurrent.filter(result => result.status === 'fulfilled').length, 1);
const failed = concurrent.find(result => result.status === 'rejected');
assert.match(String(failed?.reason), /ASSIST_REPLY_BUDGET_REACHED/);
assert.equal((await store.begin({ ...input, requestId: 'initial' })).kind, 'existing');
assert.equal((await store.begin({ ...input, phoneNumberId: 'phone-b', requestId: 'new-phone' })).kind, 'created');
assert.equal((await store.begin({ ...input, now: '2027-01-01T12:00:00Z', requestId: 'new-period' })).kind, 'created');
console.log('WhatsApp Assist budget: atomic reservation, retry, concurrent limit and expiry passed.');
