import { bootstrapLiveConnectSession, freshConnectToken } from '../core/client/liveConnectSession';
import { buildHubConnectLaunchUrl, shouldRedirectToHubConnectLaunch } from '../core/client/connectLaunchBridge';

let passed = 0;
let total = 0;
function equal(actual: unknown, expected: unknown, message: string) {
  total++;
  if (actual !== expected) throw new Error(`${message}: expected ${String(expected)}, got ${String(actual)}`);
  passed++;
}
function ok(value: unknown, message: string) {
  total++;
  if (!value) throw new Error(message);
  passed++;
}

const now = 1_700_000_000_000;
const handoff = {
  appId: 'connect',
  protocolVersion: '1.0.0',
  orgId: 'org-1',
  userId: 'user-1',
  customToken: 'custom-token',
  expiresAt: now + 300_000,
  supportMode: false,
};
const encoded = Buffer.from(JSON.stringify(handoff), 'utf8').toString('base64');

console.log('--- Running Live Connect Session Tests ---');

{
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  let replacedUrl = '';
  const fetchFn = (async (input: any, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });

    if (url.startsWith('https://identitytoolkit.googleapis.com/')) {
      const request = JSON.parse(String(init?.body || '{}'));
      equal(request.token, 'custom-token', 'custom token is exchanged, not used as Core bearer');
      return new Response(JSON.stringify({ idToken: 'firebase-id-token', localId: 'user-1' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.startsWith('/api/core/session')) {
      equal((init?.headers as any)?.Authorization, 'Bearer firebase-id-token', 'canonical session uses exchanged ID token');
      return new Response(JSON.stringify({
        success: true,
        protocolVersion: '1.0.0',
        user: { uid: 'user-1', displayName: 'Daniel', systemRole: 'user', capabilities: [] },
        activeOrganizationId: 'org-1',
        activeOrganization: {
          id: 'org-1',
          name: 'OBPC',
          slug: 'obpc',
          organizationRole: 'owner',
          permissions: ['scales.read'],
          capabilities: [],
        },
        appAccess: { musicscale: { accessible: true } },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }

    if (url === '/api/core/message') {
      equal((init?.headers as any)?.Authorization, 'Bearer firebase-id-token', 'Core message uses Firebase ID token');
      const body = JSON.parse(String(init?.body || '{}'));
      equal(body.requestedOrganizationId, 'org-1', 'Core message is pinned to canonical handoff organization');
      return new Response(JSON.stringify({
        status: 'success',
        humanSummary: 'Sua próxima escala é amanhã.',
        auditId: 'audit-1',
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }

    throw new Error(`unexpected fetch ${url}`);
  }) as typeof fetch;

  const session = await bootstrapLiveConnectSession({
    locationHref: `https://connect.example/start?ecosystem_ctx=${encodeURIComponent(encoded)}`,
    replaceUrl: (url) => { replacedUrl = url; },
    fetchFn,
    now: () => now,
    configuredApiKey: 'public-api-key',
  });

  ok(!replacedUrl.includes('ecosystem_ctx'), 'credential-bearing handoff is removed from browser history immediately');
  equal(session.expectedOrganizationId, 'org-1', 'live session is tenant bound');
  equal(session.context.activeOrganization.id, 'org-1', 'UI context comes from canonical session');
  equal(session.context.user.uid, 'user-1', 'canonical identity matches handoff identity');

  const result = await session.sendMessage('Qual é minha próxima escala?', 'conversation-1', 'pt-BR');
  equal(result.status, 'success', 'live Core response succeeds');
  equal(result.auditId, 'audit-1', 'downstream audit id reaches UI safely');
  ok(calls.every((call) => !String(call.init?.body || '').includes('firebase-id-token')), 'ID token is never copied into JSON bodies');
}

{
  const noLocalIdFetch = (async (input: any) => {
    const url = String(input);
    if (url.startsWith('https://identitytoolkit.googleapis.com/')) {
      return new Response(JSON.stringify({ idToken: 'firebase-id-token' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.startsWith('/api/core/session')) {
      return new Response(JSON.stringify({
        success: true,
        protocolVersion: '1.0.0',
        user: { uid: 'user-1', displayName: 'Daniel', systemRole: 'ceo', capabilities: [] },
        activeOrganizationId: 'org-1',
        activeOrganization: {
          id: 'org-1',
          name: 'Família OBPC',
          slug: 'familia-obpc',
          organizationRole: 'owner',
          permissions: [],
          capabilities: [],
        },
        appAccess: { musicscale: { accessible: true } },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    throw new Error(`unexpected fetch ${url}`);
  }) as typeof fetch;

  const session = await bootstrapLiveConnectSession({
    locationHref: `https://connect.example/start?ecosystem_ctx=${encodeURIComponent(encoded)}`,
    replaceUrl: () => {},
    fetchFn: noLocalIdFetch,
    now: () => now,
    configuredApiKey: 'public-api-key',
  });
  equal(session.context.user.uid, 'user-1', 'missing localId is accepted only after canonical Hub uid verification succeeds');
  equal(session.context.activeOrganization.name, 'Família OBPC', 'canonical tenant remains authoritative when localId is omitted');
}

{
  const wrongLocalIdFetch = (async (input: any) => {
    const url = String(input);
    if (url.startsWith('https://identitytoolkit.googleapis.com/')) {
      return new Response(JSON.stringify({ idToken: 'firebase-id-token', localId: 'other-user' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    throw new Error(`unexpected fetch ${url}`);
  }) as typeof fetch;

  let code = '';
  try {
    await bootstrapLiveConnectSession({
      locationHref: `https://connect.example/start?ecosystem_ctx=${encodeURIComponent(encoded)}`,
      replaceUrl: () => {},
      fetchFn: wrongLocalIdFetch,
      now: () => now,
      configuredApiKey: 'public-api-key',
    });
  } catch (error) {
    code = error instanceof Error ? error.message : '';
  }
  equal(code, 'HANDOFF_IDENTITY_MISMATCH', 'an explicit conflicting localId still fails closed');
}

{
  let code = '';
  try {
    await bootstrapLiveConnectSession({
      locationHref: 'https://connect.example/start',
      replaceUrl: () => {},
      fetchFn: (async () => { throw new Error('must not fetch'); }) as any,
      now: () => now,
      configuredApiKey: 'public-api-key',
      restoreDirectIdentity: async () => null,
    });
  } catch (error) {
    code = error instanceof Error ? error.message : '';
  }
  equal(code, 'DIRECT_LOGIN_REQUIRED', 'direct access asks for native login when no Firebase identity is restored');
}

{
  const sessionCalls: string[] = [];
  const directFetch = (async (input: any) => {
    const url = String(input);
    sessionCalls.push(url);
    const selected = url.includes('organizationId=org-2') ? 'org-2' : 'org-1';
    return new Response(JSON.stringify({
      success: true,
      protocolVersion: '1.0.0',
      user: { uid: 'direct-user', displayName: 'Direct User', systemRole: 'user', capabilities: [] },
      activeOrganizationId: selected,
      activeOrganization: {
        id: selected,
        name: selected === 'org-1' ? 'Organization One' : 'Organization Two',
        slug: selected,
        organizationRole: 'admin',
        permissions: [],
        capabilities: [],
      },
      organizations: [
        { id: 'org-1', name: 'Organization One', slug: 'org-1', organizationRole: 'admin', permissions: [], capabilities: [] },
        { id: 'org-2', name: 'Organization Two', slug: 'org-2', organizationRole: 'owner', permissions: [], capabilities: [] },
      ],
      appAccess: { musicscale: { accessible: true } },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;

  const directSession = await bootstrapLiveConnectSession({
    locationHref: 'https://connect.example/start',
    replaceUrl: () => {},
    fetchFn: directFetch,
    now: () => now,
    configuredApiKey: 'public-api-key',
    restoreDirectIdentity: async () => ({ uid: 'direct-user', idToken: 'direct-id-token' }),
  });

  equal(directSession.entrySource, 'direct', 'standalone Connect uses the direct Firebase identity path');
  equal(directSession.organizationSelectionRequired, true, 'first direct entry asks the user to choose when multiple organizations are eligible');
  equal(directSession.context.availableOrganizations.length, 2, 'canonical Hub organization set reaches the direct chooser');

  const selectedSession = await directSession.selectOrganization('org-2');
  equal(selectedSession.expectedOrganizationId, 'org-2', 'chosen organization is revalidated and becomes the live tenant');
  equal(selectedSession.organizationSelectionRequired, false, 'organization chooser closes after canonical selection');
  ok(sessionCalls.some((url) => url.includes('organizationId=org-2')), 'organization choice is revalidated through the canonical session endpoint');
}

{
  const wrongTenantFetch = (async (input: any) => {
    const url = String(input);
    if (url.startsWith('https://identitytoolkit.googleapis.com/')) {
      return new Response(JSON.stringify({ idToken: 'firebase-id-token', localId: 'user-1' }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({
      success: true,
      user: { uid: 'user-1' },
      activeOrganizationId: 'org-2',
      activeOrganization: { id: 'org-2' },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;

  let threw = false;
  try {
    await bootstrapLiveConnectSession({
      locationHref: `https://connect.example/start?ecosystem_ctx=${encodeURIComponent(encoded)}`,
      replaceUrl: () => {},
      fetchFn: wrongTenantFetch,
      now: () => now,
      configuredApiKey: 'public-api-key',
    });
  } catch (error) {
    threw = error instanceof Error && error.message === 'CANONICAL_CONTEXT_MISMATCH';
  }
  ok(threw, 'live bootstrap fails closed when canonical Hub tenant differs');
}

{
  const deniedSessionFetch = (async (input: any) => {
    const url = String(input);
    if (url.startsWith('https://identitytoolkit.googleapis.com/')) {
      return new Response(JSON.stringify({ idToken: 'firebase-id-token', localId: 'user-1' }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({
      success: false,
      code: 'ORGANIZATION_ACCESS_DENIED',
    }), { status: 403, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;

  let code = '';
  try {
    await bootstrapLiveConnectSession({
      locationHref: `https://connect.example/start?ecosystem_ctx=${encodeURIComponent(encoded)}`,
      replaceUrl: () => {},
      fetchFn: deniedSessionFetch,
      now: () => now,
      configuredApiKey: 'public-api-key',
    });
  } catch (error) {
    code = error instanceof Error ? error.message : '';
  }
  equal(code, 'ORGANIZATION_ACCESS_DENIED', 'safe canonical denial code survives to the bootstrap UI');
}

{
  const malformedHostingConfigFetch = (async (input: any) => {
    const url = String(input);
    if (url === '/__/firebase/init.json') {
      return new Response('<!doctype html><html></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      });
    }
    throw new Error(`unexpected fetch ${url}`);
  }) as typeof fetch;

  let code = '';
  try {
    await bootstrapLiveConnectSession({
      locationHref: `https://connect.example/start?ecosystem_ctx=${encodeURIComponent(encoded)}`,
      replaceUrl: () => {},
      fetchFn: malformedHostingConfigFetch,
      now: () => now,
      configuredApiKey: '',
    });
  } catch (error) {
    code = error instanceof Error ? error.message : '';
  }
  equal(code, 'FIREBASE_CONFIG_UNAVAILABLE', 'malformed Hosting config fails with a stable safe diagnostic');
}

equal(buildHubConnectLaunchUrl(), 'https://www.millionsnest.com/connect/launch', 'direct Connect boot uses canonical Hub launch bridge');
ok(shouldRedirectToHubConnectLaunch('HANDOFF_REQUIRED'), 'direct access without handoff redirects through Hub SSO');
ok(shouldRedirectToHubConnectLaunch('HANDOFF_EXPIRED'), 'expired handoff transparently revalidates through Hub');
ok(shouldRedirectToHubConnectLaunch('HANDOFF_INVALID'), 'invalid handoff is discarded and revalidated through Hub');
ok(!shouldRedirectToHubConnectLaunch('ORGANIZATION_ACCESS_DENIED'), 'authorization denial never becomes a redirect loop');

console.log(`✅ Passed ${passed} / ${total} tests.`);

{
  let currentUid='direct-user',token='first-token';
  const session=await bootstrapLiveConnectSession({
    locationHref:'https://connect.example/start',replaceUrl:()=>{},now:()=>now,configuredApiKey:'public-api-key',
    restoreDirectIdentity:async()=>({uid:currentUid,idToken:token}),
    fetchFn:(async()=>new Response(JSON.stringify({success:true,user:{uid:'direct-user'},activeOrganizationId:'org-1',activeOrganization:{id:'org-1'}}),{status:200})) as typeof fetch,
  });
  token='renewed-token';
  equal(await freshConnectToken(session),'renewed-token','direct requests use current identity, not bootstrap token');
  equal(session.idToken,'renewed-token','legacy readers see most recent token');
  currentUid='other-user';
  let rejected=false;try{await freshConnectToken(session,true);}catch(e){rejected=(e as Error).message==='IDENTITY_REQUIRED';}
  ok(rejected,'refresh refuses a changed principal');
}
{
  let clock=now,refreshes=0;
  const session=await bootstrapLiveConnectSession({
    locationHref:'https://connect.example/start?ecosystem_ctx='+encodeURIComponent(encoded),replaceUrl:()=>{},now:()=>clock,configuredApiKey:'public-api-key',
    fetchFn:(async(input:any)=>{
      const url=String(input);
      if(url.includes('identitytoolkit.googleapis.com'))return new Response(JSON.stringify({idToken:'first-token',refreshToken:'private-refresh',expiresIn:'3600',localId:'user-1'}),{status:200});
      if(url.includes('securetoken.googleapis.com')){refreshes++;return new Response(JSON.stringify({id_token:'new-token',refresh_token:'new-refresh',expires_in:'3600',user_id:'user-1'}),{status:200});}
      return new Response(JSON.stringify({success:true,user:{uid:'user-1'},activeOrganizationId:'org-1',activeOrganization:{id:'org-1'}}),{status:200});
    }) as typeof fetch,
  });
  clock+=3600000;
  const tokens=await Promise.all([freshConnectToken(session),freshConnectToken(session)]);
  equal(tokens.join(','),'new-token,new-token','handoff refresh returns current token to parallel calls');
  equal(refreshes,1,'parallel refresh is single flight');
}
