import assert from 'node:assert/strict';
import {
  availableInboxThreadActions,
  canShowInboxManagement,
  prepareInboxThreadActionAttempt,
} from '../features/inbox/liveInboxPresentation';
import type { EffectiveEcosystemContext } from '../types';
import fs from 'node:fs';
import { createConnectThreadEvent, sameConnectThreadEventIntent } from '../core/inbox/threadDomain';
import { InMemoryConnectThreadStore } from '../core/inbox/threadStore';
import { ConnectThreadCommandService } from '../core/inbox/threadService';

function effectiveContext(role: string | null, grants: string[] = []): EffectiveEcosystemContext {
  return {
    mode: 'LIVE_CORE',
    user: { uid: 'user-1', name: 'Operador', systemRole: null, capabilities: [] },
    activeOrganization: { id: 'org-1', name: 'Org 1', slug: 'org-1', plan: 'x', isDemo: false },
    availableOrganizations: [],
    memberships: [{
      id: 'membership-1', uid: 'user-1', organizationId: 'org-1',
      organizationName: 'Org 1', organizationRole: role,
      status: 'active', permissions: grants,
    }],
    appAccess: [],
  };
}
assert.equal(canShowInboxManagement(effectiveContext('member')), false, 'ordinary member is read-only');
assert.equal(canShowInboxManagement(effectiveContext('admin')), true, 'admin can see management actions');
assert.equal(canShowInboxManagement(effectiveContext('member', ['connect.inbox.manage'])), true);
assert.equal(canShowInboxManagement(effectiveContext('member', ['connect.inbox.read'])), false);
const otherOrganization = effectiveContext('admin');
otherOrganization.memberships[0].organizationId = 'org-2';
assert.equal(canShowInboxManagement(otherOrganization), false, 'membership cannot cross tenant');
const inactive = effectiveContext('owner');
inactive.memberships[0].status = 'inactive';
assert.equal(canShowInboxManagement(inactive), false, 'inactive membership hides actions');

assert.deepEqual(availableInboxThreadActions('new'), ['assign', 'wait_for_person', 'resolve']);
assert.deepEqual(availableInboxThreadActions('in_progress'), ['assign', 'wait_for_person', 'resolve']);
assert.deepEqual(availableInboxThreadActions('resolved'), ['reopen', 'archive']);
assert.deepEqual(availableInboxThreadActions('archived'), []);

let idCounter = 0;
const requestId = () => `thread-action-${++idCounter}`;
const attempt = prepareInboxThreadActionAttempt(null, 'org-1:thread-1', 'resolve', '', requestId);
const retry = prepareInboxThreadActionAttempt(attempt, 'org-1:thread-1', 'resolve', '', requestId);
assert.equal(retry.requestId, attempt.requestId, 'timeout retry reuses durable event id');
assert.equal(idCounter, 1);
assert.notEqual(prepareInboxThreadActionAttempt(attempt, 'org-1:thread-2', 'resolve', '', requestId).requestId, attempt.requestId);
assert.notEqual(prepareInboxThreadActionAttempt(attempt, 'org-2:thread-1', 'resolve', '', requestId).requestId, attempt.requestId);
assert.notEqual(prepareInboxThreadActionAttempt(attempt, 'org-1:thread-1', 'reopen', '', requestId).requestId, attempt.requestId);
assert.throws(() => prepareInboxThreadActionAttempt(null, '', 'resolve', '', requestId), /INBOX_THREAD_SCOPE_REQUIRED/);

// Structural safety: use canonical actions, no client-side Firestore mutations.
const inbox = fs.readFileSync('src/features/inbox/LiveInboxPage.tsx', 'utf8');
const client = fs.readFileSync('src/core/client/liveInboxClient.ts', 'utf8');
assert.ok(inbox.includes('client.manageThread({'));
assert.ok(inbox.includes('if (!target || target.organizationId!==session.expectedOrganizationId || !canManage || threadActing'));
assert.ok(inbox.includes('conversationId: target.conversationId'));
assert.ok(inbox.includes('availableInboxThreadActions(target.status).includes(action)'));
assert.ok(inbox.includes('if(currentClientRef.current!==client)return'));
assert.ok(inbox.includes("if(action==='archive'&&!window.confirm"));
assert.ok(client.includes('/api/core/inbox/threads/'));
assert.ok(client.includes('/actions'));
assert.ok(!client.includes('connectSensitiveOrganizations'), 'no direct sensitive Firestore writes');

const event = createConnectThreadEvent({
  eventType: 'THREAD_ASSIGNED',
  requestId: 'retry-action-1',
  organizationId: 'org-1',
  conversationId: 'thread-1',
  evidenceRef: 'evidence:source',
  assigneeType: 'user',
  assigneeRef: 'user-1',
  occurredAt: new Date('2026-10-08T09:00:00.000Z'),
});
const laterRetry = createConnectThreadEvent({
  eventType: 'THREAD_ASSIGNED',
  requestId: 'retry-action-1',
  organizationId: 'org-1',
  conversationId: 'thread-1',
  evidenceRef: 'evidence:source',
  assigneeType: 'user',
  assigneeRef: 'user-1',
  occurredAt: new Date('2026-10-08T09:01:00.000Z'),
});
assert.equal(sameConnectThreadEventIntent(event, laterRetry), true);
assert.equal(sameConnectThreadEventIntent(event, {
  ...laterRetry,
  payload: { ...laterRetry.payload, assigneeRef: 'another-user' },
}), false, 'changed payload must fail closed');

const store = new InMemoryConnectThreadStore();
let time = 0;
const service = new ConnectThreadCommandService(store, () => new Date(1760000000000 + time++ * 1000));
await service.open({
  requestId: 'open-operation-1', organizationId: 'org-1',
  conversationId: 'thread-1', evidenceRef: 'source:1', channel: 'whatsapp',
});
const firstAction = await service.assign({
  requestId: 'retry-action-1', organizationId: 'org-1',
  conversationId: 'thread-1', evidenceRef: 'evidence:source',
  assigneeType: 'user', assigneeRef: 'user-1',
});
const repeated = await service.assign({
  requestId: 'retry-action-1', organizationId: 'org-1',
  conversationId: 'thread-1', evidenceRef: 'evidence:source',
  assigneeType: 'user', assigneeRef: 'user-1',
});
assert.equal(firstAction.kind, 'appended');
assert.equal(repeated.kind, 'duplicate');
assert.equal(repeated.projection.sourceEventCount, 2);

console.log('Live Inbox management affordances, tenant scope and action idempotency: passed');

const claimScope={organizationId:'org-1',conversationId:'claim-test',evidenceRef:'source:claim'};
await service.open({...claimScope,requestId:'open-claim',channel:'whatsapp'});
const claimed=await service.operatorClaim({...claimScope,requestId:'claim',actorUid:'user-1',expectedVersion:1,product:'nestfinance'});
assert.equal(claimed.projection.assignedTo?.ref,'user-1');
assert.equal(claimed.projection.supportContext?.product,'nestfinance');
assert.equal(claimed.projection.supportProductManuallySelected,true);
await assert.rejects(service.operatorClaim({...claimScope,requestId:'steal',actorUid:'user-2',expectedVersion:2}),/THREAD_ALREADY_ASSIGNED/);
const classified=await service.operatorClassify({...claimScope,requestId:'classify',actorUid:'user-1',expectedVersion:2,product:'nestlocal'});
assert.equal(classified.projection.supportContext?.product,'nestlocal');
await service.recordSupportContext({...claimScope,requestId:'auto-detected',supportContext:{product:'lumevia',source:'ad',topic:'sales'}});
assert.equal((await service.getThread(claimScope))?.supportContext?.product,'nestlocal');

const queueScope={organizationId:'org-1',conversationId:'queue-test',evidenceRef:'source:queue'};
await service.open({...queueScope,requestId:'open-queue',channel:'whatsapp'});
await service.operatorClaim({...queueScope,requestId:'claim-queue',actorUid:'user-1',expectedVersion:1,product:'musicscale'});
await assert.rejects(service.operatorTransferQueue({...queueScope,requestId:'unauthorized-transfer',actorUid:'user-2',supervisor:false,expectedVersion:2,product:'lumevia'}),/THREAD_ALREADY_ASSIGNED/);
const moved=await service.operatorTransferQueue({...queueScope,requestId:'transfer',actorUid:'user-1',supervisor:false,expectedVersion:2,product:'lumevia'});
assert.equal(moved.projection.supportContext?.product,'lumevia');
assert.equal(moved.projection.assignedTo,undefined);
assert.equal(moved.projection.status,'waiting_team');
assert.equal(moved.projection.mode,'human');
const claimedAgain=await service.operatorClaim({...queueScope,requestId:'claim-destination',actorUid:'user-2',expectedVersion:3,product:'lumevia'});
assert.equal(claimedAgain.projection.assignedTo?.ref,'user-2');
const general=await service.operatorTransferQueue({...queueScope,requestId:'general',actorUid:'admin',supervisor:true,expectedVersion:4});
assert.equal(general.projection.supportContext,undefined);
assert.equal(general.projection.assignedTo,undefined);
assert.equal(general.projection.automationPaused,true);

import {inboxQueueScope,inboxQueueAllowed} from '../core/inbox/inboxAuthority';
const scopedContext={globalAccess:false,organizationRole:'member',permissions:['connect.inbox.manage','connect.inbox.queue.musicscale'],capabilities:[]};
assert.equal(inboxQueueAllowed(inboxQueueScope(scopedContext),'musicscale'),true);
assert.equal(inboxQueueAllowed(inboxQueueScope(scopedContext),'lumevia'),false);
assert.equal(inboxQueueAllowed(inboxQueueScope(scopedContext),undefined),false);
assert.equal(inboxQueueAllowed(inboxQueueScope({...scopedContext,organizationRole:'admin'}),'lumevia'),true);
assert.equal(inboxQueueAllowed(inboxQueueScope({...scopedContext,permissions:['connect.inbox.manage']}),'lumevia'),true);
assert.equal(inboxQueueAllowed(inboxQueueScope({...scopedContext,permissions:['connect.inbox.manage','connect.inbox.queue.typo']}),undefined),false);

import {canSuperviseInboxQueues} from '../core/inbox/inboxAuthority';
assert.equal(canSuperviseInboxQueues(scopedContext),false);
assert.equal(canSuperviseInboxQueues({...scopedContext,permissions:[...scopedContext.permissions,'connect.inbox.supervise']}),true);
const staleScope={organizationId:'org-1',conversationId:'version-test',evidenceRef:'source:v'};
await service.open({...staleScope,requestId:'open-version',channel:'whatsapp'});
await service.operatorClaim({...staleScope,requestId:'claim-version',actorUid:'user-1',expectedVersion:1,product:'musicscale'});
await assert.rejects(service.resolve({...staleScope,requestId:'stale-resolve',expectedVersion:1}),/THREAD_VERSION_CONFLICT/);
assert.equal((await service.resolve({...staleScope,requestId:'current-resolve',expectedVersion:2})).projection.status,'resolved');

const followScope={organizationId:'org-1',conversationId:'follow-test',evidenceRef:'source:follow'};
await service.open({...followScope,requestId:'open-follow',channel:'whatsapp'});
await service.operatorClaim({...followScope,requestId:'claim-follow',actorUid:'user-1',expectedVersion:1,product:'musicscale'});
const followDate=new Date(1760000000000+86400000).toISOString();
await assert.rejects(service.operatorFollowUp({...followScope,requestId:'forbidden-follow',actorUid:'user-2',supervisor:false,expectedVersion:2,followUpAt:followDate}),/THREAD_ALREADY_ASSIGNED/);
const scheduled=await service.operatorFollowUp({...followScope,requestId:'set-follow',actorUid:'user-1',supervisor:false,expectedVersion:2,followUpAt:followDate});
assert.equal(scheduled.projection.followUpAt,followDate);assert.equal(scheduled.projection.status,'in_progress');assert.equal(scheduled.projection.lastEvidenceRef,'source:follow');
const movedFollow=await service.operatorTransferQueue({...followScope,requestId:'move-follow',actorUid:'user-1',supervisor:false,expectedVersion:3,product:'lumevia'});assert.equal(movedFollow.projection.followUpAt,followDate);
await service.operatorClaim({...followScope,requestId:'claim-follow2',actorUid:'user-2',expectedVersion:4,product:'lumevia'});
const cleared=await service.operatorFollowUp({...followScope,requestId:'clear-follow',actorUid:'user-2',supervisor:false,expectedVersion:5,followUpAt:null});assert.equal(cleared.projection.followUpAt,undefined);

const salesScope={organizationId:'org-1',conversationId:'sales-test',evidenceRef:'source:sales'};
await service.open({...salesScope,requestId:'open-sales',channel:'whatsapp'});
await service.operatorClaim({...salesScope,requestId:'claim-sales',actorUid:'user-1',expectedVersion:1,product:'musicscale'});
await assert.rejects(service.operatorSalesStage({...salesScope,requestId:'denied-sales',actorUid:'user-2',supervisor:false,expectedVersion:2,salesStage:'won'}),/THREAD_ALREADY_ASSIGNED/);
const proposal=await service.operatorSalesStage({...salesScope,requestId:'proposal-sales',actorUid:'user-1',supervisor:false,expectedVersion:2,salesStage:'proposal'});
assert.equal(proposal.projection.salesStage,'proposal');assert.equal(proposal.projection.status,'in_progress');assert.equal(proposal.projection.lastEvidenceRef,'source:sales');
const movedSales=await service.operatorTransferQueue({...salesScope,requestId:'move-sales',actorUid:'user-1',supervisor:false,expectedVersion:3,product:'lumevia'});
assert.equal(movedSales.projection.salesStage,undefined);
await service.operatorClaim({...salesScope,requestId:'claim-sales2',actorUid:'user-2',expectedVersion:4,product:'lumevia'});
await service.operatorSalesStage({...salesScope,requestId:'won-sales',actorUid:'user-2',supervisor:false,expectedVersion:5,salesStage:'won'});
const clearedSales=await service.operatorSalesStage({...salesScope,requestId:'clear-sales',actorUid:'user-2',supervisor:false,expectedVersion:6,salesStage:null});assert.equal(clearedSales.projection.salesStage,undefined);
