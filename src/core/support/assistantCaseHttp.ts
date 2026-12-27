import type express from 'express';
import { verifyAutomationSignature } from '../automations/eventJobs';
import { createConnectThreadEvent } from '../inbox/threadDomain';
import type { ConnectThreadStore } from '../inbox/threadStore';
import type { InboxInternalNoteStore } from '../inbox/inboxInternalNoteStore';

/**
 * Caso de suporte direto do assistente MusicScale (serviço-a-serviço).
 *
 * Default OFF: o handler só é composto com CONNECT_SUPPORT_CASES_ENABLED=true
 * e segredo próprio >= 32 (distinto dos demais), ver createConnectServer.
 * HMAC no mesmo padrão das automações, fonte 'musicscale-assistant'.
 * O resumo mascarado vai SOMENTE para a nota interna do operador; os eventos
 * da thread continuam PII-minimal. Nenhuma mensagem WhatsApp é enviada aqui.
 */
export const ASSISTANT_CASE_SOURCE = 'musicscale-assistant';

export type AssistantCasePayload = {
  schemaVersion: 1;
  sourceApp: 'musicscale';
  channel: 'musicscale_assistant';
  caseId: string;
  organizationId: string;
  evidenceRef: string;
  actorUid?: string;
  locale: 'pt-BR' | 'en-US' | 'es-ES';
  route: string;
  selectedProblem: string;
  diagnosisCode: string;
  attempted: string[];
  summaryMasked: string;
  occurredAt: string;
};

const PAYLOAD_KEYS = [
  'schemaVersion', 'sourceApp', 'channel', 'caseId', 'organizationId',
  'evidenceRef', 'actorUid', 'locale', 'route', 'selectedProblem',
  'diagnosisCode', 'attempted', 'summaryMasked', 'occurredAt',
];

function safeId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 180
    && value.trim() === value && !/[\\/\u0000-\u001f]/.test(value);
}

function shortText(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length <= max && !/\u0000/.test(value);
}

export function validateAssistantCasePayload(raw: unknown, now: number): AssistantCasePayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('INVALID_CASE');
  const p = raw as Record<string, unknown>;
  if (Object.keys(p).some((k) => !PAYLOAD_KEYS.includes(k))) throw new Error('INVALID_CASE');
  if (p.schemaVersion !== 1 || p.sourceApp !== 'musicscale'
    || p.channel !== 'musicscale_assistant'
    || !safeId(p.organizationId)
    || typeof p.caseId !== 'string' || !/^[a-f0-9]{64}$/.test(p.caseId)
    || !safeId(p.evidenceRef)
    || (p.actorUid !== undefined && !safeId(p.actorUid))
    || !['pt-BR', 'en-US', 'es-ES'].includes(p.locale as string)
    || !shortText(p.route, 120)
    || !shortText(p.selectedProblem, 60) || p.selectedProblem.length === 0
    || !shortText(p.diagnosisCode, 80) || p.diagnosisCode.length === 0
    || !Array.isArray(p.attempted) || p.attempted.length > 10
    || p.attempted.some((a) => !shortText(a, 120))
    || !shortText(p.summaryMasked, 2000)) {
    throw new Error('INVALID_CASE');
  }
  const t = typeof p.occurredAt === 'string' ? Date.parse(p.occurredAt) : NaN;
  if (!Number.isFinite(t) || t > now + 30000 || t < now - 7 * 86400000) {
    throw new Error('INVALID_CASE');
  }
  return {
    schemaVersion: 1,
    sourceApp: 'musicscale',
    channel: 'musicscale_assistant',
    caseId: p.caseId,
    organizationId: p.organizationId,
    evidenceRef: p.evidenceRef,
    ...(p.actorUid !== undefined ? { actorUid: p.actorUid as string } : {}),
    locale: p.locale as AssistantCasePayload['locale'],
    route: p.route as string,
    selectedProblem: p.selectedProblem as string,
    diagnosisCode: p.diagnosisCode as string,
    attempted: [...(p.attempted as string[])],
    summaryMasked: p.summaryMasked as string,
    occurredAt: new Date(t).toISOString(),
  };
}

export function assistantCaseConversationId(caseId: string): string {
  return `assistant:${caseId}`;
}

function noteBody(payload: AssistantCasePayload): string {
  const lines = [
    `Caso do assistente MusicScale (${payload.locale})`,
    `Problema: ${payload.selectedProblem} · Diagnóstico: ${payload.diagnosisCode}`,
    payload.route ? `Tela: ${payload.route}` : '',
    payload.attempted.length ? `Já tentou: ${payload.attempted.join('; ')}` : '',
    payload.actorUid ? `actorUid: ${payload.actorUid}` : '',
    `Referência: ${payload.evidenceRef}`,
    '',
    payload.summaryMasked || '(sem resumo)',
  ].filter((line, index, all) => line !== '' || all[index - 1] !== '');
  return lines.join('\n').slice(0, 2000);
}

export interface AssistantCaseHandlerDeps {
  threadStore: ConnectThreadStore;
  noteStore: InboxInternalNoteStore;
  secret: string;
  now?: () => Date;
}

/**
 * Idempotente por caseId determinístico: conversationId e requestIds derivam
 * dele, então reenvio não duplica thread nem nota (duplicate:true).
 * Ordem: CONVERSATION_OPENED -> SUPPORT_CONTEXT_RECORDED -> HANDOFF_CREATED
 * (waiting_team/human/automationPaused) -> nota interna com o resumo.
 * Se a nota falhar depois da thread, responde 503; o reenvio do mesmo caso
 * completa a nota sem duplicar eventos.
 */
export function createAssistantCaseHandler(deps: AssistantCaseHandlerDeps) {
  const now = deps.now ?? (() => new Date());
  return async (req: express.Request, res: express.Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const raw = req.body;
    if (!Buffer.isBuffer(raw)
      || !verifyAutomationSignature(raw, ASSISTANT_CASE_SOURCE,
        req.headers['x-connect-timestamp'], req.headers['x-connect-signature'],
        deps.secret, +now())) {
      res.status(401).json({ code: 'INVALID_CASE_SIGNATURE' });
      return;
    }
    let payload: AssistantCasePayload;
    try {
      payload = validateAssistantCasePayload(JSON.parse(raw.toString('utf8')), +now());
    } catch {
      res.status(400).json({ code: 'INVALID_CASE' });
      return;
    }
    const conversationId = assistantCaseConversationId(payload.caseId);
    const scope = { organizationId: payload.organizationId, conversationId };
    const requestId = `assistant-case:${payload.caseId}`;
    const occurredAt = new Date(payload.occurredAt);
    try {
      const existing = await deps.threadStore.load(scope);
      let duplicate = Boolean(existing);
      if (!existing) {
        const events = [
          createConnectThreadEvent({
            eventType: 'CONVERSATION_OPENED', requestId,
            organizationId: payload.organizationId, conversationId,
            evidenceRef: payload.evidenceRef, channel: payload.channel, occurredAt,
          }),
          createConnectThreadEvent({
            eventType: 'SUPPORT_CONTEXT_RECORDED', requestId,
            organizationId: payload.organizationId, conversationId,
            evidenceRef: payload.evidenceRef, channel: payload.channel, occurredAt,
            supportContext: { product: 'musicscale', source: 'app', topic: 'help' },
          }),
          createConnectThreadEvent({
            eventType: 'HANDOFF_CREATED', requestId,
            organizationId: payload.organizationId, conversationId,
            evidenceRef: payload.evidenceRef, channel: payload.channel, occurredAt,
            assigneeType: 'team', assigneeRef: 'musicscale-support',
            reasonCode: 'assistant_handoff',
          }),
        ];
        let version = 0;
        for (const event of events) {
          const result = await deps.threadStore.append(event, version);
          version = result.projection.sourceEventCount;
          if (result.kind === 'duplicate') duplicate = true;
        }
      }
      const note = await deps.noteStore.add({
        organizationId: payload.organizationId,
        conversationId,
        actorUid: 'musicscale-assistant',
        requestId,
        body: noteBody(payload),
      });
      if (note.kind === 'duplicate' && existing) duplicate = true;
      res.status(202).json({ accepted: true, duplicate });
    } catch {
      res.status(503).json({ code: 'SUPPORT_CASE_NOT_ACCEPTED' });
    }
  };
}
