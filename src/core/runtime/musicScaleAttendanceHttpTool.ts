import type { CanonicalContextProvider } from './connectCore';
import type { AttendanceAction, AttendanceTarget } from './whatsappAttendance';

type AttendanceOutcome = 'missing' | 'multiple' | 'changed' | 'deadline' | 'denied' | 'unavailable' | 'uncertain';
type Preview = { kind: 'preview'; target: AttendanceTarget };
type Failure = { kind: 'error'; reason: AttendanceOutcome };
type Input = { action: AttendanceAction; authToken: string; actorUid: string; organizationId: string; confirmationId: string };

function failure(reason: AttendanceOutcome): Failure {
  return { kind: 'error', reason };
}
export class MusicScaleAttendanceHttpTool {
  private readonly origin: string;

  constructor(origin: string, private readonly context: CanonicalContextProvider, private readonly request = fetch) {
    const url = new URL(origin);
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('INVALID_MUSICSCALE_ATTENDANCE_ORIGIN');
    this.origin = url.origin;
  }

  async run(input: Input): Promise<Preview | Failure | { kind: 'saved' }> {
    const { action, authToken, actorUid, organizationId } = input;
    if (action.kind === 'attendance-save' &&
      (action.target.actorUid !== actorUid || action.target.organizationId !== organizationId)) return failure('denied');
    const current = await this.context.resolve({ authToken, requestedOrganizationId: organizationId });
    if (current.status !== 'resolved' || current.context.actorUid !== actorUid ||
      current.context.organizationId !== organizationId || !current.context.appAccess.musicscale) return failure('denied');
    const authorization = `Bearer ${authToken}`;
    const headers = { Authorization: authorization, 'X-Connect-User-Authorization': authorization,
      'X-Organization-Id': organizationId, Accept: 'application/json', 'Accept-Language': action.locale };

    const scope = action.kind === 'attendance-preview' ? action.scope : action.target.scope;
    const selection = await this.preview({ headers, actorUid, organizationId, scope });
    if (action.kind === 'attendance-preview' || selection.kind === 'error') return selection;
    const { id, date, time } = action.target;
    if (selection.target.id !== id || selection.target.date !== date || selection.target.time !== time) return failure('changed');
    try {
      const response = await this.request(new URL(`/api/v1/music-scales/${id}/my-response`, this.origin).href, {
        method: 'POST', headers: { ...headers, 'Content-Type': 'application/json', 'Idempotency-Key': `connect-wa-rsvp-${input.confirmationId}` },
        body: JSON.stringify({ status: action.status }), redirect: 'error', signal: AbortSignal.timeout(8000),
      });
      if (response.status === 401 || response.status === 403) return failure('denied');
      const body = await response.json();
      if (body?.errorCode === 'RESPONSE_DEADLINE_PASSED') return failure('deadline');
      if (['NOT_ASSIGNED', 'NOT_FOUND', 'NOT_PUBLISHED'].includes(body?.errorCode)) return failure('changed');
      if (response.ok && body?.success === true && body.musicScaleId === id && body.userId === actorUid
        && body.status === action.status && Number.isInteger(body.updatedResponseCount) && body.updatedResponseCount > 0) {
        return { kind: 'saved' };
      }
    } catch {
      // An interrupted response may follow a committed write.
    }
    return failure('uncertain');
  }

  private async preview(input: { headers: Record<string, string>; actorUid: string; organizationId: string; scope?: string }): Promise<Preview | Failure> {
    const { headers, organizationId, actorUid, scope } = input;
    try {
      const response = await this.request(new URL('/api/v1/connect/next-schedule/presence', this.origin).href, {
        headers: { ...headers, ...(scope ? { 'X-Connect-Schedule-Scope': scope } : {}) },
        redirect: 'error', signal: AbortSignal.timeout(8000),
      });
      if (response.status === 401 || response.status === 403) return failure('denied');
      const body = await response.json();
      if (response.status === 409 && body?.code === 'MULTIPLE_ASSIGNED_SCHEDULES') return failure('multiple');
      if (!response.ok || body?.success !== true || body.organizationId !== organizationId || body.scope !== scope) return failure('unavailable');
      if (body.schedule === null) return failure('missing');
      const { id, date, time, organizationId: targetOrg } = body.schedule ?? {};
      if (targetOrg !== organizationId || typeof id !== 'string' || !/^[\w-]{1,128}$/.test(id)
        || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)
        || !Number.isFinite(Date.parse(date + 'T00:00:00Z'))
        || new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) !== date
        || (time !== null && time !== '' && (typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)))) {
        return failure('unavailable');
      }
      return { kind: 'preview', target: { id, date, time: time ?? '', organizationId, actorUid, ...(scope ? { scope } : {}) } };
    } catch {
      return failure('unavailable');
    }
  }
}
