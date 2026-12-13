import { createConnectInboxOperatorDirectoryHttpHandler } from '../core/runtime/connectInboxOperatorDirectoryHttpHandler';
import { WhatsAppConnectionRegistry } from '../core/channels/whatsappConnectionRegistry';
import {
  createConnectInboxConversationListHttpHandler,
  createConnectInboxMessageListHttpHandler,
  createConnectInboxMediaHttpHandler,
} from '../core/runtime/connectInboxQueryHttpHandler';
import type { CanonicalContextProvider } from '../core/runtime/connectCore';
import { InMemoryConnectThreadStore } from '../core/inbox/threadStore';
import { ConnectThreadCommandService } from '../core/inbox/threadService';
import type {
  ConnectMessageContentRecord,
  ConnectMessageContentStore,
} from '../core/inbox/messageContentStore';

let total = 0;
let passed = 0;
function equal(actual: unknown, expected: unknown, message: string) {
  total++;
  if (actual !== expected) throw new Error(`${message}: expected ${String(expected)}, got ${String(actual)}`);
  passed++;
}
function mockRes() {
  const state: any = { statusCode: 200, body: null, headers: {} };
  state.setHeader = (key: string, value: string) => { state.headers[key.toLowerCase()] = value; return state; };
  state.status = (code: number) => { state.statusCode = code; return state; };
  state.send = (body: unknown) => { state.body = body; return state; };
  state.json = (body: unknown) => { state.body = body; return state; };
  return state;
}
function contextProvider(role: string | null,permissions:string[]=[]): CanonicalContextProvider {
  return {
    async resolve({ requestedOrganizationId }) {
      return {
        status: 'resolved',
        context: {
          actorUid: 'user-1',
          systemRole: null,
          globalAccess: false,
          organizationId: requestedOrganizationId || 'org-1',
          organizationRole: role,
          permissions,
          capabilities: [],
          appAccess: { musicscale: true },
        },
      };
    },
  };
}

class QueryMessageStore implements ConnectMessageContentStore {
  constructor(private readonly records: ConnectMessageContentRecord[]) {}
  async put(record: ConnectMessageContentRecord) { return { kind: 'created' as const, record }; }
  async get(): Promise<ConnectMessageContentRecord | null> { return null; }
  async getByProviderMessageId() { return null; }
  async listConversation(input: { organizationId: string; conversationId: string; limit?: number }) {
    return this.records.filter((record) =>
      record.organizationId === input.organizationId &&
      record.conversationId === input.conversationId);
  }
  async updateDeliveryStatus() { return null; }
}

console.log('--- Running Connect Inbox Query HTTP Tests ---');

const threadStore = new InMemoryConnectThreadStore();
const service = new ConnectThreadCommandService(threadStore, () => new Date('2026-09-20T03:00:00Z'));
await service.open({
  requestId: 'open-1',
  organizationId: 'org-1',
  conversationId: 'conversation-1',
  evidenceRef: 'connect-message:whatsapp:abc',
  channel: 'whatsapp',
});
await service.recordPersonReply({
  requestId: 'reply-1',
  organizationId: 'org-1',
  conversationId: 'conversation-1',
  evidenceRef: 'connect-message:whatsapp:abc',
});

const messageStore = new QueryMessageStore([{
  schemaVersion: 1,
  organizationId: 'org-1',
  conversationId: 'conversation-1',
  messageId: 'whatsapp:abc',
  channel: 'whatsapp',
  direction: 'inbound',
  providerMessageId: 'wamid.secret-provider-id',
  senderRef: '5543999999999',
  recipientRef: 'phone-number-id',
  messageType: 'text',
  body: 'Mensagem real',
  occurredAt: '2026-09-20T03:00:00.000Z',
  recordedAt: '2026-09-20T03:00:01.000Z',
  deliveryStatus: 'received',
  evidenceRef: 'connect-message:whatsapp:abc',
}]);

{
  const handler = createConnectInboxConversationListHttpHandler({
    contextProvider: contextProvider('admin'),
    threadStore,
    messageStore,
  });
  const res = mockRes();
  await handler({
    headers: { authorization: 'Bearer token' },
    query: { organizationId: 'org-1' },
  } as any, res);
  equal(res.statusCode, 200, 'authorized admin can list real conversations');
  equal(res.body.conversations.length, 1, 'conversation list is tenant scoped');
  equal(res.body.conversations[0].conversationId, 'conversation-1', 'canonical conversation projection is returned');
  const contactRes = mockRes();
  await handler({headers:{authorization:'Bearer token'},query:{organizationId:'org-1',includeContact:'1'}} as any, contactRes);
  equal(contactRes.body.conversations[0].contact.phone, '+5543999999999', 'authorized contact view returns customer number');
}

{
  const handler = createConnectInboxMessageListHttpHandler({
    contextProvider: contextProvider('admin'),
    threadStore,
    messageStore,
  });
  const res = mockRes();
  await handler({
    headers: { authorization: 'Bearer token' },
    query: { organizationId: 'org-1' },
    params: { conversationId: 'conversation-1' },
  } as any, res);
  equal(res.statusCode, 200, 'authorized admin can read message timeline');
  equal(res.body.messages.length, 1, 'timeline returns persisted content');
  equal(res.body.messages[0].body, 'Mensagem real', 'message body is returned to authorized Inbox reader');
  equal('senderRef' in res.body.messages[0], false, 'raw sender PII is omitted from browser contract');
  equal('providerMessageId' in res.body.messages[0], false, 'provider correlation id is omitted from browser contract');
  equal(JSON.stringify(res.body).includes('5543999999999'), false, 'raw phone never leaks through query response');
  equal(JSON.stringify(res.body).includes('wamid.secret-provider-id'), false, 'provider message id never leaks through query response');
  const contactRes=mockRes();
  await handler({headers:{authorization:'Bearer token'},query:{organizationId:'org-1',includeContact:'1'},params:{conversationId:'conversation-1'}} as any,contactRes);
  equal(contactRes.body.contact.phone,'+5543999999999','explicit authorized contact view returns number');
  equal('senderRef' in contactRes.body.messages[0],false,'raw sender field stays private');
}

{
  const handler = createConnectInboxConversationListHttpHandler({
    contextProvider: contextProvider('member'),
    threadStore,
    messageStore,
  });
  const res = mockRes();
  await handler({
    headers: { authorization: 'Bearer token' },
    query: { organizationId: 'org-1', includeContact: '1' },
  } as any, res);
  equal(res.statusCode, 403, 'member without Inbox read authority cannot list conversations');
  equal(res.body.code, 'INBOX_READ_REQUIRED', 'query denial uses canonical Inbox authority');
}

{
  const handler = createConnectInboxConversationListHttpHandler({
    contextProvider: contextProvider('admin'),
    threadStore,
    messageStore,
  });
  const res = mockRes();
  await handler({
    headers: {},
    query: { organizationId: 'org-1' },
  } as any, res);
  equal(res.statusCode, 401, 'conversation list requires a canonical bearer');
  equal(res.body.code, 'AUTH_REQUIRED', 'missing bearer fails closed');
}

{
  const [record] = await messageStore.listConversation({ organizationId: 'org-1', conversationId: 'conversation-1' });
  const media = Buffer.from('synthetic-image');
  let lookups = 0;
  const handler = createConnectInboxMediaHttpHandler({
    contextProvider: contextProvider('admin'),
    threadStore,
    messageStore: new class extends QueryMessageStore {
      async get() { return { ...record, messageType: 'image', media: { id: '555' } }; }
    }([record]),
    registry: new WhatsAppConnectionRegistry([{ organizationId: 'org-1', phoneNumberId: 'phone-number-id', connectionRef: 'official', enabled: true }]),
    provider: { async downloadMedia(numberId, mediaId) {
      lookups++;
      equal(numberId, 'phone-number-id', 'media uses the scoped business number');
      equal(mediaId, '555', 'media id is read from the stored message');
      return { bytes: media, mime: 'image/png' };
    } },
  });
  const params = { conversationId: 'conversation-1', messageId: 'whatsapp:abc' };
  const res = mockRes();
  await handler({ headers: { authorization: 'Bearer token' }, params, query: { organizationId: 'org-1' } } as any, res);
  equal(res.body, media, 'authorized reader receives the file');
  equal(res.headers['x-content-type-options'], 'nosniff', 'file response disables sniffing');
  const foreign = mockRes();
  await handler({ headers: { authorization: 'Bearer token' }, params, query: { organizationId: 'org-2' } } as any, foreign);
  equal(foreign.statusCode, 404, 'the same message URL cannot cross organization boundaries');
  equal(lookups, 1, 'a denied request never contacts Meta');
}

console.log(`✅ Passed ${passed} / ${total} tests.`);

{
 const admin=createConnectInboxConversationListHttpHandler({contextProvider:contextProvider('admin'),threadStore,messageStore});
 const res=mockRes();await admin({headers:{authorization:'Bearer token'},query:{organizationId:'org-1',overview:'1'}} as any,res);
 equal(res.statusCode,200,'supervisor overview authorized');equal(res.body.overview.scanned,1,'counts one scoped thread');equal(res.body.overview.queues.find(q=>q.queue==='general').open,1,'general open count');equal(JSON.stringify(res.body).includes('conversation-1'),false,'overview exposes no conversation IDs');equal(JSON.stringify(res.body).includes('Mensagem real'),false,'overview exposes no private bodies');
 const specialist=createConnectInboxConversationListHttpHandler({contextProvider:contextProvider('member',['connect.inbox.manage','connect.inbox.queue.musicscale']),threadStore,messageStore});const deny=mockRes();await specialist({headers:{authorization:'Bearer token'},query:{organizationId:'org-1',overview:'1'}} as any,deny);equal(deny.statusCode,403,'specialist cannot inspect all queues');
}

{
 const people=[{uid:'user-1',displayName:'Supervisor',role:'admin'},{uid:'user-2',displayName:'B',role:'member'},{uid:'user-3',displayName:'A',role:'member'},{uid:'user-4',displayName:'Revoked',role:'member'}];
 const checked:string[]=[];
 const directory={async list(){return people},async verify(input:{organizationId:string;uid:string;product?:string;checkQueue?:boolean}){equal(input.organizationId,'org-1','routing verification tenant');equal(input.checkQueue,true,'routing checks queue grant');checked.push(input.uid);return input.uid!=='user-4';}};
 const query={organizationId:'org-1',recommendFor:'conversation-1'};
 const admin=createConnectInboxOperatorDirectoryHttpHandler({contextProvider:contextProvider('admin'),directory,threads:threadStore});
 const res=mockRes();await admin({headers:{authorization:'Bearer token'},query} as any,res);
 equal(res.statusCode,200,'supervisor routing recommendation succeeds');
 equal(res.body.recommendation.candidates.map(x=>x.uid).join(','),'user-3,user-2','only verified operators; deterministic ranking');
 equal(res.body.recommendation.scanned,1,'bounded workload count');
 equal(checked.includes('user-1'),false,'actor excluded');
 equal(JSON.stringify(res.body).includes('Mensagem real'),false,'recommendation does not expose content');
 const denied=createConnectInboxOperatorDirectoryHttpHandler({contextProvider:contextProvider('member',['connect.inbox.manage']),directory,threads:threadStore});
 const forbidden=mockRes();await denied({headers:{authorization:'Bearer token'},query} as any,forbidden);equal(forbidden.statusCode,403,'non-supervisor cannot recommend');
 const missing=mockRes();await admin({headers:{authorization:'Bearer token'},query:{...query,organizationId:'org-2'}} as any,missing);equal(missing.statusCode,404,'no cross tenant recommendations');
}
