/** Shared pure confirmation primitive. A candidate is never authorization.
 * All binding, replay, scope and revision evidence must come from verified server state.
 * Domain authorization and durable CAS/idempotency are separate mandatory gates. */
export type ConfirmationPrompt<S> = Readonly<{
  scope: S; promptId: string; revision: number;
  proposalHash: string; issuedAtMs: number; expiresAtMs: number;
}>;
export type ConfirmationInput<S> = Readonly<{
  scope: S; boundPromptId: string; currentRevision: number;
  currentProposalHash: string; eventId: string; occurredAtMs: number;
  replayed: boolean; pendingCount: number;
  binding: 'explicit_reply' | 'single_pending';
  source: 'text' | 'voice' | 'button' | 'list';
  // Voice must be supported by an unambiguous transcription, not a model intent.
  transcriptUncertain: boolean;
  utterance: string;
  // Button payload verified against the specific outbound prompt by caller.
  verifiedButtonChoice?: 'confirm' | 'correct' | 'cancel';
}>;
export type ConfirmationDecision =
  | { kind: 'confirmation_candidate'; eventId: string; promptId: string; revision: number; proposalHash: string }
  | { kind: 'clarify'; reason: 'missing_context' | 'stale' | 'ambiguous' | 'scope_mismatch' | 'uncertain_voice' }
  | { kind: 'correction_requested' | 'cancellation_requested' }
  | { kind: 'ignore_replay' };
export const nonemptyConfirmationField = (s: unknown): s is string => typeof s === 'string' && s.trim().length > 0;
const hash = (s: unknown) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const normalized = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[.!]+$/g, '').replace(/\s+/g, ' ').trim();
const confirmations = new Set(['sim', 'pode', 'pode sim', 'isso mesmo', 'esta certo', 'ta certo', 'confirmo', 'pode registrar', 'pode salvar', 'confirmar registro']);
const corrections = new Set(['nao', 'nao esta certo', 'nao ta certo', 'corrigir', 'quero corrigir', 'corrigir informacoes']);
const cancellations = new Set(['cancelar registro', 'cancele esse registro', 'cancela esse registro']);
export function assessScopedConfirmation<S>(prompt: ConfirmationPrompt<S> | null, input: ConfirmationInput<S>, nowMs: number, validScope: (scope: S) => boolean, equalScope: (left: S, right: S) => boolean): ConfirmationDecision {
  if (input?.replayed === true) return { kind: 'ignore_replay' };
  if (!input || !prompt || !nonemptyConfirmationField(input.eventId) || !nonemptyConfirmationField(prompt.promptId) || !nonemptyConfirmationField(input.boundPromptId) ||
      input.replayed !== false || !Number.isSafeInteger(input.pendingCount) || input.pendingCount < 1 ||
      !validScope(prompt.scope) || !validScope(input.scope)) {
    return { kind: 'clarify', reason: 'missing_context' };
  }
  if (!equalScope(prompt.scope, input.scope)) return { kind: 'clarify', reason: 'scope_mismatch' };
  if (!Number.isSafeInteger(prompt.revision) || prompt.revision < 1 ||
      !hash(prompt.proposalHash) || !hash(input.currentProposalHash) ||
      prompt.promptId !== input.boundPromptId || prompt.revision !== input.currentRevision ||
      prompt.proposalHash !== input.currentProposalHash ||
      ![prompt.issuedAtMs, prompt.expiresAtMs, input.occurredAtMs, nowMs].every(Number.isSafeInteger) ||
      prompt.expiresAtMs <= prompt.issuedAtMs || input.occurredAtMs < prompt.issuedAtMs ||
      input.occurredAtMs >= prompt.expiresAtMs || input.occurredAtMs > nowMs || nowMs >= prompt.expiresAtMs) {
    return { kind: 'clarify', reason: 'stale' };
  }
  if ((input.binding !== 'explicit_reply' && input.binding !== 'single_pending') ||
      (input.binding === 'single_pending' && input.pendingCount !== 1)) return { kind: 'clarify', reason: 'ambiguous' };
  if (input.source === 'voice' && input.transcriptUncertain !== false) return { kind: 'clarify', reason: 'uncertain_voice' };
  let choice: 'confirm' | 'correct' | 'cancel' | undefined;
  if (input.source === 'button' || input.source === 'list') {
    if (input.binding !== 'explicit_reply') return { kind: 'clarify', reason: 'ambiguous' };
    choice = input.verifiedButtonChoice;
  } else if ((input.source === 'text' || input.source === 'voice') && typeof input.utterance === 'string' && input.utterance.length <= 512) {
    const text = normalized(input.utterance);
    // Exact phrases only: e.g. "sim, mas foi 80" is never a confirmation.
    if (confirmations.has(text)) choice = 'confirm';
    else if (corrections.has(text)) choice = 'correct';
    else if (cancellations.has(text)) choice = 'cancel';
  }
  if (choice === 'correct') return { kind: 'correction_requested' };
  if (choice === 'cancel') return { kind: 'cancellation_requested' };
  if (choice !== 'confirm') return { kind: 'clarify', reason: 'ambiguous' };
  return { kind: 'confirmation_candidate', eventId: input.eventId, promptId: prompt.promptId, revision: prompt.revision, proposalHash: prompt.proposalHash };
}

type CommonScope = Readonly<{ actorUid: string; conversationId: string; taskId: string; channel: 'whatsapp' | 'inapp' }>;
export type UniversalConfirmationScope = CommonScope & (
  | Readonly<{ product: 'nestfinance'; organizationId: string; financeEntityId: string }>
  | Readonly<{ product: 'nestbalance'; householdId: string; visibility: 'household' }>
  | Readonly<{ product: 'nestbalance'; householdId: string; visibility: 'personal'; ownerUid: string }>
);
function scopeParts(s: UniversalConfirmationScope): readonly string[] | null {
  if (!s || !['whatsapp','inapp'].includes(s.channel)) return null;
  const common = [s.product,s.channel,s.actorUid,s.conversationId,s.taskId];
  let parts: string[];
  if (s.product === 'nestfinance') {
    if ('householdId' in s || 'ownerUid' in s || 'visibility' in s) return null;
    parts = [...common,s.organizationId,s.financeEntityId];
  } else if (s.product === 'nestbalance') {
    if ('organizationId' in s || 'financeEntityId' in s) return null;
    if (s.visibility === 'personal') parts = [...common,s.visibility,s.householdId,s.ownerUid];
    else if (s.visibility === 'household' && !('ownerUid' in s)) parts = [...common,s.visibility,s.householdId];
    else return null;
  } else return null;
  return parts.every(x => nonemptyConfirmationField(x) && x.length <= 180) ? parts : null;
}
export function assessUniversalConfirmation(prompt: ConfirmationPrompt<UniversalConfirmationScope> | null, input: ConfirmationInput<UniversalConfirmationScope>, nowMs: number): ConfirmationDecision {
  return assessScopedConfirmation(prompt,input,nowMs,s=>scopeParts(s)!==null,(a,b)=>JSON.stringify(scopeParts(a))===JSON.stringify(scopeParts(b)));
}
