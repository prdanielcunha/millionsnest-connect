import { createHash, createHmac } from 'node:crypto';
import { AddressInfo } from 'node:net';
import {
  createAssistantCaseHandler,
  validateAssistantCasePayload,
  assistantCaseConversationId,
} from '../core/support/assistantCaseHttp';
import { InMemoryConnectThreadStore } from '../core/inbox/threadStore';
import type { InboxInternalNote, InboxInternalNoteStore } from '../core/inbox/inboxInternalNoteStore';
import { makeInboxInternalNote } from '../core/inbox/inboxInternalNoteStore';
import { createConnectServer } from '../server/createConnectServer';

let passed = 0;
function check(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
  passed++;
}

const SECRET = 'test-assistant-case-secret-0123456789abcdef';
const now = new Date('2026-12-27T12:00:00.000Z');

function payload(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    sourceApp: 'musicscale',
    channel: 'musicscale_assistant',
    caseId: createHash('sha256').update('org-1:case-ref-1').digest('hex'),
    organizationId: 'org-1',
    evidenceRef: 'musicscale-assistant-case:case-ref-1',
    actorUid: 'user-1',
    locale: 'pt-BR',
    route: '/escalas',
    selectedProblem: 'vocal_not_appearing',
    diagnosisCode: 'formation_member_missing',
    attempted: ['reabrir a escala'],
    summaryMasked: 'Vocal nao aparece na escala de domingo. Contato [email].',
    occurredAt: now.toISOString(),
    ...overrides,
  };
}

class MemoryNoteStore implements InboxInternalNoteStore {
  notes: InboxInternalNote[] = [];
  async add(input: { organizationId: string; conversationId: string; actorUid: string; requestId: string; body: string }) {
    const note = makeInboxInternalNote(input, now);
    const existing = this.notes.find((n) => n.noteId === note.noteId);
    if (existing) return { kind: 'duplicate' as const, note: existing };
    this.notes.push(note);
    return { kind: 'created' as const, note };
  }
  async list(input: { organizationId: string; conversationId: string }) {
    return this.notes.filter((n) => n.organizationId === input.organizationId && n.conversationId === input.conversationId);
  }
}

function signedRequest(body: unknown, secret = SECRET, timestamp = String(+now)) {
  const raw = Buffer.from(JSON.stringify(body));
  const signature = createHmac('sha256', secret)
    .update(`musicscale-assistant\n${timestamp}\n`).update(raw).digest('hex');
  return {
    body: raw,
    headers: { 'x-connect-timestamp': timestamp, 'x-connect-signature': signature },
  } as any;
}

function fakeResponse() {
  const res: any = { statusCode: 0, body: null, headers: {} as Record<string, string> };
  res.setHeader = (k: string, v: string) => { res.headers[k] = v; };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: unknown) => { res.body = body; return res; };
  return res;
}

async function main() {
  // Validação de payload (allowlist)
  check(validateAssistantCasePayload(payload(), +now).organizationId === 'org-1', 'payload valido aceito');
  for (const bad of [
    payload({ email: 'a@b.com' }),
    payload({ caseId: 'curto' }),
    payload({ channel: 'whatsapp' }),
    payload({ summaryMasked: 'x'.repeat(2001) }),
    payload({ occurredAt: '2020-01-01T00:00:00.000Z' }),
  ]) {
    let threw = false;
    try { validateAssistantCasePayload(bad, +now); } catch { threw = true; }
    check(threw, 'payload fora da allowlist barrado');
  }

  const threadStore = new InMemoryConnectThreadStore();
  const noteStore = new MemoryNoteStore();
  const handler = createAssistantCaseHandler({
    threadStore, noteStore, secret: SECRET, now: () => now,
  });

  // Assinatura inválida / expirada
  let res = fakeResponse();
  await handler(signedRequest(payload(), 'outro-segredo-com-mais-de-32-caracteres!!'), res);
  check(res.statusCode === 401, 'assinatura invalida 401');
  res = fakeResponse();
  await handler(signedRequest(payload(), SECRET, String(+now - 10 * 60000)), res);
  check(res.statusCode === 401, 'assinatura expirada 401');

  // Payload inválido com assinatura válida
  res = fakeResponse();
  await handler(signedRequest(payload({ telefone: '43999999999' })), res);
  check(res.statusCode === 400, 'payload invalido 400');

  // Caso válido: thread waiting_team/human + nota interna, sem resumo no evento
  res = fakeResponse();
  await handler(signedRequest(payload()), res);
  check(res.statusCode === 202 && res.body.accepted === true && res.body.duplicate === false, 'caso aceito 202');
  check(res.headers['Cache-Control'] === 'no-store', 'no-store');
  const conversationId = assistantCaseConversationId(payload().caseId);
  const projection = await threadStore.load({ organizationId: 'org-1', conversationId });
  check(projection?.status === 'waiting_team', 'waiting_team');
  check(projection?.mode === 'human' && projection?.automationPaused === true, 'human + automacao pausada');
  check(projection?.supportContext?.product === 'musicscale', 'supportContext musicscale');
  const events = await threadStore.readEvents({ organizationId: 'org-1', conversationId });
  check(events.length === 3, 'tres eventos');
  check(!JSON.stringify(events).includes('Vocal nao aparece'), 'resumo fora dos eventos da thread');
  check(noteStore.notes.length === 1 && noteStore.notes[0].body.includes('Vocal nao aparece'), 'resumo na nota interna');

  // Reenvio idempotente
  res = fakeResponse();
  await handler(signedRequest(payload()), res);
  check(res.statusCode === 202 && res.body.duplicate === true, 'duplicate idempotente');
  check(noteStore.notes.length === 1, 'nota nao duplica');
  check((await threadStore.readEvents({ organizationId: 'org-1', conversationId })).length === 3, 'eventos nao duplicam');

  // Flag off (default): rota composta responde 404 sem segredo/flag
  const app = createConnectServer({ env: {} });
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const response = await fetch(`${origin}/api/core/support/cases`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload()),
    });
    const body = await response.json() as { code?: string };
    check(response.status === 404 && body.code === 'SUPPORT_CASES_DISABLED', 'flag off 404 SUPPORT_CASES_DISABLED');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  console.log(`assistantCase: ${passed} checks passed`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
