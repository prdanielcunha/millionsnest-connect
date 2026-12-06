import assert from 'node:assert/strict';
import { applyMusicDialogue, type MusicDialogueState } from '../core/runtime/whatsappMusicDialogue';
import { attendanceIntent, attendancePrompt, type AttendanceAction } from '../core/runtime/whatsappAttendance';
import { MusicScaleAttendanceHttpTool } from '../core/runtime/musicScaleAttendanceHttpTool';
import { routeProduct } from '../core/routing/productRouting';

const when = Date.parse('2026-12-06T12:00:00Z');
const target = { id: 'scale_1', date: '2026-12-12', time: '19:30', actorUid: 'user1', organizationId: 'org1', scope: '2026-12-12' };
let index = 0;
let state: MusicDialogueState | null = null;
function send(question: string, eventId = String(++index)) {
  const now = when + index * 1000;
  const result = applyMusicDialogue(state, { question, locale: 'pt-BR', organizationId: 'channel',
    conversationId: 'chat', eventId, occurredAt: new Date(now).toISOString() }, now);
  state = result.state;
  return result.decision;
}
assert.equal(routeProduct('Quero confirmar presença', null, when).product, 'musicscale');
assert.equal(attendanceIntent('Já confirmei minha presença?'), null);
assert.equal(attendanceIntent('Como está minha presença?'), null);
assert.equal(attendanceIntent('Qual minha próxima escala?'), null);
assert.deepEqual(send('Quero confirmar presença em 12/12/2026'),
  { kind: 'attendance-preview', status: 'accepted', scope: '2026-12-12', locale: 'pt-BR' });
assert.match(JSON.stringify(send('Confirmar presença em 12/12/2026 ou 13/12/2026')), /uma data por vez/);
assert.equal(send('Responder à escala')?.kind, 'attendance-preview');
const choice = attendancePrompt(target, undefined, 'pt-BR');
assert.ok(state);
(state as MusicDialogueState).pending = choice.pending;
assert.match(JSON.stringify(send('2')), /Talvez.*12\/12\/2026/);
const confirmed = send('sim');
assert.equal(confirmed?.kind, 'attendance-save');
assert.deepEqual(send('sim', String(index)), confirmed);
send('obrigado');
assert.equal(send('sim', String(index - 1)), null);

async function transport() {
  let posts = 0;
  let changed = false;
  let deadline = false;
  let denied = false;
  const tool = new MusicScaleAttendanceHttpTool('https://musicscale.millionsnest.com', { async resolve() {
    if (denied) return { status: 'denied', reason: 'test' };
    return { status: 'resolved', context: { actorUid: 'user1', organizationId: 'org1', organizationRole: 'member',
      systemRole: null, globalAccess: false, permissions: [], capabilities: [], appAccess: { musicscale: true } } };
  } }, async (url, init) => {
    const path = new URL(String(url)).pathname;
    const headers = new Headers(init?.headers);
    assert.equal(headers.get('x-organization-id'), 'org1');
    if (path.endsWith('/presence')) {
      return Response.json({ success: true, organizationId: 'org1', scope: '2026-12-12',
        schedule: { ...target, ...(changed ? { time: '20:00' } : {}) } });
    }
    posts++;
    assert.equal(path, '/api/v1/music-scales/scale_1/my-response');
    assert.equal(init?.method, 'POST');
    assert.equal(headers.get('idempotency-key'), 'connect-wa-rsvp-evt');
    assert.deepEqual(JSON.parse(String(init?.body)), { status: 'maybe' });
    return deadline ? Response.json({ errorCode: 'RESPONSE_DEADLINE_PASSED' }, { status: 400 })
      : Response.json({ success: true, musicScaleId: 'scale_1', userId: 'user1', status: 'maybe', updatedResponseCount: 1 });
  });
  const action: AttendanceAction = { kind: 'attendance-save', target, status: 'maybe', locale: 'pt-BR' };
  const input = { action, authToken: 'test-token', actorUid: 'user1', organizationId: 'org1', confirmationId: 'evt' };
  assert.equal((await tool.run({ ...input, action: { kind: 'attendance-preview', scope: target.scope, locale: 'pt-BR' } })).kind, 'preview');
  assert.equal(posts, 0);
  assert.deepEqual(await tool.run({ ...input, actorUid: 'changed-user' }), { kind: 'error', reason: 'denied' });
  denied = true;
  assert.deepEqual(await tool.run(input), { kind: 'error', reason: 'denied' });
  denied = false;
  changed = true;
  assert.deepEqual(await tool.run(input), { kind: 'error', reason: 'changed' });
  assert.equal(posts, 0);
  changed = false;
  deadline = true;
  assert.deepEqual(await tool.run(input), { kind: 'error', reason: 'deadline' });
  deadline = false;
  assert.deepEqual(await tool.run(input), { kind: 'saved' });
  assert.equal(posts, 2);
}
transport().catch(error => { console.error(error); process.exitCode = 1; });
