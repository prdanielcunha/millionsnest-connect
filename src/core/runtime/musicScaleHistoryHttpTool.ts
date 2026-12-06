import type { CanonicalContextProvider } from './connectCore';
import type { ScaleChoice, ScaleHistoryAction } from './whatsappScaleHistory';

type Result =
  | { kind: 'history'; choices: ScaleChoice[]; more: boolean }
  | { kind: 'saved'; url: string }
  | { kind: 'error'; code: string };

function isScaleChoice(value: unknown): value is ScaleChoice {
  if (!value || typeof value !== 'object') return false;
  const row = value as ScaleChoice;
  return typeof row.id === 'string' && /^[\w-]{1,128}$/.test(row.id)
    && typeof row.revision === 'string' && row.revision.length <= 50
    && typeof row.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.date)
    && typeof row.time === 'string' && (row.time === '' || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(row.time))
    && typeof row.event === 'string' && row.event.length <= 100
    && typeof row.location === 'string' && row.location.length <= 100
    && Number.isSafeInteger(row.songCount) && row.songCount >= 0 && typeof row.hasBand === 'boolean';
}

/** Only called from verified WhatsApp Assist. The MusicScale endpoint independently checks role and tenant. */
export class MusicScaleHistoryHttpTool {
  private readonly origin: string;

  constructor(origin: string, private readonly context: CanonicalContextProvider, private readonly request = fetch) {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) throw new Error('INVALID_MUSICSCALE_HISTORY_ORIGIN');
    this.origin = parsed.origin;
  }

  async run(input: {
    action: ScaleHistoryAction; authToken: string; actorUid: string; organizationId: string; confirmationId: string;
  }): Promise<Result> {
    const { action, authToken, actorUid, organizationId, confirmationId } = input;
    if (action.kind === 'clone' && (action.actorUid !== actorUid || action.targetOrganizationId !== organizationId || !/^[a-f0-9]{64}$/.test(confirmationId))) {
      return { kind: 'error', code: 'ACCESS_DENIED' };
    }
    const context = await this.context.resolve({ authToken, requestedOrganizationId: organizationId });
    if (context.status !== 'resolved' || context.context.actorUid !== actorUid
      || context.context.organizationId !== organizationId || !context.context.appAccess.musicscale) {
      return { kind: 'error', code: 'ACCESS_DENIED' };
    }
    const base = '/api/v1/connect/next-schedule/';
    const url = new URL(base + (action.kind === 'history' ? 'history' : 'clone-draft'), this.origin);
    if (action.kind === 'history' && action.date) url.searchParams.set('date', action.date);
    const body = action.kind === 'clone' ? JSON.stringify({
      id: action.source.id, revision: action.source.revision, date: action.date, time: action.time,
      copyBand: action.copyBand, confirmationId,
    }) : undefined;
    const authorization = `Bearer ${authToken}`;
    try {
      const result = await this.request(url.toString(), {
        method: body ? 'POST' : 'GET', body, redirect: 'error', signal: AbortSignal.timeout(8000),
        headers: { Authorization: authorization, 'X-Connect-User-Authorization': authorization,
          'X-Organization-Id': organizationId, Accept: 'application/json', 'Content-Type': 'application/json' },
      });
      const payload = await result.json();
      if (result.status === 401 || result.status === 403) return { kind: 'error', code: 'ACCESS_DENIED' };
      if (result.status === 409 && typeof payload?.code === 'string') return { kind: 'error', code: payload.code };
      if (!result.ok || payload?.organizationId !== organizationId) throw new Error('MUSICSCALE_HISTORY_RESPONSE_UNAVAILABLE');
      if (action.kind === 'history' && Array.isArray(payload.choices) && payload.choices.length <= 6
        && payload.choices.every(isScaleChoice) && typeof payload.more === 'boolean') {
        return { kind: 'history', choices: payload.choices, more: payload.more };
      }
      if (action.kind === 'clone' && payload.status === 'draft' && typeof payload.id === 'string' && /^[\w-]{1,128}$/.test(payload.id)) {
        return { kind: 'saved', url: `https://musicscale.millionsnest.com/scales/${payload.id}` };
      }
    } catch {
      // A lost response can follow a successful transaction.
    }
    return { kind: 'error', code: action.kind === 'clone' ? 'UNKNOWN_WRITE' : 'UNAVAILABLE' };
  }
}
