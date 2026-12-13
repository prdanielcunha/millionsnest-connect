import type { SupportContext } from '../routing/supportIntake';
import {humanIdleWeekdayCutoff} from './humanIdleWeekdayPolicy';
import {
  ConnectThreadEventType,
  ConnectThreadProjection,
  CreateConnectThreadEventInput,
  createConnectThreadEvent,
  canCloseAutomatedSession,
} from './threadDomain';
import {
  ConnectThreadAppendResult,
  ConnectThreadScope,
  ConnectThreadStore,
} from './threadStore';

export interface ConnectThreadCommandBase {
  requestId: string;
  organizationId: string;
  conversationId: string;
  evidenceRef: string;
  occurredAt?: Date;
  /** Optional exact version from an authorized operator snapshot. */
  expectedVersion?:number;
}

export interface OpenConnectThreadCommand extends ConnectThreadCommandBase {
  channel: string;
}

export interface AssignConnectThreadCommand extends ConnectThreadCommandBase {
  assigneeType: 'user' | 'team';
  assigneeRef: string;
  reasonCode?: string;
}

export interface HandoffConnectThreadCommand extends AssignConnectThreadCommand {}

export interface ReasonedConnectThreadCommand extends ConnectThreadCommandBase {
  reasonCode?: string;
}

export type ConnectThreadCommandResult = ConnectThreadAppendResult;

function scopeOf(command: ConnectThreadCommandBase): ConnectThreadScope {
  return {
    organizationId: command.organizationId,
    conversationId: command.conversationId,
  };
}

/**
 * Application service for Inbox thread transitions.
 *
 * It deliberately accepts only stable evidence references and routing metadata;
 * message bodies and contact PII do not belong in the thread event stream.
 */
export class ConnectThreadCommandService {
  constructor(
    private readonly store: ConnectThreadStore,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async getThread(scope: ConnectThreadScope): Promise<ConnectThreadProjection | null> {
    return this.store.load(scope);
  }

  async open(command: OpenConnectThreadCommand): Promise<ConnectThreadCommandResult> {
    return this.execute('CONVERSATION_OPENED', command, {
      channel: command.channel,
    });
  }

  async recordSupportContext(command: ConnectThreadCommandBase & { supportContext: SupportContext }): Promise<ConnectThreadCommandResult> {
    return this.execute('SUPPORT_CONTEXT_RECORDED', command, { supportContext: command.supportContext });
  }

  async recordPersonReply(
    command: ConnectThreadCommandBase,
  ): Promise<ConnectThreadCommandResult> {
    return this.execute('MESSAGE_REPLIED', command);
  }

  async recordHumanReplySent(
    command: ConnectThreadCommandBase,
  ): Promise<ConnectThreadCommandResult> {
    return this.execute('HUMAN_REPLY_SENT', command);
  }

  async assign(
    command: AssignConnectThreadCommand,
  ): Promise<ConnectThreadCommandResult> {
    return this.execute('THREAD_ASSIGNED', command, {
      assigneeType: command.assigneeType,
      assigneeRef: command.assigneeRef,
      reasonCode: command.reasonCode,
    });
  }

  /** Compare-and-set claim; classification cannot silently take another person's ticket. */
  async operatorClaim(command:ConnectThreadCommandBase&{actorUid:string;product?:SupportContext['product'];expectedVersion:number}):Promise<ConnectThreadCommandResult>{
    const current=await this.store.load(scopeOf(command));
    if(!current)throw Error('THREAD_NOT_FOUND');
    if(current.assignedTo?.type==='user'&&current.assignedTo.ref!==command.actorUid)throw Error('THREAD_ALREADY_ASSIGNED');
    if(current.sourceEventCount!==command.expectedVersion)throw Error('THREAD_VERSION_CONFLICT');
    const supportContext=command.product?{product:command.product,source:current.supportContext?.source??'whatsapp' as const,topic:current.supportContext?.product===command.product?current.supportContext.topic:'other' as const}:undefined;
    return this.store.append(createConnectThreadEvent({...command,eventType:'THREAD_ASSIGNED',assigneeType:'user',assigneeRef:command.actorUid,reasonCode:'operator_claim',supportContext,occurredAt:new Date(Math.max(+this.now(),Date.parse(current.updatedAt)+1))}),current.sourceEventCount);
  }
  async operatorClassify(command:ConnectThreadCommandBase&{actorUid:string;product:SupportContext['product'];expectedVersion:number}):Promise<ConnectThreadCommandResult>{
    const current=await this.store.load(scopeOf(command));
    if(!current)throw Error('THREAD_NOT_FOUND');
    if(current.assignedTo?.type!=='user'||current.assignedTo.ref!==command.actorUid)throw Error('THREAD_ALREADY_ASSIGNED');
    if(current.sourceEventCount!==command.expectedVersion)throw Error('THREAD_VERSION_CONFLICT');
    return this.store.append(createConnectThreadEvent({...command,eventType:'SUPPORT_CONTEXT_RECORDED',reasonCode:'operator_product_selected',supportContext:{product:command.product,source:current.supportContext?.source??'whatsapp',topic:current.supportContext?.product===command.product?current.supportContext.topic:'other'},occurredAt:new Date(Math.max(+this.now(),Date.parse(current.updatedAt)+1))}),current.sourceEventCount);
  }

  async operatorTransferQueue(command:ConnectThreadCommandBase&{actorUid:string;supervisor:boolean;product?:SupportContext['product'];expectedVersion:number}):Promise<ConnectThreadCommandResult>{
    const current=await this.store.load(scopeOf(command));
    if(!current)throw Error('THREAD_NOT_FOUND');
    if(!command.supervisor&&current.assignedTo&&(current.assignedTo.type!=='user'||current.assignedTo.ref!==command.actorUid))throw Error('THREAD_ALREADY_ASSIGNED');
    if(current.sourceEventCount!==command.expectedVersion)throw Error('THREAD_VERSION_CONFLICT');
    const supportContext=command.product?{product:command.product,source:current.supportContext?.source??current.detectedSupportContext?.source??'whatsapp' as const,topic:current.supportContext?.product===command.product?current.supportContext.topic:'other' as const}:undefined;
    return this.store.append(createConnectThreadEvent({...command,eventType:'HANDOFF_CREATED',assigneeType:'team',assigneeRef:'queue:'+(command.product??'general'),reasonCode:'operator_queue_transfer',supportContext,occurredAt:new Date(Math.max(+this.now(),Date.parse(current.updatedAt)+1))}),current.sourceEventCount);
  }

  async operatorSalesStage(command:ConnectThreadCommandBase&{actorUid:string;supervisor:boolean;expectedVersion:number;salesStage:import('./inboxSalesStage').InboxSalesStage|null}):Promise<ConnectThreadCommandResult>{
    const current=await this.store.load(scopeOf(command));
    if(!current)throw Error('THREAD_NOT_FOUND');
    if(current.sourceEventCount!==command.expectedVersion)throw Error('THREAD_VERSION_CONFLICT');
    if(!command.supervisor&&(current.assignedTo?.type!=='user'||current.assignedTo.ref!==command.actorUid))throw Error('THREAD_ALREADY_ASSIGNED');
    if(!current.supportContext||current.mode!=='human'||['resolved','archived'].includes(current.status))throw Error('INVALID_SALES_STAGE');
    return this.store.append(createConnectThreadEvent({...command,eventType:command.salesStage===null?'THREAD_SALES_STAGE_CLEARED':'THREAD_SALES_STAGE_SET',salesStage:command.salesStage??undefined,salesProduct:current.supportContext.product,preservedStatus:current.status,evidenceRef:current.lastEvidenceRef,occurredAt:new Date(Math.max(+this.now(),Date.parse(current.updatedAt)+1))}),current.sourceEventCount);
  }

  async operatorFollowUp(command:ConnectThreadCommandBase&{actorUid:string;supervisor:boolean;expectedVersion:number;followUpAt:string|null}):Promise<ConnectThreadCommandResult>{
    const current=await this.store.load(scopeOf(command));
    if(!current)throw Error('THREAD_NOT_FOUND');
    if(current.sourceEventCount!==command.expectedVersion)throw Error('THREAD_VERSION_CONFLICT');
    if(!command.supervisor&&(current.assignedTo?.type!=='user'||current.assignedTo.ref!==command.actorUid))throw Error('THREAD_ALREADY_ASSIGNED');
    if(current.mode!=='human'||['resolved','archived'].includes(current.status))throw Error('INVALID_FOLLOWUP_STATUS');
    const now=this.now();
    const due=command.followUpAt===null?null:Date.parse(command.followUpAt);
    if(due!==null&&(!Number.isFinite(due)||due<=+now||due>+now+365*86400000))throw Error('INVALID_FOLLOWUP_DATE');
    return this.store.append(createConnectThreadEvent({...command,eventType:due===null?'THREAD_FOLLOWUP_CLEARED':'THREAD_FOLLOWUP_SET',followUpAt:due===null?undefined:new Date(due).toISOString(),preservedStatus:current.status,evidenceRef:current.lastEvidenceRef,occurredAt:new Date(Math.max(+now,Date.parse(current.updatedAt)+1))}),current.sourceEventCount);
  }

  async handoff(
    command: HandoffConnectThreadCommand,
  ): Promise<ConnectThreadCommandResult> {
    return this.execute('HANDOFF_CREATED', command, {
      assigneeType: command.assigneeType,
      assigneeRef: command.assigneeRef,
      reasonCode: command.reasonCode,
    });
  }

  /** A user greeting/switch can leave a bot-only Lumévia sales queue, not a real human request. */
  async restartProductNavigation(command: ConnectThreadCommandBase): Promise<boolean> {
    const scope=scopeOf(command), current=await this.store.load(scope);
    if(!current||current.assignedTo||['resolved','archived'].includes(current.status))return false;
    const history=await this.store.readEvents(scope);
    if(history.length!==current.sourceEventCount)return false;
    if(current.mode==='human') {
      if(current.supportContext?.product!=='lumevia'||current.status!=='waiting_team')return false;
      const lastReset=history.filter(e=>e.eventType==='THREAD_PRODUCT_NAVIGATION_RESTARTED'||e.eventType==='THREAD_REOPENED'&&e.payload.reasonCode==='automated_session_reopened').map(e=>e.occurredAt).sort().at(-1)??'';
      const humanEvents=history.filter(e=>e.occurredAt>=lastReset&&['THREAD_ASSIGNED','HANDOFF_CREATED','HUMAN_REPLY_SENT','HUMAN_REVIEW_REQUESTED','THREAD_REOPENED'].includes(e.eventType)&&!(e.eventType==='THREAD_REOPENED'&&e.payload.reasonCode==='automated_session_reopened'));
      const botOnly=new Set(['lumevia_website_quote_received','support_lumevia_help','support_lumevia_sales']);
      if(!humanEvents.length||humanEvents.some(e=>e.eventType!=='HUMAN_REVIEW_REQUESTED'||!botOnly.has(e.payload.reasonCode??'')))return false;
    }
    const event=createConnectThreadEvent({...command,eventType:'THREAD_PRODUCT_NAVIGATION_RESTARTED',reasonCode:'person_requested_ecosystem_navigation'});
    // Compare-and-set against the exact snapshot audited above; a concurrent
    // operator assignment or new review must not be bypassed.
    await this.store.append(event,current.sourceEventCount);
    return true;
  }

  async waitForPerson(
    command: ReasonedConnectThreadCommand,
  ): Promise<ConnectThreadCommandResult> {
    return this.execute('THREAD_WAITING_PERSON', command, {
      reasonCode: command.reasonCode,
    });
  }

  /** Queue an unresolved request without fabricating an assignee. */
  async requestHumanReview(command: ReasonedConnectThreadCommand): Promise<ConnectThreadCommandResult> {
    return this.execute('HUMAN_REVIEW_REQUESTED', command, { reasonCode: command.reasonCode });
  }

  async closeAutomatedSession(command: ReasonedConnectThreadCommand & {expectedVersion:number}):Promise<ConnectThreadProjection|null> {
    const scope=scopeOf(command),current=await this.store.load(scope);
    if(!current||current.sourceEventCount!==command.expectedVersion||current.lastEvidenceRef!==command.evidenceRef||!['automated_session_idle','automated_session_manual'].includes(command.reasonCode??''))return null;
    const events=await this.store.readEvents(scope);
    if(events.length!==current.sourceEventCount||['resolved','archived'].includes(current.status))return null;
    // Explicit closure by the conversation participant is not inactivity.
    // It ends this Inbox conversation, not an order, payment or domain request.
    if(command.reasonCode==='automated_session_idle'&&!canCloseAutomatedSession(current,events))return null;
    const event=createConnectThreadEvent({...command,eventType:'THREAD_RESOLVED',occurredAt:new Date(Math.max(+(command.occurredAt??this.now()),Date.parse(current.updatedAt)+1))});
    const result=await this.store.append(event,current.sourceEventCount);
    return result.kind==='appended'?result.projection:null;
  }

  async closeHumanIdleSession(command: ConnectThreadCommandBase & {expectedVersion:number}):Promise<ConnectThreadProjection|null> {
    const scope=scopeOf(command),current=await this.store.load(scope);
    if(!current||current.status!=='waiting_person'||current.mode!=='human'||current.sourceEventCount!==command.expectedVersion)return null;
    const events=await this.store.readEvents(scope);
    if(events.length!==current.sourceEventCount)return null;
    const ordered=[...events].sort((a,b)=>a.occurredAt.localeCompare(b.occurredAt)||a.recordedAt.localeCompare(b.recordedAt)||a.eventId.localeCompare(b.eventId));
    const lastReply=ordered.filter(e=>e.eventType==='HUMAN_REPLY_SENT').at(-1);
    const cutoff=humanIdleWeekdayCutoff(+(command.occurredAt??this.now()));
    const replyAt=lastReply?Date.parse(lastReply.occurredAt):NaN;
    if(cutoff===null||!lastReply||lastReply.evidenceRef!==command.evidenceRef||!Number.isFinite(replyAt)||replyAt>cutoff)return null;
    if(ordered.slice(ordered.indexOf(lastReply)+1).some(e=>['MESSAGE_REPLIED','CONVERSATION_OPENED','THREAD_REOPENED','HUMAN_REVIEW_REQUESTED','THREAD_ASSIGNED','HANDOFF_CREATED'].includes(e.eventType)))return null;
    const event=createConnectThreadEvent({...command,eventType:'THREAD_RESOLVED',reasonCode:'human_session_idle_v2',occurredAt:new Date(Math.max(+(command.occurredAt??this.now()),Date.parse(current.updatedAt)+1))});
    const result=await this.store.append(event,current.sourceEventCount);
    return result.kind==='appended'?result.projection:null;
  }

  async resolve(
    command: ReasonedConnectThreadCommand,
  ): Promise<ConnectThreadCommandResult> {
    if(command.reasonCode?.startsWith('automated_session_')||command.reasonCode?.startsWith('human_session_idle'))throw new Error('RESERVED_SESSION_REASON');
    return this.execute('THREAD_RESOLVED', command, {
      reasonCode: command.reasonCode,
    });
  }

  async reopenAutomatedSession(command:ReasonedConnectThreadCommand):Promise<ConnectThreadCommandResult>{
    const scope=scopeOf(command),current=await this.store.load(scope);
    if(current?.status!=='resolved'||!current.automatedSessionClosedAt)throw new Error('AUTOMATED_SESSION_NOT_CLOSED');
    const event=createConnectThreadEvent({...command,eventType:'THREAD_REOPENED',reasonCode:'automated_session_reopened'});
    return this.store.append(event,current.sourceEventCount);
  }

  async reopen(
    command: ReasonedConnectThreadCommand,
  ): Promise<ConnectThreadCommandResult> {
    if(command.reasonCode?.startsWith('automated_session_')||command.reasonCode?.startsWith('human_session_idle'))throw new Error('RESERVED_SESSION_REASON');
    return this.execute('THREAD_REOPENED', command, {
      reasonCode: command.reasonCode,
    });
  }

  async archive(
    command: ReasonedConnectThreadCommand,
  ): Promise<ConnectThreadCommandResult> {
    return this.execute('THREAD_ARCHIVED', command, {
      reasonCode: command.reasonCode,
    });
  }

  private async execute(
    eventType: ConnectThreadEventType,
    command: ConnectThreadCommandBase,
    extra: Partial<CreateConnectThreadEventInput> = {},
  ): Promise<ConnectThreadCommandResult> {
    const scope = scopeOf(command);
    const current = await this.store.load(scope);
    if(command.expectedVersion!==undefined&&current?.sourceEventCount!==command.expectedVersion)throw Error('THREAD_VERSION_CONFLICT');
    const event = createConnectThreadEvent({
      eventType,
      requestId: command.requestId,
      organizationId: command.organizationId,
      conversationId: command.conversationId,
      evidenceRef: command.evidenceRef,
      occurredAt: command.occurredAt ?? this.now(),
      supportContext: extra.supportContext,
      channel: extra.channel,
      assigneeType: extra.assigneeType,
      assigneeRef: extra.assigneeRef,
      reasonCode: extra.reasonCode,
    });

    return this.store.append(event, current?.sourceEventCount ?? 0);
  }
}
