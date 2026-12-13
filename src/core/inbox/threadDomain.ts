import {validInboxSalesStage,type InboxSalesStage} from './inboxSalesStage';
import { validSupportContext, type SupportContext } from '../routing/supportIntake';
export type ConnectThreadStatus =
  | 'new'
  | 'in_progress'
  | 'waiting_person'
  | 'waiting_team'
  | 'resolved'
  | 'archived';

export type ConnectThreadMode = 'automatic' | 'approval' | 'human';

export type ConnectThreadEventType =
  | 'SUPPORT_CONTEXT_RECORDED'
  | 'CONVERSATION_OPENED'
  | 'MESSAGE_REPLIED'
  | 'HUMAN_REPLY_SENT'
  | 'THREAD_ASSIGNED'
  | 'HANDOFF_CREATED'
  | 'HUMAN_REVIEW_REQUESTED'
  | 'THREAD_PRODUCT_NAVIGATION_RESTARTED'
  | 'THREAD_WAITING_PERSON'
  | 'THREAD_RESOLVED'
  | 'THREAD_REOPENED'
  | 'THREAD_ARCHIVED'
  | 'THREAD_FOLLOWUP_SET'
  | 'THREAD_FOLLOWUP_CLEARED'
  | 'THREAD_SALES_STAGE_SET'
  | 'THREAD_SALES_STAGE_CLEARED';

export interface ConnectThreadEvent {
  eventId: string;
  eventType: ConnectThreadEventType;
  occurredAt: string;
  recordedAt: string;
  organizationId: string;
  conversationId: string;
  sourceApp: 'connect';
  evidenceRef: string;
  sensitivity: 'internal';
  version: 1;
  payload: {
    supportContext?: SupportContext;
    channel?: string;
    assigneeType?: 'user' | 'team';
    assigneeRef?: string;
    reasonCode?: string;
    resultingStatus?: ConnectThreadStatus;
    followUpAt?:string;
    salesStage?:InboxSalesStage;
    salesProduct?:SupportContext['product'];
  };
}

export interface ConnectThreadProjection {
  supportContext?: SupportContext;
  supportProductManuallySelected?: boolean;
  salesStage?:InboxSalesStage;
  salesStageUpdatedAt?:string;
  followUpAt?:string;
  detectedSupportContext?: SupportContext;
  automatedSessionClosedAt?: string;
  humanIdleClosedAt?: string;
  automatedSessionReopenedEvidenceRef?: string;
  schemaVersion: 1;
  organizationId: string;
  conversationId: string;
  status: ConnectThreadStatus;
  mode: ConnectThreadMode;
  automationPaused: boolean;
  assignedTo?: {
    type: 'user' | 'team';
    ref: string;
  };
  openedAt: string;
  updatedAt: string;
  lastEventId: string;
  sourceEventCount: number;
  lastEvidenceRef: string;
}

export interface CreateConnectThreadEventInput {
  supportContext?: SupportContext;
  eventType: ConnectThreadEventType;
  followUpAt?:string;
  preservedStatus?:ConnectThreadStatus;
  salesStage?:InboxSalesStage;
  salesProduct?:SupportContext['product'];
  requestId: string;
  organizationId: string;
  conversationId: string;
  evidenceRef: string;
  channel?: string;
  assigneeType?: 'user' | 'team';
  assigneeRef?: string;
  reasonCode?: string;
  occurredAt?: Date;
}

function safeSegment(value: string, fallback: string): string {
  const normalized = value
    .trim()
    .replace(/[^a-zA-Z0-9._:-]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 180);
  return normalized || fallback;
}

function safeEvidenceRef(value: string): string {
  return safeSegment(value, 'connect-evidence:unknown');
}

function resultingStatus(eventType: ConnectThreadEventType): ConnectThreadStatus {
  switch (eventType) {
    case 'THREAD_SALES_STAGE_SET':
    case 'THREAD_SALES_STAGE_CLEARED':
    case 'THREAD_FOLLOWUP_SET':
    case 'THREAD_FOLLOWUP_CLEARED':
    case 'SUPPORT_CONTEXT_RECORDED':
    case 'CONVERSATION_OPENED':
      return 'new';
    case 'MESSAGE_REPLIED':
    case 'THREAD_ASSIGNED':
    case 'THREAD_REOPENED':
    case 'THREAD_PRODUCT_NAVIGATION_RESTARTED':
      return 'in_progress';
    case 'HANDOFF_CREATED':
    case 'HUMAN_REVIEW_REQUESTED':
      return 'waiting_team';
    case 'HUMAN_REPLY_SENT':
    case 'THREAD_WAITING_PERSON':
      return 'waiting_person';
    case 'THREAD_RESOLVED':
      return 'resolved';
    case 'THREAD_ARCHIVED':
      return 'archived';
  }
}

/**
 * Canonical, PII-minimal Inbox event.
 *
 * Message bodies, phone numbers, contact names and free-form pastoral notes are
 * intentionally excluded. Domain apps/providers may keep their own evidence;
 * Connect only keeps stable references required for audit and projection.
 */
export function createConnectThreadEvent(
  input: CreateConnectThreadEventInput,
): ConnectThreadEvent {
  if (input.eventType === 'SUPPORT_CONTEXT_RECORDED' && !validSupportContext(input.supportContext)) throw new Error('INVALID_SUPPORT_CONTEXT');
  const occurredAt = (input.occurredAt ?? new Date()).toISOString();
  const metadataEvent=input.eventType==='THREAD_FOLLOWUP_SET'||input.eventType==='THREAD_FOLLOWUP_CLEARED'||input.eventType==='THREAD_SALES_STAGE_SET'||input.eventType==='THREAD_SALES_STAGE_CLEARED';
  if(input.eventType==='THREAD_FOLLOWUP_SET'&&(!input.followUpAt||!Number.isFinite(Date.parse(input.followUpAt))))throw Error('INVALID_FOLLOWUP_DATE');
  if(metadataEvent&&!input.preservedStatus)throw Error('INVALID_METADATA_STATUS');
  if(input.eventType==='THREAD_SALES_STAGE_SET'&&(!validInboxSalesStage(input.salesStage)||!input.salesProduct))throw Error('INVALID_SALES_STAGE');
  if(input.eventType==='THREAD_SALES_STAGE_CLEARED'&&!input.salesProduct)throw Error('INVALID_SALES_STAGE');
  const requestId = safeSegment(input.requestId, 'unknown-request');
  const organizationId = safeSegment(input.organizationId, 'unknown-organization');
  const conversationId = safeSegment(input.conversationId, 'unknown-conversation');
  const assigneeRef = input.assigneeRef
    ? safeSegment(input.assigneeRef, 'unknown-assignee')
    : undefined;
  const reasonCode = input.reasonCode
    ? safeSegment(input.reasonCode, 'unspecified')
    : undefined;

  if (
    (input.eventType === 'THREAD_ASSIGNED' || input.eventType === 'HANDOFF_CREATED') &&
    (!input.assigneeType || !assigneeRef)
  ) {
    throw new Error('ASSIGNEE_REQUIRED');
  }

  return {
    eventId: `connect:${requestId}:thread:${conversationId}:${input.eventType.toLowerCase()}`,
    eventType: input.eventType,
    occurredAt,
    recordedAt: occurredAt,
    organizationId,
    conversationId,
    sourceApp: 'connect',
    evidenceRef: safeEvidenceRef(input.evidenceRef),
    sensitivity: 'internal',
    version: 1,
    payload: {
      ...((input.eventType === 'SUPPORT_CONTEXT_RECORDED' || input.eventType==='THREAD_ASSIGNED'&&input.reasonCode==='operator_claim'||input.eventType==='HANDOFF_CREATED'&&input.reasonCode==='operator_queue_transfer') && input.supportContext ? { supportContext: input.supportContext } : {}),
      channel: input.channel ? safeSegment(input.channel, 'unknown') : undefined,
      assigneeType: input.assigneeType,
      assigneeRef,
      reasonCode,
      resultingStatus: metadataEvent?input.preservedStatus:resultingStatus(input.eventType),
      ...(input.eventType==='THREAD_FOLLOWUP_SET'?{followUpAt:input.followUpAt}:{}),
      ...(input.eventType==='THREAD_SALES_STAGE_SET'||input.eventType==='THREAD_SALES_STAGE_CLEARED'?{salesProduct:input.salesProduct,...(input.salesStage?{salesStage:input.salesStage}:{})}:{}),
    },
  };
}

function compareEventOrder(a: ConnectThreadEvent, b: ConnectThreadEvent): number {
  if (a.occurredAt !== b.occurredAt) return a.occurredAt.localeCompare(b.occurredAt);
  // Several authenticated actions can share one clock millisecond. An
  // already-persisted thread opener must be projected before any subsequent
  // event at that instant; lexical request IDs do not encode causality.
  // Only this necessary opener invariant is prioritized. All other ties keep
  // their established deterministic order and transition checks.
  if (a.eventType === 'CONVERSATION_OPENED' && b.eventType !== 'CONVERSATION_OPENED') return -1;
  if (b.eventType === 'CONVERSATION_OPENED' && a.eventType !== 'CONVERSATION_OPENED') return 1;
  return a.eventId.localeCompare(b.eventId);
}

function assertTransition(
  previous: ConnectThreadProjection | null,
  event: ConnectThreadEvent,
): void {
  if (!previous && event.eventType !== 'CONVERSATION_OPENED') {
    throw new Error('CONVERSATION_OPEN_REQUIRED');
  }
  if (!previous) return;

  if (previous.status === 'archived') {
    throw new Error('ARCHIVED_THREAD_IMMUTABLE');
  }
  if (event.eventType === 'CONVERSATION_OPENED') {
    throw new Error('CONVERSATION_ALREADY_OPEN');
  }
  if (previous.status === 'resolved') {
    if (event.eventType === 'THREAD_REOPENED' || event.eventType === 'THREAD_ARCHIVED') {
      return;
    }
    throw new Error('THREAD_MUST_REOPEN');
  }
  if(event.eventType==='THREAD_ASSIGNED'&&event.payload.reasonCode==='operator_claim'&&previous.assignedTo?.type==='user'&&previous.assignedTo.ref!==event.payload.assigneeRef)throw new Error('THREAD_ALREADY_ASSIGNED');
  if (event.eventType === 'THREAD_PRODUCT_NAVIGATION_RESTARTED' && previous.assignedTo) throw new Error('PRODUCT_NAVIGATION_HUMAN_OWNER');
  if (event.eventType === 'THREAD_ARCHIVED') {
    throw new Error('THREAD_MUST_BE_RESOLVED_BEFORE_ARCHIVE');
  }
  if (event.eventType === 'THREAD_REOPENED') {
    throw new Error('ONLY_RESOLVED_THREAD_CAN_REOPEN');
  }
}

/**
 * Deterministic thread projection used as the canonical Inbox state machine.
 *
 * The projection is rebuildable, event-id idempotent and tenant/thread pinned.
 * This file deliberately does not claim durable storage; a future Connect-owned
 * event sink can persist these same events without changing the state model.
 */
export function projectConnectThread(
  events: Iterable<ConnectThreadEvent>,
): ConnectThreadProjection | null {
  const unique = new Map<string, ConnectThreadEvent>();
  for (const event of events) {
    if (!unique.has(event.eventId)) unique.set(event.eventId, event);
  }
  const ordered = [...unique.values()].sort(compareEventOrder);
  if (ordered.length === 0) return null;

  const organizationId = ordered[0].organizationId;
  const conversationId = ordered[0].conversationId;
  let state: ConnectThreadProjection | null = null;

  for (const event of ordered) {
    if (
      event.organizationId !== organizationId ||
      event.conversationId !== conversationId
    ) {
      throw new Error('THREAD_SCOPE_MISMATCH');
    }

    assertTransition(state, event);
    const metadataEvent=event.eventType==='THREAD_FOLLOWUP_SET'||event.eventType==='THREAD_FOLLOWUP_CLEARED'||event.eventType==='THREAD_SALES_STAGE_SET'||event.eventType==='THREAD_SALES_STAGE_CLEARED';
    const status = (event.eventType === 'SUPPORT_CONTEXT_RECORDED'||metadataEvent) && state ? state.status : event.payload.resultingStatus ?? resultingStatus(event.eventType);

    if (!state) {
      state = {
        schemaVersion: 1,
        organizationId,
        conversationId,
        status,
        mode: 'automatic',
        automationPaused: false,
        openedAt: event.occurredAt,
        updatedAt: event.recordedAt,
        lastEventId: event.eventId,
        sourceEventCount: 1,
        lastEvidenceRef: event.evidenceRef,
      };
      continue;
    }

    const next: ConnectThreadProjection = {
      ...state,
      status,
      updatedAt: event.recordedAt > state.updatedAt ? event.recordedAt : state.updatedAt,
      lastEventId: event.eventId,
      sourceEventCount: state.sourceEventCount + 1,
      lastEvidenceRef: metadataEvent?state.lastEvidenceRef:event.evidenceRef,
    };

    switch (event.eventType) {
      case 'THREAD_SALES_STAGE_SET':
        if(!state.supportContext||event.payload.salesProduct!==state.supportContext.product||!validInboxSalesStage(event.payload.salesStage))throw Error('INVALID_SALES_STAGE');
        next.salesStage=event.payload.salesStage;next.salesStageUpdatedAt=event.occurredAt;break;
      case 'THREAD_SALES_STAGE_CLEARED':
        if(!state.supportContext||event.payload.salesProduct!==state.supportContext.product)throw Error('INVALID_SALES_STAGE');
        delete next.salesStage;delete next.salesStageUpdatedAt;break;
      case 'THREAD_FOLLOWUP_SET':
        if(!event.payload.followUpAt||!Number.isFinite(Date.parse(event.payload.followUpAt)))throw Error('INVALID_FOLLOWUP_DATE');
        next.followUpAt=event.payload.followUpAt;
        break;
      case 'THREAD_FOLLOWUP_CLEARED':
        delete next.followUpAt;break;
      case 'SUPPORT_CONTEXT_RECORDED':
        if (!validSupportContext(event.payload.supportContext)) throw new Error('INVALID_SUPPORT_CONTEXT');
        if(event.payload.reasonCode==='operator_product_selected'){
          if(!next.detectedSupportContext&&state.supportContext&&!state.supportProductManuallySelected)next.detectedSupportContext={...state.supportContext};
          next.supportProductManuallySelected=true;next.supportContext={...event.payload.supportContext};
        }else if(!state.supportProductManuallySelected){next.supportContext={...event.payload.supportContext};}
        break;
      case 'THREAD_PRODUCT_NAVIGATION_RESTARTED':
        delete next.supportContext;delete next.supportProductManuallySelected;delete next.detectedSupportContext;
        next.mode = 'approval';
        next.automationPaused = true;
        break;
      case 'THREAD_ASSIGNED':
        if(event.payload.reasonCode==='operator_claim'&&validSupportContext(event.payload.supportContext)){
          if(!next.detectedSupportContext&&state.supportContext&&!state.supportProductManuallySelected)next.detectedSupportContext={...state.supportContext};
          next.supportProductManuallySelected=true;next.supportContext={...event.payload.supportContext};
        }
        next.assignedTo = {
          type: event.payload.assigneeType!,
          ref: event.payload.assigneeRef!,
        };
        next.mode = 'human';
        next.automationPaused = true;
        break;
      case 'HANDOFF_CREATED':
        if(event.payload.reasonCode==='operator_queue_transfer'){
          if(!next.detectedSupportContext&&state.supportContext&&!state.supportProductManuallySelected)next.detectedSupportContext={...state.supportContext};
          next.supportProductManuallySelected=true;
          if(validSupportContext(event.payload.supportContext))next.supportContext={...event.payload.supportContext};else delete next.supportContext;
          delete next.assignedTo;
          next.mode='human';next.automationPaused=true;break;
        }
        next.assignedTo = {
          type: event.payload.assigneeType!,
          ref: event.payload.assigneeRef!,
        };
        next.mode = 'human';
        next.automationPaused = true;
        break;
      case 'MESSAGE_REPLIED':
        // An inbound person reply must never silently continue automation.
        next.automationPaused = true;
        next.mode = state.mode === 'automatic' ? 'approval' : state.mode;
        if (state.status === 'waiting_team' && state.mode === 'human' && !state.assignedTo) next.status = 'waiting_team';
        break;
      case 'HUMAN_REPLY_SENT':
      case 'HUMAN_REVIEW_REQUESTED':
        next.automationPaused = true;
        next.mode = 'human';
        break;
      case 'THREAD_REOPENED':
        delete next.humanIdleClosedAt;
        next.automationPaused = true;
        if(state.automatedSessionClosedAt && event.payload.reasonCode==='automated_session_reopened') {
          next.mode='approval'; delete next.supportContext; delete next.supportProductManuallySelected;delete next.detectedSupportContext; delete next.automatedSessionClosedAt;
          next.automatedSessionReopenedEvidenceRef=event.evidenceRef;
        } else { next.mode = 'human'; delete next.automatedSessionClosedAt; delete next.automatedSessionReopenedEvidenceRef; }
        break;
      case 'THREAD_RESOLVED':
        delete next.followUpAt;
        if(['automated_session_idle','automated_session_manual'].includes(event.payload.reasonCode??'')) {
          next.automatedSessionClosedAt=event.occurredAt; delete next.supportContext; delete next.supportProductManuallySelected;delete next.detectedSupportContext; delete next.automatedSessionReopenedEvidenceRef;
          if(event.payload.reasonCode==='automated_session_manual') delete next.assignedTo;
        }
        if(event.payload.reasonCode==='human_session_idle')next.automatedSessionClosedAt=event.occurredAt;
        if(event.payload.reasonCode==='human_session_idle_v2')next.humanIdleClosedAt=event.occurredAt;
        next.automationPaused=true;
        break;
      case 'THREAD_ARCHIVED':
        delete next.followUpAt;
        next.automationPaused = true;
        break;
      default:
        break;
    }

    // A stage belongs only to the product for which it was explicitly recorded.
    if(state.supportContext?.product!==next.supportContext?.product){delete next.salesStage;delete next.salesStageUpdatedAt;}
    state = next;
  }

  return state;
}

/**
 * A retry may arrive after an uncertain network response with the same
 * requestId, but a later wall-clock time. Compare the immutable operation
 * and its scope, not the timestamps assigned by the accepting server.
 * A different target/reason/evidence with the same eventId still collides.
 */
export function sameConnectThreadEventIntent(a: ConnectThreadEvent, b: ConnectThreadEvent): boolean {
  return a.eventId === b.eventId
    && a.eventType === b.eventType
    && a.organizationId === b.organizationId
    && a.conversationId === b.conversationId
    && a.sourceApp === b.sourceApp
    && a.evidenceRef === b.evidenceRef
    && a.sensitivity === b.sensitivity
    && a.version === b.version
    && a.payload.supportContext?.product === b.payload.supportContext?.product
    && a.payload.supportContext?.source === b.payload.supportContext?.source
    && a.payload.supportContext?.topic === b.payload.supportContext?.topic
    && a.payload.channel === b.payload.channel
    && a.payload.assigneeType === b.payload.assigneeType
    && a.payload.assigneeRef === b.payload.assigneeRef
    && a.payload.reasonCode === b.payload.reasonCode
    && a.payload.resultingStatus === b.payload.resultingStatus;
}

export function canCloseAutomatedSession(thread:ConnectThreadProjection,events:readonly ConnectThreadEvent[]){
  if(thread.assignedTo||['resolved','archived'].includes(thread.status)||events.length!==thread.sourceEventCount)return false;
  // Never turn a real ticket or commercial quote into an inactivity closure.
  if(thread.supportContext?.source==='website'||thread.supportContext?.topic==='sales')return false;
  const lastBoundary=events.filter(e=>e.eventType==='THREAD_REOPENED'&&e.payload.reasonCode==='automated_session_reopened').map(e=>e.occurredAt).sort().at(-1)??'';
  const human=events.filter(e=>e.occurredAt>=lastBoundary&&['THREAD_ASSIGNED','HANDOFF_CREATED','HUMAN_REPLY_SENT','HUMAN_REVIEW_REQUESTED','THREAD_REOPENED'].includes(e.eventType));
  if(human.some(e=>!(e.eventType==='THREAD_REOPENED'&&e.payload.reasonCode==='automated_session_reopened')&&
    !(e.eventType==='HUMAN_REVIEW_REQUESTED'&&e.payload.reasonCode==='support_lumevia_help'&&thread.supportContext?.product==='lumevia')))return false;
  return thread.mode!=='human'&&thread.status!=='waiting_team'||thread.supportContext?.product==='lumevia'&&human.some(e=>e.payload.reasonCode==='support_lumevia_help');
}

