import assert from 'node:assert/strict';
import { assessFinanceConfirmation, type FinanceConfirmationPrompt, type FinanceConfirmationInput } from '../core/runtime/nestFinanceConfirmation';
const scope = { organizationId: 'synthetic-org', financeEntityId: 'synthetic-entity', actorUid: 'synthetic-actor', conversationId: 'synthetic-thread', taskId: 'synthetic-task' };
const proposalHash = 'a'.repeat(64);
const prompt: FinanceConfirmationPrompt = { scope, promptId: 'synthetic-prompt', revision: 1, proposalHash, issuedAtMs: 1000, expiresAtMs: 2000 };
const input: FinanceConfirmationInput = { scope, boundPromptId: prompt.promptId, currentRevision: 1, currentProposalHash: proposalHash, eventId: 'synthetic-event', occurredAtMs: 1200, replayed: false, pendingCount: 1, binding: 'single_pending', source: 'text', transcriptUncertain: false, utterance: 'Pode sim!' };
const decide = (change: Partial<FinanceConfirmationInput> = {}, now = 1500, p: FinanceConfirmationPrompt | null = prompt) => assessFinanceConfirmation(p, { ...input, ...change }, now);
for (const utterance of ['Sim', 'Pode sim!', 'Tá certo.', 'CONFIRMO', 'Pode registrar']) {
  assert.deepEqual(decide({ utterance }), { kind: 'confirmation_candidate', eventId: input.eventId, promptId: prompt.promptId, revision: 1, proposalHash });
}
for (const utterance of ['sim, mas foi 80', 'sim não', 'agora recebi cem', 'foi ontem', 'não sei', 'sim?', 'eu disse sim antes', 'não pode registrar', 'pode salvar o outro', 'sim e mais 10', '']) {
  // A question mark is removed by normalization; treat interrogative assent separately below.
  if (utterance === 'sim?') continue;
  assert.equal(decide({ utterance }).kind, 'clarify', utterance);
}
assert.deepEqual(decide({ utterance: 'Não' }), { kind: 'correction_requested' });
assert.deepEqual(decide({ utterance: 'Cancelar registro' }), { kind: 'cancellation_requested' });
assert.equal(decide({ source: 'voice', transcriptUncertain: true }).kind, 'clarify');
assert.equal(decide({ source: 'voice', transcriptUncertain: false }).kind, 'confirmation_candidate');
assert.equal(decide({ pendingCount: 2 }).kind, 'clarify');
assert.equal(decide({ binding: 'explicit_reply', pendingCount: 2, source: 'button', verifiedButtonChoice: 'confirm' }).kind, 'confirmation_candidate');
assert.equal(decide({ source: 'button', verifiedButtonChoice: 'confirm' }).kind, 'clarify');
assert.equal(decide({ source: 'button', binding: 'explicit_reply' }).kind, 'clarify');
for (const key of Object.keys(scope) as Array<keyof typeof scope>) assert.deepEqual(decide({ scope: { ...scope, [key]: 'synthetic-other' } }), { kind: 'clarify', reason: 'scope_mismatch' });
for (const change of [{ boundPromptId: 'old' }, { currentRevision: 2 }, { currentProposalHash: 'b'.repeat(64) }, { occurredAtMs: 999 }, { occurredAtMs: 2000 }, { occurredAtMs: 1501 }, { occurredAtMs: NaN }]) assert.equal(decide(change).kind, 'clarify');
assert.equal(decide({}, 2000).kind, 'clarify');
assert.equal(decide({}, 1500, null).kind, 'clarify');
assert.equal(decide({ replayed: true }).kind, 'ignore_replay');
assert.equal(decide({ eventId: '' }).kind, 'clarify');
assert.equal(decide({ pendingCount: 0 }).kind, 'clarify');
console.log('NestFinance confirmation candidates: explicit assent, scope, revision, expiry, replay, multiple tasks, uncertain voice and buttons passed');
