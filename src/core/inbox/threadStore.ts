import {
  ConnectThreadEvent,
  ConnectThreadProjection,
  projectConnectThread,
  sameConnectThreadEventIntent,
} from './threadDomain';
import {decodeInboxPageCursor} from './inboxThreadPagination';

export interface ConnectThreadScope {
  organizationId: string;
  conversationId: string;
}

export type ConnectThreadAppendResult = {
  kind: 'appended' | 'duplicate';
  projection: ConnectThreadProjection;
};

export type ConnectThreadPage = {
  threads: readonly ConnectThreadProjection[];
  nextCursor: string | null;
};

export type ConnectThreadPageQuery = {
  organizationId: string;
  limit?: number;
  cursor?: string;
};

export type ConnectDueThreadQuery = {organizationId:string;after:string;before:string;limit?:number;cursor?:string};

export interface ConnectThreadStore {
  listDueByOrganization?(input: ConnectDueThreadQuery): Promise<readonly ConnectThreadProjection[]>;
  load(scope: ConnectThreadScope): Promise<ConnectThreadProjection | null>;
  listByOrganization(input: {
    organizationId: string;
    limit?: number;
  }): Promise<readonly ConnectThreadProjection[]>;
  /** Optional adapter method; no breaking change to existing stores. */
  listPageByOrganization?(input: ConnectThreadPageQuery): Promise<ConnectThreadPage>;
  readEvents(scope: ConnectThreadScope): Promise<readonly ConnectThreadEvent[]>;
  append(
    event: ConnectThreadEvent,
    expectedVersion: number,
  ): Promise<ConnectThreadAppendResult>;
}

function assertScope(scope: ConnectThreadScope): void {
  for (const [name, value] of Object.entries(scope)) {
    const normalized = value.trim();
    if (
      !normalized ||
      normalized.length > 180 ||
      normalized.includes('/') ||
      normalized.includes('\\')
    ) {
      throw new Error(`INVALID_${name.toUpperCase()}`);
    }
  }
}

function keyOf(scope: ConnectThreadScope): string {
  assertScope(scope);
  return `${scope.organizationId}\u001f${scope.conversationId}`;
}

/**
 * Reference implementation for the Connect-owned Inbox event-store contract.
 *
 * This class is intentionally process-memory only. It exists to freeze
 * idempotency, optimistic-concurrency and tenant/thread isolation semantics
 * before a durable Firestore adapter is enabled in the production runtime.
 */
export class InMemoryConnectThreadStore implements ConnectThreadStore {
  private readonly streams = new Map<string, ConnectThreadEvent[]>();

  async load(scope: ConnectThreadScope): Promise<ConnectThreadProjection | null> {
    const events = this.streams.get(keyOf(scope)) ?? [];
    return projectConnectThread(events);
  }

  async listByOrganization(input: {
    organizationId: string;
    limit?: number;
  }): Promise<readonly ConnectThreadProjection[]> {
    const organizationId = input.organizationId.trim();
    assertScope({ organizationId, conversationId: 'list-scope' });
    const limit = Math.max(1, Math.min(input.limit ?? 50, 100));
    const projections: ConnectThreadProjection[] = [];

    for (const events of this.streams.values()) {
      const projection = projectConnectThread(events);
      if (projection?.organizationId === organizationId) projections.push(projection);
    }

    return projections
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.conversationId.localeCompare(b.conversationId))
      .slice(0, limit);
  }

  async listDueByOrganization(input:ConnectDueThreadQuery):Promise<readonly ConnectThreadProjection[]> {
    assertScope({organizationId:input.organizationId,conversationId:'due-scope'});
    const limit=Math.max(1,Math.min(input.limit??100,100));
    if(!Number.isFinite(Date.parse(input.after))||!Number.isFinite(Date.parse(input.before))||input.after>=input.before)throw new Error('INBOX_DUE_RANGE_INVALID');
    const cursor=input.cursor?decodeInboxPageCursor(input.cursor,input.organizationId):null;
    return [...this.streams.values()].map(projectConnectThread).filter((p):p is ConnectThreadProjection=>!!p&&p.organizationId===input.organizationId&&p.updatedAt>input.after&&p.updatedAt<=input.before&&(!cursor||p.updatedAt>cursor.updatedAt||p.updatedAt===cursor.updatedAt&&p.conversationId>cursor.conversationId)).sort((a,b)=>a.updatedAt.localeCompare(b.updatedAt)||a.conversationId.localeCompare(b.conversationId)).slice(0,limit);
  }

  async readEvents(scope: ConnectThreadScope): Promise<readonly ConnectThreadEvent[]> {
    const events = this.streams.get(keyOf(scope)) ?? [];
    return events.map((event) => ({
      ...event,
      payload: { ...event.payload },
    }));
  }

  async append(
    event: ConnectThreadEvent,
    expectedVersion: number,
  ): Promise<ConnectThreadAppendResult> {
    if (!Number.isInteger(expectedVersion) || expectedVersion < 0) {
      throw new Error('INVALID_EXPECTED_VERSION');
    }

    const scope = {
      organizationId: event.organizationId,
      conversationId: event.conversationId,
    };
    const key = keyOf(scope);
    const current = this.streams.get(key) ?? [];
    const duplicate = current.find((candidate) => candidate.eventId === event.eventId);

    if (duplicate) {
      if (!sameConnectThreadEventIntent(duplicate, event)) {
        throw new Error('EVENT_ID_COLLISION');
      }
      const projection = projectConnectThread(current);
      if (!projection) throw new Error('THREAD_PROJECTION_MISSING');
      return { kind: 'duplicate', projection };
    }

    const currentProjection = projectConnectThread(current);
    const currentVersion = currentProjection?.sourceEventCount ?? 0;
    if (currentVersion !== expectedVersion) {
      throw new Error('THREAD_VERSION_CONFLICT');
    }

    const next = [...current, event];
    const projection = projectConnectThread(next);
    if (!projection) throw new Error('THREAD_PROJECTION_MISSING');

    this.streams.set(key, next);
    return { kind: 'appended', projection };
  }

  reset(): void {
    this.streams.clear();
  }
}
