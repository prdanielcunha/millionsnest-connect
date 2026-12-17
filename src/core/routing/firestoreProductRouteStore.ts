import { GoogleMetadataAccessTokenProvider, type ConnectRuntimeAccessTokenProvider } from '../inbox/firestoreThreadStore';
import { applyProductRoute, routingId, type ProductRouteStore, type ProductRoutingState } from './productRouting';
import { applyMusicDialogue, attachNative, type MusicDialogueInput, type MusicDialogueState, type WhatsAppMusicDialogueStore } from '../runtime/whatsappMusicDialogue';

import {applyFinanceIntake,financeIntakeDialogueId,type FinanceIntakeUpdate,type FinanceIntakeState,type FinanceIntakeContinuationStore} from './nestFinanceIntakeContinuation';

type RouteScope = { organizationId: string; conversationId: string };
type RoutingDocument = { updateTime: string; fields: { recordJson: { stringValue: string } } };
export class FirestoreProductRouteStore implements ProductRouteStore, WhatsAppMusicDialogueStore, FinanceIntakeContinuationStore {
  private readonly base: string;
  private readonly token: ConnectRuntimeAccessTokenProvider;
  constructor(projectId: string, private readonly fetchImpl: typeof fetch = fetch, token?: ConnectRuntimeAccessTokenProvider) {
    if (!/^[a-z0-9][a-z0-9-]{4,62}[a-z0-9]$/.test(projectId)) throw new Error('INVALID_FIRESTORE_PROJECT_ID');
    this.base = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/connectProductRoutes/`;
    this.token = token ?? new GoogleMetadataAccessTokenProvider({ fetchImpl });
  }
  async decide(input: Parameters<ProductRouteStore['decide']>[0], nowMs: number, originSecret?: string) {
    return this.update(input, routingId(input.organizationId, input.conversationId), state => {
      const applied = applyProductRoute(state as ProductRoutingState | null, input, nowMs, originSecret);
      return { ...applied, expiresAt: nowMs + 90 * 86400000 };
    });
  }

  async advanceFinanceIntake(input:FinanceIntakeUpdate,nowMs:number){
    return this.update(input,financeIntakeDialogueId(input),state=>applyFinanceIntake(state as FinanceIntakeState|null,input,nowMs));
  }

  async resetMusicDialogue(input:Pick<MusicDialogueInput,'organizationId'|'conversationId'|'eventId'|'occurredAt'>,nowMs:number){
    return this.update<MusicDialogueState|null,boolean>(input,this.dialogueId(input),state=>{
      if(!state||state.organizationId!==input.organizationId||state.conversationId!==input.conversationId||state.occurredAt>input.occurredAt)return {state,decision:false,duplicate:true,expiresAt:state?.expiresAt??nowMs};
      return {state:{...state,pending:null,actions:{},occurredAt:input.occurredAt,expiresAt:nowMs},decision:true,duplicate:false,expiresAt:nowMs};
    });
  }

  async advanceMusicDialogue(input: MusicDialogueInput, nowMs: number) {
    return this.update(input, this.dialogueId(input), state => {
      const applied = applyMusicDialogue(state as MusicDialogueState | null, input, nowMs);
      return { ...applied, expiresAt: applied.state.expiresAt };
    });
  }

  async completeMusicLookup(
    input: Pick<MusicDialogueInput, 'organizationId' | 'conversationId' | 'eventId'>,
    result: Extract<NonNullable<MusicDialogueState['pending']>, { kind: 'history-select' | 'attendance-choice' | 'attendance-confirm' }> | null,
    text: string,
    nowMs: number,
  ) {
    return this.update<MusicDialogueState | null, string | null>(input, this.dialogueId(input), state => {
      const expiresAt = state?.expiresAt ?? nowMs;
      if (!state || state.organizationId !== input.organizationId || state.conversationId !== input.conversationId || expiresAt <= nowMs) {
        return { state, decision: null, expiresAt, duplicate: true };
      }
      const action = state.actions[input.eventId];
      if (action?.kind === 'prompt') return { state, decision: action.text, expiresAt, duplicate: true };
      if ((action?.kind !== 'history' && action?.kind !== 'attendance-preview') || Object.keys(state.actions).at(-1) !== input.eventId) {
        return { state, decision: null, expiresAt, duplicate: true };
      }
      return {
        state: { ...state, pending: result, actions: { ...state.actions, [input.eventId]: attachNative({ kind: 'prompt', text }, result, state.locale, input.eventId) } },
        decision: text, expiresAt, duplicate: false,
      };
    });
  }

  async readMusicAction(input: Pick<MusicDialogueInput, 'organizationId' | 'conversationId' | 'eventId'>, nowMs: number) {
    this.validateScope(input);
    const doc = await this.read(this.base + this.dialogueId(input), await this.headers());
    if (!doc) return null;
    const state = JSON.parse(doc.fields.recordJson.stringValue) as MusicDialogueState;
    if (state.organizationId !== input.organizationId || state.conversationId !== input.conversationId) throw new Error('MUSIC_DIALOGUE_SCOPE_MISMATCH');
    return state.expiresAt > nowMs && Object.hasOwn(state.actions, input.eventId) ? state.actions[input.eventId] : null;
  }

  async reserveMusicVoice(input: { organizationId: string; phoneNumberId: string; eventId: string }, nowMs: number) {
    const windowMs = 32 * 86_400_000;
    const limit = 60;
    type VoiceBudget = RouteScope & { attempts: Record<string, number> };
    type VoiceDecision = 'reserved' | 'duplicate' | 'limit';
    const scope = {
      organizationId: input.organizationId,
      conversationId: routingId('whatsapp-voice-number-v1', input.phoneNumberId),
      eventId: input.eventId,
    };
    return this.update<VoiceBudget, VoiceDecision>(scope, routingId('whatsapp-voice-budget-v1', scope.conversationId), state => {
      if (state && (state.organizationId !== scope.organizationId || state.conversationId !== scope.conversationId)) {
        throw new Error('WHATSAPP_VOICE_BUDGET_SCOPE_MISMATCH');
      }
      const attempts = Object.entries(state?.attempts ?? {}).filter(([, occurred]) => occurred > nowMs - windowMs);
      const budget = { organizationId: scope.organizationId, conversationId: scope.conversationId, attempts: Object.fromEntries(attempts) };
      if (Object.hasOwn(budget.attempts, scope.eventId)) return { state: budget, decision: 'duplicate', duplicate: true, expiresAt: nowMs + windowMs };
      if (attempts.length >= limit) return { state: budget, decision: 'limit', duplicate: true, expiresAt: nowMs + windowMs };
      budget.attempts[scope.eventId] = nowMs;
      return { state: budget, decision: 'reserved', duplicate: false, expiresAt: nowMs + windowMs };
    });
  }

  async hasMusicScaleContext(input: RouteScope): Promise<boolean> {
    this.validateScope({ ...input, eventId: 'music-context' });
    const doc = await this.read(this.base + routingId(input.organizationId, input.conversationId), await this.headers());
    const state = doc ? JSON.parse(doc.fields.recordJson.stringValue) as ProductRoutingState : null;
    return state?.organizationId === input.organizationId &&
      state.conversationId === input.conversationId && state.product === 'musicscale';
  }

  private dialogueId(scope: RouteScope): string {
    return routingId('whatsapp-music-dialogue-v1', scope.organizationId, scope.conversationId);
  }

  private validateScope(input: RouteScope & { eventId: string }) {
    for (const scope of [input.organizationId, input.conversationId, input.eventId]) {
      if (!scope || scope.length > 180 || /[\\/]/.test(scope)) throw new Error('INVALID_PRODUCT_ROUTING_SCOPE');
    }
  }

  private async headers() {
    return { Authorization: `Bearer ${await this.token.getAccessToken()}`, 'Content-Type': 'application/json' };
  }

  private async read(url: string, headers: Record<string, string>): Promise<RoutingDocument | null> {
    const response = await this.fetchImpl(url, { headers, signal: AbortSignal.timeout(8000) });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error('PRODUCT_ROUTING_STORAGE_UNAVAILABLE');
    return await response.json() as RoutingDocument;
  }

  private async update<State, Decision>(
    input: RouteScope & { eventId: string },
    id: string,
    apply: (state: State | null) => { state: State; decision: Decision; duplicate: boolean; expiresAt: number },
  ): Promise<Decision> {
    this.validateScope(input);
    const url = this.base + id;
    const headers = await this.headers();
    for (let attempt = 0; attempt < 3; attempt++) {
      const doc = await this.read(url, headers);
      const state = doc ? JSON.parse(doc.fields.recordJson.stringValue) as State : null;
      const applied = apply(state);
      if (applied.duplicate) return applied.decision;
      const condition = doc ? `currentDocument.updateTime=${encodeURIComponent(doc.updateTime)}` : 'currentDocument.exists=false';
      const write = await this.fetchImpl(`${url}?${condition}`, { method: 'PATCH', headers, signal: AbortSignal.timeout(8000), body: JSON.stringify({ fields: {
        organizationId: { stringValue: input.organizationId }, conversationId: { stringValue: input.conversationId },
        recordJson: { stringValue: JSON.stringify(applied.state) }, expiresAt: { timestampValue: new Date(applied.expiresAt).toISOString() },
      } }) });
      if ([409, 412].includes(write.status)) continue;
      if (!write.ok) {
        const payload = await write.json().catch(() => null);
        if (['FAILED_PRECONDITION', 'ABORTED', 'ALREADY_EXISTS'].includes(payload?.error?.status)) continue;
        throw new Error('PRODUCT_ROUTING_STORAGE_UNAVAILABLE');
      }
      return applied.decision;
    }
    throw new Error('PRODUCT_ROUTING_CONCURRENT_UPDATE');
  }
}
