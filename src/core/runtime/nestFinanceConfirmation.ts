/**
 * Pure, fail-closed confirmation candidate boundary for NestFinance Assist.
 * No IO, no authorization, no transaction creation. The caller must obtain all
 * scope, prompt binding, timestamps and replay facts from verified server state.
 * A candidate is NOT permission: domain reauthorization, atomic CAS/idempotency
 * and the canonical draft API remain mandatory. Never use for posting.
 */
export type FinanceConfirmationScope = Readonly<{
  organizationId: string; financeEntityId: string; actorUid: string;
  conversationId: string; taskId: string;
}>;
export type FinanceConfirmationPrompt = Readonly<{
  scope: FinanceConfirmationScope; promptId: string; revision: number;
  proposalHash: string; issuedAtMs: number; expiresAtMs: number;
}>;
export type FinanceConfirmationInput = Readonly<{
  scope: FinanceConfirmationScope; boundPromptId: string; currentRevision: number;
  currentProposalHash: string; eventId: string; occurredAtMs: number;
  replayed: boolean; pendingCount: number;
  binding: 'explicit_reply' | 'single_pending';
  source: 'text' | 'voice' | 'button';
  // Voice must be supported by an unambiguous transcription, not a model intent.
  transcriptUncertain: boolean;
  utterance: string;
  // Button payload verified against the specific outbound prompt by caller.
  verifiedButtonChoice?: 'confirm' | 'correct' | 'cancel';
}>;
export type FinanceConfirmationDecision =
  | { kind: 'confirmation_candidate'; eventId: string; promptId: string; revision: number; proposalHash: string }
  | { kind: 'clarify'; reason: 'missing_context' | 'stale' | 'ambiguous' | 'scope_mismatch' | 'uncertain_voice' }
  | { kind: 'correction_requested' | 'cancellation_requested' }
  | { kind: 'ignore_replay' };
const scopeKeys = ['organizationId', 'financeEntityId', 'actorUid', 'conversationId', 'taskId'] as const;
const nonempty = (s: unknown): s is string => typeof s === 'string' && s.trim().length > 0;
const hash = (s: unknown) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const normalized = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[.!?]+$/g, '').replace(/\s+/g, ' ').trim();
const confirmations = new Set(['sim', 'pode', 'pode sim', 'isso mesmo', 'esta certo', 'ta certo', 'confirmo', 'pode registrar', 'pode salvar', 'confirmar registro']);
const corrections = new Set(['nao', 'nao esta certo', 'nao ta certo', 'corrigir', 'quero corrigir', 'corrigir informacoes']);
const cancellations = new Set(['cancelar registro', 'cancele esse registro', 'cancela esse registro']);
export function assessFinanceConfirmation(prompt: FinanceConfirmationPrompt | null, input: FinanceConfirmationInput, nowMs: number): FinanceConfirmationDecision {
  if (input.replayed === true) return { kind: 'ignore_replay' };
  if (!prompt || !nonempty(input.eventId) || !nonempty(prompt.promptId) || !nonempty(input.boundPromptId) ||
      input.replayed !== false || !Number.isSafeInteger(input.pendingCount) || input.pendingCount < 1 ||
      !scopeKeys.every(key => nonempty(prompt.scope[key]) && nonempty(input.scope[key]))) {
    return { kind: 'clarify', reason: 'missing_context' };
  }
  if (!scopeKeys.every(key => prompt.scope[key] === input.scope[key])) return { kind: 'clarify', reason: 'scope_mismatch' };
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
  if (input.source === 'button') {
    if (input.binding !== 'explicit_reply') return { kind: 'clarify', reason: 'ambiguous' };
    choice = input.verifiedButtonChoice;
  } else if ((input.source === 'text' || input.source === 'voice') && typeof input.utterance === 'string') {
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
