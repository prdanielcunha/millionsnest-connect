import assert from 'node:assert/strict';
import { applyMusicDialogue, type MusicDialogueState } from '../core/runtime/whatsappMusicDialogue';
import { requestsScaleHistory, type ScaleChoice } from '../core/runtime/whatsappScaleHistory';
import { MusicScaleHistoryHttpTool } from '../core/runtime/musicScaleHistoryHttpTool';

async function main() {
  const now = Date.parse('2026-11-29T15:00:00Z');
  const scope = { organizationId: 'channel', conversationId: 'chat', locale: 'pt-BR' } as const;
  const source: ScaleChoice = { id: 's1', revision: 'rev1', date: '2026-11-15', time: '19:30', event: 'Culto',
    location: 'Cambé', songCount: 4, hasBand: true };
  let counter = 0;
  let state: MusicDialogueState | null = null;
  const send = (question: string) => {
    const timestamp = now + ++counter;
    const { state: next, decision } = applyMusicDialogue(state, {
      ...scope, question, eventId: String(counter), occurredAt: new Date(timestamp).toISOString(),
    }, timestamp);
    state = next;
    return decision;
  };
  for (const phrase of ['Escalas passadas', 'Quero clonar a escala', 'repete a eskala passada',
    'Quais foram as escalas anteriores?', 'Quero duplicar uma escala', 'past schedules', 'turnos pasados']) {
    assert.ok(requestsScaleHistory(phrase), phrase);
  }
  assert.equal(requestsScaleHistory('Qual a próxima escala?'), false);
  assert.equal(send('escala passada de 15/11/2026')?.kind, 'prompt');
  assert.deepEqual(send('sim'), { kind: 'history', date: '2026-11-15', locale: 'pt-BR' });
  assert.ok(state);
  (state as MusicDialogueState).pending = {
    kind: 'history-select', choices: [source], actorUid: 'u1', targetOrganizationId: 'org1',
  };
  assert.match(JSON.stringify(send('3')), /número da lista/);
  assert.match(JSON.stringify(send('1')), /nova data/);
  assert.match(JSON.stringify(send('31/11/2026')), /data válida/);
  assert.match(JSON.stringify(send('06/12/2026')), /19:30/);
  assert.match(JSON.stringify(send('manter')), /copiar a equipe/);
  assert.match(JSON.stringify(send('2')), /criar sem equipe/);
  const confirmed = send('Sim, confirmo!');
  assert.equal(confirmed?.kind, 'clone');
  if (confirmed?.kind !== 'clone') throw new Error('Missing confirmed command');
  assert.equal(confirmed.date, '2026-12-06');
  assert.equal(confirmed.time, '19:30');
  assert.equal(confirmed.copyBand, false);
  assert.notEqual(send('sim')?.kind, 'clone');
  const oldConfirmation = Object.entries((state as MusicDialogueState).actions).find(([, action]) => action.kind === 'clone');
  assert.ok(oldConfirmation);
  const stale = applyMusicDialogue(state, { ...scope, question: 'sim', eventId: oldConfirmation[0], occurredAt: new Date(now + counter).toISOString() }, now + counter);
  assert.equal(stale.decision, null, 'superseded clone confirmations cannot be executed again');

  let requests = 0;
  const tool = new MusicScaleHistoryHttpTool('https://musicscale.millionsnest.com', { resolve: async () => ({
    status: 'resolved', context: { actorUid: 'u1', organizationId: 'org1', organizationRole: 'leader',
      systemRole: null, globalAccess: false, permissions: [], capabilities: [], appAccess: { musicscale: true } },
  }) }, async (_url, init) => {
    requests++;
    assert.equal(init?.method, 'POST');
    assert.equal(JSON.parse(String(init?.body)).id, source.id);
    return Response.json({ organizationId: 'org1', id: 'draft1', status: 'draft' });
  });
  const input = { action: confirmed, authToken: 'test', confirmationId: 'a'.repeat(64), actorUid: 'u1', organizationId: 'org1' };
  assert.deepEqual(await tool.run({ ...input, actorUid: 'u2' }), { kind: 'error', code: 'ACCESS_DENIED' });
  assert.deepEqual(await tool.run({ ...input, organizationId: 'org2' }), { kind: 'error', code: 'ACCESS_DENIED' });
  assert.deepEqual(await tool.run({ ...input, confirmationId: 'a'.repeat(32) }), { kind: 'error', code: 'ACCESS_DENIED' });
  assert.equal(requests, 0);
  assert.deepEqual(await tool.run(input), { kind: 'saved', url: 'https://musicscale.millionsnest.com/scales/draft1' });
  assert.equal(requests, 1);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
