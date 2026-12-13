import type { CanonicalCoreContext } from '../runtime/connectCore';

export type ConnectInboxAuthorityAction = 'read' | 'manage';

export type ConnectInboxAuthorityDecision =
  | { allowed: true; source: 'global_access' | 'organization_role' | 'explicit_grant' }
  | { allowed: false; reason: 'INBOX_READ_REQUIRED' | 'INBOX_MANAGE_REQUIRED' };

const READ_GRANTS = new Set([
  '*',
  'connect.manage',
  'connect.inbox.read',
  'connect.inbox.manage',
]);

const MANAGE_GRANTS = new Set([
  '*',
  'connect.manage',
  'connect.inbox.manage',
]);

function normalizedGrants(context: CanonicalCoreContext): Set<string> {
  return new Set(
    [...context.permissions, ...context.capabilities]
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  );
}

function hasAny(grants: Set<string>, allowed: Set<string>): boolean {
  for (const grant of allowed) {
    if (grants.has(grant)) return true;
  }
  return false;
}

/**
 * Deterministic Inbox authorization over Hub-resolved context only.
 *
 * No browser-provided role, capability, uid or tenant is accepted here.
 * Hub remains the authority for globalAccess, organizationRole,
 * permissions and capabilities.
 */
export function evaluateConnectInboxAuthority(
  context: CanonicalCoreContext,
  action: ConnectInboxAuthorityAction,
): ConnectInboxAuthorityDecision {
  if (context.globalAccess === true) {
    return { allowed: true, source: 'global_access' };
  }

  const organizationRole = context.organizationRole?.trim().toLowerCase() ?? '';
  if (organizationRole === 'owner' || organizationRole === 'admin') {
    return { allowed: true, source: 'organization_role' };
  }

  const grants = normalizedGrants(context);
  const explicit = action === 'read'
    ? hasAny(grants, READ_GRANTS)
    : hasAny(grants, MANAGE_GRANTS);

  if (explicit) {
    return { allowed: true, source: 'explicit_grant' };
  }

  return {
    allowed: false,
    reason: action === 'read' ? 'INBOX_READ_REQUIRED' : 'INBOX_MANAGE_REQUIRED',
  };
}

/** Queue permissions restrict existing Inbox authority, never grant it.
 * No queue grants = legacy general access. Unknown queue grants fail closed.
 * Explicit all-queue/supervisor grants only come from canonical Hub context.
 */
export function canSuperviseInboxQueues(context:Pick<CanonicalCoreContext,'globalAccess'|'organizationRole'|'permissions'|'capabilities'>):boolean {
  return context.globalAccess===true||['owner','admin'].includes(context.organizationRole?.trim().toLowerCase()??'')||[...context.permissions,...context.capabilities].some(v=>v.trim().toLowerCase()==='connect.inbox.supervise');
}
export function inboxQueueScope(context:Pick<CanonicalCoreContext,'globalAccess'|'organizationRole'|'permissions'|'capabilities'>):ReadonlySet<string>|null {
  const grants=[...context.permissions,...context.capabilities].map(v=>v.trim().toLowerCase());
  if(context.globalAccess===true||['owner','admin'].includes(context.organizationRole?.trim().toLowerCase()??'')||grants.includes('connect.inbox.queue.all')||grants.includes('connect.inbox.supervise'))return null;
  const prefix='connect.inbox.queue.';
  const entries=grants.filter(v=>v.startsWith(prefix));
  if(!entries.length)return null;
  const allowed=new Set(['general','hub','musicscale','lumevia','nestfinance','nestlocal','nestjourney','nestaffiliate']);
  return new Set(entries.map(v=>v.slice(prefix.length)).filter(v=>allowed.has(v)));
}
export function inboxQueueAllowed(scope:ReadonlySet<string>|null,product:string|undefined):boolean{
  return scope===null||scope.has(product??'general');
}
export function canAccessInboxQueue(context:Pick<CanonicalCoreContext,'globalAccess'|'organizationRole'|'permissions'|'capabilities'>,thread:{organizationId:string;supportContext?:{product:string}}):boolean{
  return inboxQueueAllowed(inboxQueueScope(context),thread.supportContext?.product);
}
