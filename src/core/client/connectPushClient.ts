import { freshConnectToken, type LiveConnectSession } from './liveConnectSession';

export type InboxUnreadMarkers = Record<string, { eventId: string; evidenceRef: string }>;
export type PushDeviceStatus = { publicKey: string; devices: PushDeviceView[]; deliveryMode?: 'test' | 'live'; operatorEligible?: boolean };
export type PushDeviceView = { id: string; enabled: boolean; expiresAt: string; quietStart: number; quietEnd: number; timeZone: string };
/** A retained browser subscription alone is not evidence of usable push. */
export function pushDeviceActions(input:{registered:boolean;needsRepair:boolean;permission:NotificationPermission|'unsupported';operatorEligible:boolean;scheduleChanged:boolean;busy:boolean}){
  const active=input.registered&&!input.needsRepair&&input.permission==='granted'&&input.operatorEligible;
  const canEnable=!input.busy&&input.operatorEligible&&(input.permission==='default'||input.permission==='granted')&&(!active||input.scheduleChanged);
  return {active,canEnable,canTest:active&&!input.busy};
}
let pushSessionEpoch = 0;
export function pushSupported(): boolean {
  return typeof window !== 'undefined' && typeof navigator !== 'undefined' && window.isSecureContext && 'serviceWorker' in navigator &&
    'PushManager' in window && 'Notification' in window;
}
export function pushNeedsHomeScreen(): boolean {
  if(typeof navigator==='undefined'||typeof window==='undefined')return false;
  return (/iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) && !window.matchMedia('(display-mode: standalone)').matches &&
    !(navigator as Navigator & { standalone?: boolean }).standalone;
}
export function readInboxPushLink(href: string): { organizationId: string; conversationId: string } | null {
  const url = new URL(href);
  const organizationId = url.searchParams.get('organizationId'), conversationId = url.searchParams.get('conversationId');
  if (url.pathname !== '/inbox' || !organizationId || !conversationId ||
      [organizationId, conversationId].some(v => v.length > 180 || /[\\/\u0000-\u001f]/.test(v))) return null;
  return { organizationId, conversationId };
}
async function localDeviceId(endpoint: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([endpoint])));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function unsubscribeLocalPush(): Promise<void> {
  pushSessionEpoch++;
  if (!pushSupported()) return;
  const registration = await navigator.serviceWorker.getRegistration('/');
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription && !await subscription.unsubscribe()) throw new Error('PUSH_UNSUBSCRIBE_FAILED');
}
export class ConnectPushClient {
  constructor(private readonly session: LiveConnectSession) {}
  private async request(method: string, body?: unknown, id = '') {
    const query = method === 'GET' ? `?organizationId=${encodeURIComponent(this.session.expectedOrganizationId)}` : '';
    const response = await fetch(`/api/core/inbox/push${id ? '/' + encodeURIComponent(id) : ''}${query}`, {
      method, cache: 'no-store', headers: { Authorization: `Bearer ${await freshConnectToken(this.session)}`, 'Content-Type': 'application/json' },
      ...(method !== 'GET' ? { body: JSON.stringify({ organizationId: this.session.expectedOrganizationId, ...(body as object || {}) }) } : {}),
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      const code = payload?.code;
      throw new Error(typeof code === 'string' && /^[A-Z_]{3,64}$/.test(code) ? code
        : response.status === 404 ? 'PUSH_DISABLED' : response.status === 429 ? 'PUSH_TEST_RATE_LIMIT' : 'PUSH_REQUEST_FAILED');
    }
    return response.status === 204 ? null : response.json();
  }
  async unread(conversationIds: string[]): Promise<InboxUnreadMarkers> {
    return (await this.request('POST', { conversationIds: conversationIds.slice(0, 100) }, 'unread')).unread;
  }
  async markRead(conversationId: string, expectedEventId: string): Promise<void> {
    await this.request('POST', { conversationId, expectedEventId }, 'read');
  }
  async test(deviceId: string, locale: string): Promise<void> { await this.request('POST', { deviceId, locale }, 'test'); }
  async status(): Promise<PushDeviceStatus> { return this.request('GET'); }
  async thisDeviceId(): Promise<string | null> {
    if (!pushSupported()) return null;
    const registration = await navigator.serviceWorker.getRegistration('/');
    const subscription = await registration?.pushManager.getSubscription();
    return subscription ? localDeviceId(subscription.endpoint) : null;
  }
  async inspectDevice():Promise<{id:string|null;permission:NotificationPermission|'unsupported';hasSubscription:boolean}>{
    if(!pushSupported())return {id:null,permission:'unsupported',hasSubscription:false};
    const registration=await navigator.serviceWorker.getRegistration('/');
    const subscription=await registration?.pushManager.getSubscription();
    return {id:subscription?await localDeviceId(subscription.endpoint):null,permission:Notification.permission,hasSubscription:!!subscription};
  }
  async renew(device: PushDeviceView): Promise<boolean> {
    if (!pushSupported() || Notification.permission !== 'granted' || !device.enabled ||
        Date.parse(device.expiresAt) - Date.now() > 7 * 86400000) return false;
    const epoch = pushSessionEpoch;
    const registration = await navigator.serviceWorker.getRegistration('/');
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription || await localDeviceId(subscription.endpoint) !== device.id || epoch !== pushSessionEpoch) return false;
    await this.request('POST', { deviceId: device.id, subscription: subscription.toJSON() }, 'renew');
    return epoch===pushSessionEpoch;
  }
  /** Call only from a click, with key preloaded; permission request precedes all awaited work. */
  async enable(publicKey: string, quietStart: number, quietEnd: number, replaceSubscription = false): Promise<void> {
    const epoch = pushSessionEpoch;
    if (!pushSupported()) throw new Error('PUSH_UNSUPPORTED');
    if (pushNeedsHomeScreen()) throw new Error('PUSH_HOME_SCREEN_REQUIRED');
    const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('PUSH_PERMISSION_DENIED');
    const registration = await navigator.serviceWorker.register('/connect-push-sw.js', { scope: '/', updateViaCache: 'none' });
    // A stale/installing worker must not leave the activation button spinning forever.
    let timer:ReturnType<typeof setTimeout>|undefined;
    try{await Promise.race([navigator.serviceWorker.ready,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('PUSH_WORKER_NOT_READY')),12000);})]);}
    finally{if(timer!==undefined)clearTimeout(timer);}
    if (epoch !== pushSessionEpoch) throw new Error('PUSH_SESSION_CHANGED');
    let subscription = await registration.pushManager.getSubscription();
    const normalized=publicKey.replace(/-/g,'+').replace(/_/g,'/');
    const bytes=Uint8Array.from(atob(normalized.padEnd(Math.ceil(normalized.length/4)*4,'=')),c=>c.charCodeAt(0));
    if (subscription) {
      const previous = subscription.options.applicationServerKey;
      if (replaceSubscription || previous && (new Uint8Array(previous).length !== bytes.length || new Uint8Array(previous).some((b, i) => b !== bytes[i]))) {
        if (!await subscription.unsubscribe()) throw new Error('PUSH_UNSUBSCRIBE_FAILED');
        subscription = null;
      }
    }
    subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
    try {
      if (epoch !== pushSessionEpoch) throw new Error('PUSH_SESSION_CHANGED');
      await this.request('POST', { subscription: subscription.toJSON(), enabled: true, quietStart, quietEnd,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      if (epoch !== pushSessionEpoch) throw new Error('PUSH_SESSION_CHANGED');
    } catch (error) {
      // An orphan subscription must never keep notifying after failed registration/tenant switch.
      await subscription.unsubscribe();
      throw error;
    }
  }
  async revoke(id: string): Promise<void> {
    if (pushSupported()) {
      const registration = await navigator.serviceWorker.getRegistration('/');
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        if (await localDeviceId(subscription.endpoint) === id) await unsubscribeLocalPush();
      }
    }
    await this.request('DELETE', {}, id);
  }
  async disableThisDevice(): Promise<void> {
    if (!pushSupported()) return;
    const registration = await navigator.serviceWorker.getRegistration('/');
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    const id = await localDeviceId(subscription.endpoint);
    await unsubscribeLocalPush();
    await this.revoke(id);
  }
}
