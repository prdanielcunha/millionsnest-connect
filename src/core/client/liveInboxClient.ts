import type {InboxRoutingRecommendation} from '../inbox/inboxRoutingRecommendation';
import type {InboxSupervisorSnapshot} from '../inbox/inboxSupervisorMetrics';
import type {InboxSalesStage} from '../inbox/inboxSalesStage';
import type {SharedInboxResource} from '../knowledge/sharedInboxResources';
import type {InboxKnowledgeEntry} from '../knowledge/inboxKnowledge';
import type { WhatsAppContentIssue } from '../channels/whatsappOfficial';
import type { SupportContext } from '../routing/supportIntake';
import { freshConnectToken, type LiveConnectSession } from './liveConnectSession';

export type LiveInboxReadiness = {
  organizationId: string;
  authoritySource: string;
  state: 'available' | 'controlled' | 'blocked';
  durableInboxEnabled: boolean;
  internalNotesEnabled?: boolean;
  instagramReplyReady?: boolean;
  telegramReplyReady?:boolean;
  storageState: 'read_write_confirmed' | 'read_only' | 'denied_or_missing' | 'unknown';
  foundations: Array<{
    id:
      | 'thread_state_machine'
      | 'durable_event_store'
      | 'authority'
      | 'message_content_store'
      | 'provider_ingestion'
      | 'human_reply';
    status: 'ready' | 'gated' | 'next';
  }>;
  blockers: string[];
};

export type LiveInboxConversation = {
  supportContext?: SupportContext;
  supportProductManuallySelected?:boolean;
  followUpAt?:string;
  salesStage?:InboxSalesStage;
  salesStageUpdatedAt?:string;
  detectedSupportContext?:SupportContext;
  schemaVersion: 1;
  organizationId: string;
  conversationId: string;
  /** Optional, self-reported name from a scoped and expiring contact read model. */
  contact?: { displayName: string; phone?: string; source: 'whatsapp_profile' };
  status: 'new' | 'in_progress' | 'waiting_person' | 'waiting_team' | 'resolved' | 'archived';
  mode: 'automatic' | 'approval' | 'human';
  automationPaused: boolean;
  assignedTo?: { type: 'user' | 'team'; ref: string };
  openedAt: string;
  updatedAt: string;
  lastEventId: string;
  sourceEventCount: number;
  lastEvidenceRef: string;
};

export type LiveInboxOperator = { uid: string; displayName: string; role: string };

export type LiveInboxInternalNote = {
  noteId: string;
  actorUid: string;
  body: string;
  recordedAt: string;
  internalOnly: true;
};

export type LiveInboxMessage = {
  messageId: string;
  channel: string;
  direction: 'inbound' | 'outbound';
  messageType: string;
  replyToMessageId?:string;
  body: string | null;
  attachment?: { filename: string | null };
  contentIssue?: WhatsAppContentIssue;
  occurredAt: string;
  deliveryStatus: 'received' | 'queued' | 'sent' | 'delivered' | 'read' | 'failed';
  deliveryUpdatedAt: string | null;
};

async function parse(response: Response): Promise<any> {
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body?.success === false) {
    const error = new Error(body?.humanSummary || body?.code || 'INBOX_READINESS_FAILED');
    (error as any).code = body?.code || 'INBOX_READINESS_FAILED';
    throw error;
  }
  return body;
}

export class LiveInboxClient {
  constructor(private readonly session: LiveConnectSession) {}

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.session.idToken}`,
      'X-Organization-Id': this.session.expectedOrganizationId,
      Accept: 'application/json',
    };
  }

  /** Retry only safe reads after a confirmed authentication rejection. Never replay an outbound message. */
  private async request(input:string,init:RequestInit={}):Promise<Response> {
    const execute=async(force=false)=>{
      const token=await freshConnectToken(this.session,force);
      const headers=new Headers(init.headers);
      headers.set('Authorization','Bearer '+token);
      return fetch(input,{...init,headers});
    };
    const response=await execute();
    if((init.method??'GET').toUpperCase()==='GET'&&response.status===401&&this.session.getIdToken) return execute(true);
    return response;
  }

  async listSharedResources(conversationId:string):Promise<{resources:SharedInboxResource[];canManage:boolean}>{
    const body=await parse(await this.request('/api/core/inbox/threads/'+encodeURIComponent(conversationId)+'/knowledge?resources=1&organizationId='+encodeURIComponent(this.session.expectedOrganizationId),{headers:this.headers(),cache:'no-store'}));
    return {resources:Array.isArray(body.resources)?body.resources:[],canManage:body.canManage===true};
  }
  async changeSharedResource(conversationId:string,change:{action:'add_resource';kind:'macro'|'link';label:string;value:string;reviewed:true}|{action:'remove_resource';id:string}){
    return parse(await this.request('/api/core/inbox/threads/'+encodeURIComponent(conversationId)+'/knowledge',{method:'POST',headers:{...this.headers(),'Content-Type':'application/json'},body:JSON.stringify({organizationId:this.session.expectedOrganizationId,...change})}));
  }
  async listKnowledge(conversationId:string):Promise<InboxKnowledgeEntry[]>{
    const r=await this.request('/api/core/inbox/threads/'+encodeURIComponent(conversationId)+'/knowledge?organizationId='+encodeURIComponent(this.session.expectedOrganizationId),{headers:this.headers(),cache:'no-store'});
    const body=await parse(r);return Array.isArray(body.entries)?body.entries:[];
  }
  async changeKnowledge(conversationId:string,change:{action:'approve';question:string;answer:string;messageId:string;reviewed:true;autoReply?:boolean}|{action:'revoke';id:string}){
    return parse(await this.request('/api/core/inbox/threads/'+encodeURIComponent(conversationId)+'/knowledge',{method:'POST',headers:{...this.headers(),'Content-Type':'application/json'},body:JSON.stringify({organizationId:this.session.expectedOrganizationId,...change})}));
  }

  async listConversations(limit = 50): Promise<LiveInboxConversation[]> {
    const response = await this.request(
      `/api/core/inbox/conversations?organizationId=${encodeURIComponent(this.session.expectedOrganizationId)}&includeContact=1&limit=${Math.max(1, Math.min(limit, 100))}`,
      {
        method: 'GET',
        headers: this.headers(),
        cache: 'no-store',
      },
    );
    const body = await parse(response);
    return Array.isArray(body.conversations) ? body.conversations : [];
  }

  async searchConversations(
    query: string,
    limit = 20,
  ): Promise<{ enabled: boolean; conversations: LiveInboxConversation[] }> {
    const response = await this.request(
      `/api/core/inbox/conversations/search?organizationId=${encodeURIComponent(this.session.expectedOrganizationId)}&q=${encodeURIComponent(query)}&limit=${Math.max(1, Math.min(limit, 30))}`,
      { method: 'GET', headers: this.headers(), cache: 'no-store' },
    );
    const body = await parse(response);
    return {
      enabled: body.enabled === true,
      conversations: Array.isArray(body.conversations) ? body.conversations : [],
    };
  }

  async listConversationsPage(
    limit = 50,
    cursor = '',
  ): Promise<{ conversations: LiveInboxConversation[]; nextCursor: string | null;queueScope?:string[]|null;canSupervise?:boolean }> {
    const url = `/api/core/inbox/conversations?organizationId=${encodeURIComponent(this.session.expectedOrganizationId)}&includeContact=1&limit=${Math.max(1, Math.min(limit, 100))}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
    const response = await this.request(url, {
      method: 'GET',
      headers: this.headers(),
      cache: 'no-store',
    });
    const body = await parse(response);
    return {
      conversations: Array.isArray(body.conversations) ? body.conversations : [],
      canSupervise:body.canSupervise===true,
      queueScope:body.queueScope===null?null:Array.isArray(body.queueScope)?body.queueScope.filter((x:unknown):x is string=>typeof x==='string'):undefined,
      nextCursor: typeof body.nextCursor === 'string' && body.nextCursor.length <= 1024
        ? body.nextCursor : null,
    };
  }

  async getSupervisorOverview():Promise<InboxSupervisorSnapshot>{
    const body=await parse(await this.request('/api/core/inbox/conversations?overview=1&organizationId='+encodeURIComponent(this.session.expectedOrganizationId),{method:'GET',headers:this.headers(),cache:'no-store'}));
    if(!body.overview||!Array.isArray(body.overview.queues))throw Error('INBOX_OVERVIEW_UNAVAILABLE');
    return body.overview;
  }

  async getConversation(conversationId: string): Promise<LiveInboxConversation> {
    const response = await this.request(`/api/core/inbox/threads/${encodeURIComponent(conversationId)}?organizationId=${encodeURIComponent(this.session.expectedOrganizationId)}`, {
      headers: this.headers(), cache: 'no-store',
    });
    const result = await parse(response);
    if (result.thread?.organizationId !== this.session.expectedOrganizationId || result.thread?.conversationId !== conversationId) throw new Error('INBOX_SCOPE_MISMATCH');
    return result.thread;
  }

  async listMessages(conversationId: string, limit = 100): Promise<LiveInboxMessage[]> {
    const response = await this.request(
      `/api/core/inbox/threads/${encodeURIComponent(conversationId)}/messages?organizationId=${encodeURIComponent(this.session.expectedOrganizationId)}&limit=${Math.max(1, Math.min(limit, 200))}`,
      {
        method: 'GET',
        headers: this.headers(),
        cache: 'no-store',
      },
    );
    const body = await parse(response);
    return Array.isArray(body.messages) ? body.messages : [];
  }

  async listMessagesPage(
    conversationId: string,
    limit = 100,
    cursor = '',
  ): Promise<{ messages: LiveInboxMessage[]; olderCursor: string | null; contact?: LiveInboxConversation['contact'] }> {
    const url = `/api/core/inbox/threads/${encodeURIComponent(conversationId)}/messages?organizationId=${encodeURIComponent(this.session.expectedOrganizationId)}&includeContact=1&limit=${Math.max(1, Math.min(limit, 200))}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
    const response = await this.request(url, {
      method: 'GET',
      headers: this.headers(),
      cache: 'no-store',
    });
    const payload = await parse(response);
    return {
      messages: Array.isArray(payload.messages) ? payload.messages : [],
      contact: payload.contact?.source === 'whatsapp_profile' ? payload.contact : undefined,
      olderCursor: typeof payload.olderCursor === 'string' && payload.olderCursor.length <= 2048
        ? payload.olderCursor : null,
    };
  }

  async sendReply(input: {
    conversationId: string;
    requestId: string;
    text?: string;
    replyToMessageId?:string;
    reaction?:string;
  }): Promise<{
    kind: 'sent' | 'duplicate';
    conversationId: string;
    messageId: string;
    deliveryStatus: 'sent';
  }> {
    const response = await this.request(
      `/api/core/inbox/threads/${encodeURIComponent(input.conversationId)}/reply`,
      {
        method: 'POST',
        headers: {
          ...this.headers(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          organizationId: this.session.expectedOrganizationId,
          requestId: input.requestId,
          ...(input.text!==undefined?{text:input.text}:{}),
          ...(input.replyToMessageId?{replyToMessageId:input.replyToMessageId}:{}),
          ...(input.reaction!==undefined?{reaction:input.reaction}:{}),
        }),
      },
    );
    return await parse(response);
  }

  async downloadAttachment(conversationId: string, messageId: string, signal: AbortSignal) {
    const query = new URLSearchParams({ organizationId: this.session.expectedOrganizationId });
    const response = await this.request(
      `/api/core/inbox/threads/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/media?${query}`,
      { headers: this.headers(), cache: 'no-store', signal },
    );
    if (!response.ok) await parse(response);
    const disposition = response.headers.get('content-disposition') ?? '';
    const name = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
    const blob=await response.blob();
    if(!blob.size||blob.size>25*1024*1024||/^(?:text\/html|application\/(?:json|problem\+json|xhtml\+xml)|image\/svg\+xml)$/i.test(blob.type))throw Error('INBOX_MEDIA_UNAVAILABLE');
    let filename:string|undefined;
    if(name){try{filename=decodeURIComponent(name).replace(/[\p{C}/\\]/gu,'_').slice(0,160)||undefined;}catch{/* malformed disposition must not prevent viewing */}}
    return {blob,filename};
  }

  async previewAttachment(conversationId:string, file:File,mime:string,signal?:AbortSignal):Promise<Blob>{
    const query=new URLSearchParams({organizationId:this.session.expectedOrganizationId,requestId:crypto.randomUUID()});
    const response=await this.request(`/api/core/inbox/threads/${encodeURIComponent(conversationId)}/preview-attachment?${query}`,{method:'POST',cache:'no-store',headers:{...this.headers(),'Content-Type':mime,'X-Connect-File-Name':encodeURIComponent(file.name)},body:file,signal});
    if(!response.ok)await parse(response);
    const blob=await response.blob();
    if(!blob.size||!['image/jpeg','image/png','audio/mpeg','audio/mp4','audio/aac','audio/amr','audio/ogg','video/mp4'].includes(blob.type))throw Error('INBOX_PREVIEW_UNAVAILABLE');
    return blob;
  }

  async sendAttachment(conversationId: string, requestId: string, file: File, mime: string): ReturnType<LiveInboxClient['sendReply']> {
    const query = new URLSearchParams({ organizationId: this.session.expectedOrganizationId, requestId });
    const response = await this.request(
      `/api/core/inbox/threads/${encodeURIComponent(conversationId)}/reply-attachment?${query}`,
      { method: 'POST', cache: 'no-store', headers: {
        ...this.headers(), 'Content-Type': mime, 'X-Connect-File-Name': encodeURIComponent(file.name),
      }, body: file },
    );
    return await parse(response);
  }

  async recommendOperators(conversationId:string):Promise<InboxRoutingRecommendation>{
    const query=new URLSearchParams({organizationId:this.session.expectedOrganizationId,recommendFor:conversationId});
    const body=await parse(await this.request('/api/core/inbox/operators?'+query,{headers:this.headers(),cache:'no-store'}));
    return body.recommendation;
  }

  async listOperators(): Promise<LiveInboxOperator[]> {
    const response = await this.request(
      `/api/core/inbox/operators?organizationId=${encodeURIComponent(this.session.expectedOrganizationId)}`, {
        method: 'GET',
        headers: this.headers(),
        cache: 'no-store',
      },
    );
    const body = await parse(response);
    return Array.isArray(body.operators) ? body.operators : [];
  }

  async manageThread(input: {
    conversationId: string;
    action: 'assign' | 'handoff' | 'wait_for_person' | 'resolve' | 'reopen' | 'archive' | 'claim' | 'classify_product' | 'transfer_queue' | 'set_followup' | 'clear_followup' | 'set_sales_stage' | 'clear_sales_stage';
    product?:SupportContext['product'];
    expectedVersion?:number;
    followUpAt?:string;
    salesStage?:InboxSalesStage;
    requestId: string;
    evidenceRef: string;
    assigneeRef?: string;
  }): Promise<{ outcome: 'appended' | 'duplicate'; thread: LiveInboxConversation }> {
    const response = await this.request(
      `/api/core/inbox/threads/${encodeURIComponent(input.conversationId)}/actions`,
      {
        method: 'POST',
        headers: {
          ...this.headers(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          organizationId: this.session.expectedOrganizationId,
          action: input.action,
          requestId: input.requestId,
          evidenceRef: input.evidenceRef,
          ...((input.action==='set_sales_stage'||input.action==='clear_sales_stage')?{expectedVersion:input.expectedVersion,...(input.action==='set_sales_stage'?{salesStage:input.salesStage}:{})}:{}),
          ...((input.action==='set_followup'||input.action==='clear_followup')?{expectedVersion:input.expectedVersion,...(input.action==='set_followup'?{followUpAt:input.followUpAt}:{})}:{}),
          ...((input.action==='claim'||input.action==='classify_product'||input.action==='transfer_queue')?{expectedVersion:input.expectedVersion,...(input.product?{product:input.product}:{})}:{}),
          ...((input.action === 'assign' || input.action === 'handoff')
            ? { assigneeType: 'user', assigneeRef: input.assigneeRef }
            : {}),
        }),
      },
    );
    return await parse(response);
  }

  async listInternalNotes(conversationId: string): Promise<LiveInboxInternalNote[]> {
    const response = await this.request(
      `/api/core/inbox/threads/${encodeURIComponent(conversationId)}/notes?organizationId=${encodeURIComponent(this.session.expectedOrganizationId)}`, {
        method: 'GET',
        headers: this.headers(),
        cache: 'no-store',
      },
    );
    const body = await parse(response);
    return Array.isArray(body.notes) ? body.notes : [];
  }

  async addInternalNote(input: {
    conversationId: string;
    requestId: string;
    body: string;
  }): Promise<{ outcome: 'created' | 'duplicate'; note: LiveInboxInternalNote }> {
    const response = await this.request(
      `/api/core/inbox/threads/${encodeURIComponent(input.conversationId)}/notes`, {
        method: 'POST',
        headers: { ...this.headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: this.session.expectedOrganizationId,
          requestId: input.requestId,
          body: input.body,
        }),
      },
    );
    return await parse(response);
  }

  async getReadiness(): Promise<LiveInboxReadiness> {
    const response = await this.request(
      `/api/core/inbox/readiness?organizationId=${encodeURIComponent(this.session.expectedOrganizationId)}`,
      {
        method: 'GET',
        headers: this.headers(),
        cache: 'no-store',
      },
    );
    const body = await parse(response);
    return {
      organizationId: String(body.organizationId || this.session.expectedOrganizationId),
      authoritySource: String(body.authoritySource || ''),
      state: body.state || 'blocked',
      durableInboxEnabled: body.durableInboxEnabled === true,
      internalNotesEnabled: body.internalNotesEnabled === true,
      storageState: body.storageState || 'unknown',
      foundations: Array.isArray(body.foundations) ? body.foundations : [],
      blockers: Array.isArray(body.blockers) ? body.blockers : [],
    };
  }
}
