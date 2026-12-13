import { unsubscribeLocalPush } from './connectPushClient';
export type ConnectDirectIdentity = {
  uid: string;
  idToken: string;
};

type ConnectFirebaseAuthBridge = {
  restore(forceRefresh?: boolean): Promise<ConnectDirectIdentity | null>;
  signInGoogle(): Promise<void>;
  signOut(): Promise<void>;
  getAppCheckToken(): Promise<string>;
};

declare global {
  interface Window {
    ConnectFirebaseAuth?: ConnectFirebaseAuthBridge;
  }
}

async function bridge(timeoutMs = 12_000): Promise<ConnectFirebaseAuthBridge> {
  const startedAt = Date.now();
  while (!window.ConnectFirebaseAuth) {
    if (Date.now() - startedAt >= timeoutMs) throw new Error('FIREBASE_CONFIG_UNAVAILABLE');
    await new Promise((resolve) => window.setTimeout(resolve, 25));
  }
  return window.ConnectFirebaseAuth;
}

export async function restoreConnectDirectIdentity(forceRefresh = true): Promise<ConnectDirectIdentity | null> {
  return (await bridge()).restore(forceRefresh);
}

export async function startConnectGoogleSignIn(): Promise<void> {
  await (await bridge()).signInGoogle();
}

export async function signOutConnectDirectIdentity(): Promise<void> {
  await unsubscribeLocalPush();
  await (await bridge()).signOut();
}


export async function getConnectAppCheckToken(): Promise<string> {
  return (await bridge()).getAppCheckToken();
}
