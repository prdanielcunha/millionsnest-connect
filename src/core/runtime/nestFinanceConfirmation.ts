/** Compatibility wrapper for NestFinance #464/#465. Existing scoped
 * candidate behavior remains; universal scope adds explicit channel/product.
 * Never use either entrypoint as permission to commit or post. */
import { assessScopedConfirmation, nonemptyConfirmationField, type ConfirmationPrompt, type ConfirmationInput, type ConfirmationDecision } from './universalConfirmation';
export type FinanceConfirmationScope = Readonly<{
  organizationId: string; financeEntityId: string; actorUid: string;
  conversationId: string; taskId: string;
}>;

export type FinanceConfirmationPrompt = ConfirmationPrompt<FinanceConfirmationScope>;
export type FinanceConfirmationInput = Omit<ConfirmationInput<FinanceConfirmationScope>,'source'> & Readonly<{source:'text'|'voice'|'button'}>;
export type FinanceConfirmationDecision = ConfirmationDecision;
const scopeKeys = ['organizationId','financeEntityId','actorUid','conversationId','taskId'] as const;
export function assessFinanceConfirmation(prompt: FinanceConfirmationPrompt | null, input: FinanceConfirmationInput, nowMs: number): FinanceConfirmationDecision {
  return assessScopedConfirmation(prompt,input,nowMs,s=>!!s && scopeKeys.every(k=>nonemptyConfirmationField(s[k])),(a,b)=>scopeKeys.every(k=>a[k]===b[k]));
}
