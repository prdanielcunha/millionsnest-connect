import { AddressInfo } from 'node:net';
import { CanonicalContextProvider, ConnectCoreService, CoreAuditPort, MusicScaleReadToolPort } from '../core/runtime/connectCore';
import { createConnectServer } from '../server/createConnectServer';
import { InMemoryConnectThreadStore } from '../core/inbox/threadStore';
import { ConnectThreadCommandService } from '../core/inbox/threadService';

let passed = 0;
let total = 0;

function checkEqual(actual: unknown, expected: unknown, message: string) {
  total++;
  if (actual !== expected) {
    console.error(`❌ ${message} - Expected: ${String(expected)}, Actual: ${String(actual)}`);
    throw new Error(message);
  }
  passed++;
}

function createCore(): ConnectCoreService {
  const context: CanonicalContextProvider = {
    async resolve({ requestedOrganizationId }) {
      return {
        status: 'resolved',
        context: {
          actorUid: 'user-1',
          systemRole: null,
          globalAccess: false,
          organizationId: requestedOrganizationId || 'org-1',
          organizationRole: 'member',
          permissions: [],
          capabilities: [],
          appAccess: { musicscale: true },
        },
      };
    },
  };
  const tool: MusicScaleReadToolPort = {
    async getNextSchedule(input) {
      return {
        status: 'success',
        auditId: 'audit-ms-server',
        humanSummary: 'Sua próxima escala é amanhã.',
        data: { id: 'scale-1', organizationId: input.organizationId },
        deepLink: '/scales/scale-1',
      };
    },
  };
  const audit: CoreAuditPort = { async record() {} };
  return new ConnectCoreService(context, tool, audit);
}

async function withServer(run: (origin: string) => Promise<void>, env: Record<string, string> = {}) {
  const app = createConnectServer({
    core: createCore(),
    env: { CONNECT_RELEASE_SHA: 'test-release-sha', ...env },
  });
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address() as AddressInfo;
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

console.log('--- Running Connect Server Composition Tests ---');

// NestBalance scope flag is separate from the organizational flag.
{
  const app=createConnectServer({env:{CONNECT_NESTBALANCE_USAGE_READ_ENABLED:'true',MILLIONSNEST_HUB_ORIGIN:'https://www.millionsnest.com'},core:createCore(),logger:{info(){},warn(){},error(){}},fetchImpl:async(input,init)=>{
    const body=JSON.parse(String(init?.body));
    checkEqual(String(input),'https://www.millionsnest.com/api/ecosystem/connect/usage','same canonical Hub authority');
    checkEqual(body.appId,'nestbalance','NestBalance selector preserved');
    const count={granted:10,available:7,reserved:1,consumed:2,retired:0};
    const snapshot={schemaVersion:1,scope:{walletId:'wallet-'+body.holder.kind,actorRef:'actor',appId:'nestbalance'},asOfMs:Date.now()-100,validUntilMs:Date.now()+10000,meters:{messages:count,voiceReplies:count,sttSeconds:count,images:count,pdfPages:count}};
    return new Response(JSON.stringify({success:true,snapshot}),{status:200});
  }});
  const server=app.listen(0,'127.0.0.1');
  try{
    await new Promise<void>(resolve=>server.once('listening',resolve));
    const url='http://127.0.0.1:'+((server.address() as AddressInfo).port)+'/api/core/usage';
    const post=(body:unknown)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer synthetic-token'},body:JSON.stringify(body)});
    for(const kind of ['personal','household']){
      const response=await post({appId:'nestbalance',holder:{kind,ref:'synthetic-holder'}});
      checkEqual(response.status,200,'NestBalance enabled scope forwards');
      checkEqual((await response.json() as any).snapshot.scope.walletId,'wallet-'+kind,'exact Hub wallet preserved');
    }
    checkEqual((await post({appId:'nestjourney',holder:{kind:'organization',ref:'synthetic-org'}})).status,400,'NestBalance flag does not enable organization');
    checkEqual((await post({appId:'nestbalance',holder:{kind:'organization',ref:'synthetic-org'}})).status,400,'no organization substitution');
  }finally{await new Promise<void>(resolve=>server.close(()=>resolve()));}
}

// Gated organization usage proxy: real server routing, synthetic Hub only.
for(const mode of ['off','missing-origin','foreign-origin','ready'] as const){
  let calls=0;
  const env:Record<string,string>={};
  if(mode!=='off')env.CONNECT_ORGANIZATION_USAGE_READ_ENABLED='true';
  if(mode==='foreign-origin')env.MILLIONSNEST_HUB_ORIGIN='https://foreign.example';
  if(mode==='ready')env.MILLIONSNEST_HUB_ORIGIN='https://www.millionsnest.com';
  const app=createConnectServer({env,core:createCore(),logger:{info(){},warn(){},error(){}},fetchImpl:async(input,init)=>{
    calls++;
    checkEqual(String(input),'https://www.millionsnest.com/api/ecosystem/connect/usage','usage proxy fixed official Hub route');
    checkEqual(init?.redirect,'error','usage proxy rejects credential redirects');
    checkEqual(new Headers(init?.headers).get('authorization'),'Bearer synthetic-token','usage proxy forwards caller bearer');
    const selection=JSON.parse(String(init?.body));
    checkEqual(selection.holder.ref,'synthetic-org','usage proxy forwards exact selected holder');
    checkEqual(selection.appId,'nestjourney','usage proxy forwards exact app');
    if(calls===1)return new Response(JSON.stringify({success:false,code:'PRIVATE_UPSTREAM_DETAIL'}),{status:403});
    const count={granted:10,available:7,reserved:1,consumed:2,retired:0};
    const snapshot={schemaVersion:1,scope:{walletId:'synthetic-wallet',actorRef:'synthetic-actor',appId:calls===3?'nestfinance':'nestjourney'},asOfMs:Date.now()-100,validUntilMs:Date.now()+10000,meters:{messages:count,voiceReplies:count,sttSeconds:count,images:count,pdfPages:count}};
    if(calls===4)return Response.json({success:true,snapshot:{...snapshot,privateMetadata:'synthetic-private'}});
    if(calls===5)return Response.json({success:true,snapshot,privateMetadata:'synthetic-private'});
    if(calls===6)return Response.json({success:true,snapshot:{...snapshot,validUntilMs:snapshot.asOfMs+60001}});
    return new Response(JSON.stringify({success:true,snapshot}),{status:200});
  }});
  const server=app.listen(0,'127.0.0.1');
  try{
    await new Promise<void>(resolve=>server.once('listening',resolve));
    const url='http://127.0.0.1:'+((server.address() as AddressInfo).port)+'/api/core/usage';
    const valid={appId:'nestjourney',holder:{kind:'organization',ref:'synthetic-org'}};
    const request=(body:unknown,auth=true)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer synthetic-token'}:{})},body:JSON.stringify(body)});
    if(mode==='ready'){
      checkEqual((await request(valid,false)).status,401,'usage requires bearer');
      checkEqual((await request({...valid,walletId:'forged'})).status,400,'usage rejects client wallet claim');
      checkEqual((await request({appId:'nestbalance',holder:{kind:'household',ref:'other'}})).status,400,'organization-only proxy denies household');
      checkEqual((await request({appId:'lumevia',holder:{kind:'organization',ref:'synthetic-org'}})).status,400,'noncontract app cannot reach Hub usage proxy');
      checkEqual((await request({appId:'unknown',holder:{kind:'organization',ref:'synthetic-org'}})).status,400,'unknown app denied');
      const denied=await request(valid);
      checkEqual(denied.status,403,'Hub denial preserved');
      checkEqual((await denied.json() as any).code,'USAGE_ACCESS_DENIED','Hub private error not exposed');
      checkEqual(calls,1,'only valid authenticated selection reaches Hub');
      const ready=await request(valid);
      checkEqual(ready.status,200,'successful authenticated Hub balance forwarded');
      checkEqual((await ready.json() as any).snapshot.meters.messages.available,7,'exact Hub balance preserved');
      checkEqual((await request(valid)).status,503,'mismatched app response rejected');
      for(const label of ['extra snapshot metadata','extra envelope metadata','excessive snapshot lifetime']){
        const bad=await request(valid);
        checkEqual(bad.status,503,label+' rejected');
        checkEqual((await bad.json() as any).code,'USAGE_UNAVAILABLE','only generic error crosses proxy');
      }
      checkEqual(calls,6,'no automatic proxy retries');
    }else{
      checkEqual((await request(valid)).status,404,'usage route off or invalid origin');
      checkEqual(calls,0,'disabled usage never calls Hub');
    }
  }finally{await new Promise<void>(resolve=>server.close(()=>resolve()));}
}



for (const [env, expected, balanceExpected] of [[{}, 404, 404], [{ CONNECT_NESTFINANCE_PENDING_DOCUMENTS_ENABLED: 'true' }, 404, 404], [{ CONNECT_NESTFINANCE_PENDING_DOCUMENTS_ENABLED: 'true', MILLIONSNEST_HUB_ORIGIN: 'https://www.millionsnest.com' }, 401, 404], [{CONNECT_NESTFINANCE_CERTIFIED_BALANCE_ENABLED:'true',MILLIONSNEST_HUB_ORIGIN:'https://www.millionsnest.com'},404,404], [{CONNECT_NESTFINANCE_PENDING_DOCUMENTS_ENABLED:'true',CONNECT_NESTFINANCE_CERTIFIED_BALANCE_ENABLED:'true',MILLIONSNEST_HUB_ORIGIN:'https://www.millionsnest.com'},401,401]] as const) {
  const app = createConnectServer({ env, core: createCore(), logger: { info() {}, warn() {}, error() {} } });
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>(resolve => server.once('listening', resolve));
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    for (const path of ['entities', 'pending-documents', 'certified-balance']) {
      const response = await fetch(`${origin}/api/core/tools/nestfinance/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      // Missing Hub composition cannot be activated merely by setting a flag.
      checkEqual(response.status, path === 'certified-balance' ? balanceExpected : expected, 'Finance mounts only with Hub composition and always requires identity');
    }
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
}

await withServer(async origin => {
  const result = await (await fetch(`${origin}/api/health`)).json() as any;
  checkEqual(result.productRouting.requested, true, 'requested routing flag is reported accurately');
  checkEqual(result.productRouting.mounted, false, 'flag alone cannot claim a router without dependencies');
}, { CONNECT_PRODUCT_ROUTING_ENABLED: 'true' });

// Actual server composition, synthetic credentials, no domain/provider network requests.
for (const [change, expected] of [
  [{}, true],
  [{ CONNECT_PRODUCT_AGENT_SETTINGS_ENABLED: 'true', CONNECT_PRODUCT_AGENT_SETTINGS_PRIVATE_CONFIRMED: 'true' }, true],
  [{ CONNECT_PRODUCT_AGENT_SETTINGS_ENABLED: 'true', CONNECT_PRODUCT_AGENT_SETTINGS_PRIVATE_CONFIRMED: 'true', CONNECT_PRODUCT_AGENT_SETTINGS_EDITING_ENABLED: 'true' }, true],
  [{ CONNECT_PRODUCT_AGENT_SETTINGS_ENABLED: 'true' }, false],
  [{ CONNECT_PRODUCT_ROUTING_TTL_CONFIRMED: 'false' }, false],
  [{ CONNECT_PRODUCT_ROUTING_STORAGE_PRIVATE_CONFIRMED: 'false' }, false],
  [{ CONNECT_SUPPORT_ORIGIN_SECRET: 'short' }, false],
  [{ CONNECT_PRODUCT_SUPPORT_OWNERS_JSON: '[]' }, false],
] as Array<[Record<string, string>, boolean]>) {
  const configErrors: unknown[] = [];
  const app = createConnectServer({ core: createCore(), logger: { info() {}, warn(code, details) { configErrors.push([code, details]); }, error(code, details) { configErrors.push([code, details]); } },
    env: { MILLIONSNEST_HUB_ORIGIN: 'https://www.millionsnest.com', CONNECT_PUBLIC_ORIGIN: 'https://connect.millionsnest.com',
      CONNECT_FIREBASE_API_KEY: 'synthetic-public-key', CONNECT_INBOX_DURABLE_ENABLED: 'true', CONNECT_INBOX_MESSAGE_CONTENT_ENABLED: 'true',
      CONNECT_WHATSAPP_ASSIST_ENABLED: 'true', CONNECT_WHATSAPP_INGESTION_ENABLED: 'true', CONNECT_INBOX_HUMAN_REPLY_ENABLED: 'true',
      CONNECT_WHATSAPP_PROVIDER_DISPATCH_ENABLED: 'true', CONNECT_WHATSAPP_REPLY_POLICY_ACK: 'CONNECT_WHATSAPP_REPLY_POLICY_READY',
      CONNECT_WHATSAPP_ACCESS_TOKEN: 'synthetic-meta-token', CONNECT_WHATSAPP_GRAPH_API_VERSION: 'v25.0',
      CONNECT_WHATSAPP_APP_SECRET: 'synthetic-meta-root-secret-at-least-32-characters',
      CONNECT_WHATSAPP_CONNECTIONS_JSON: JSON.stringify([{ organizationId: 'synthetic-support-org', phoneNumberId: 'synthetic-phone', connectionRef: 'synthetic-official', enabled: true }]),
      CONNECT_PRODUCT_ROUTING_ENABLED: 'true', CONNECT_PRODUCT_ROUTING_TTL_CONFIRMED: 'true', CONNECT_PRODUCT_ROUTING_STORAGE_PRIVATE_CONFIRMED: 'true',
      CONNECT_SUPPORT_ORIGIN_SECRET: 'synthetic-origin-secret-at-least-32-characters', ...change },
    fetchImpl: async () => { throw new Error('UNEXPECTED_EXTERNAL_CALL'); },
  });
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>(resolve => server.once('listening', resolve));
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const result = await (await fetch(`${origin}/api/health`)).json() as any;
    checkEqual(result.productRouting.requested, true, 'composed runtime records activation intent');
    if (expected && !result.productRouting.mounted) console.error('SYNTHETIC_CONFIGURATION_FAILURE', configErrors);
    checkEqual(result.productRouting.mounted, expected, 'mounted readiness reflects real server prerequisites');
    const profileResponse = await fetch(`${origin}/api/core/agents/product-profiles?organizationId=synthetic-org`);
    checkEqual(profileResponse.status, expected ? 401 : 404, 'profiles API mounts only with valid router configuration and requires identity');
    const updateResponse = await fetch(`${origin}/api/core/agents/product-profiles/musicscale?organizationId=synthetic-org`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    checkEqual(updateResponse.status, expected && change.CONNECT_PRODUCT_AGENT_SETTINGS_ENABLED === 'true' && change.CONNECT_PRODUCT_AGENT_SETTINGS_EDITING_ENABLED === 'true' ? 401 : 404, 'settings API is default off, privately stored, editing gated and requires canonical identity');
    for (const forbidden of ['synthetic-meta-token', 'synthetic-support-org', 'synthetic-phone', 'synthetic-origin-secret']) {
      checkEqual(JSON.stringify(result).includes(forbidden), false, 'readiness never reveals credentials or tenant/number configuration');
    }
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
}

await withServer(async (origin) => {
  const health = await fetch(`${origin}/api/health`);
  const healthPayload = await health.json() as any;
  checkEqual(health.status, 200, 'health endpoint is reachable');
  checkEqual(healthPayload.service, 'millionsnest-connect-core', 'health identifies Core service');
  checkEqual(healthPayload.releaseSha, 'test-release-sha', 'health exposes immutable release sha when configured');
  checkEqual(healthPayload.productRouting.requested, false, 'routing stays opt-in');
  checkEqual(healthPayload.productRouting.mounted, false, 'health cannot claim a missing router is mounted');
  checkEqual(health.headers.get('cache-control'), 'no-store', 'health is not cacheable');

  const disabledStorageProbe = await fetch(`${origin}/api/health/storage-readiness`);
  const disabledStorageProbePayload = await disabledStorageProbe.json() as any;
  checkEqual(disabledStorageProbe.status, 404, 'storage readiness probe is disabled by default');
  checkEqual(
    disabledStorageProbePayload.code,
    'STORAGE_READINESS_PROBE_DISABLED',
    'disabled storage readiness probe is explicit',
  );

  const unauthorized = await fetch(`${origin}/api/core/message`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'Qual é minha próxima escala?' }),
  });
  const unauthorizedPayload = await unauthorized.json() as any;
  checkEqual(unauthorized.status, 401, 'Core endpoint requires bearer authentication');
  checkEqual(unauthorizedPayload.code, 'AUTH_REQUIRED', 'Core endpoint exposes safe auth requirement');

  const response = await fetch(`${origin}/api/core/message`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer user-token',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: 'Qual é minha próxima escala?',
      requestedOrganizationId: 'org-1',
      locale: 'pt-BR',
      conversationId: 'inapp-1',
    }),
  });
  const payload = await response.json() as any;
  checkEqual(response.status, 200, 'authorized Core endpoint request succeeds');
  checkEqual(payload.status, 'success', 'server returns Core result');
  checkEqual(payload.auditId, 'audit-ms-server', 'server preserves downstream audit id');
  checkEqual(payload.data.organizationId, 'org-1', 'server preserves canonical tenant');
});

{
  const app = createConnectServer({ env: {} });
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address() as AddressInfo;
    const response = await fetch(`http://127.0.0.1:${address.port}/api/core/message`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer user-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: 'Qual é minha próxima escala?' }),
    });
    const payload = await response.json() as any;
    checkEqual(response.status, 503, 'missing server origins fail closed');
    checkEqual(payload.code, 'CORE_CONFIGURATION_MISSING', 'configuration failure is explicit and safe');

    const outbound = await fetch(`http://127.0.0.1:${address.port}/api/core/outbound/validate`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer user-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requestId: 'req-1',
        organizationId: 'org-1',
        sourceApp: 'nestlocal',
      }),
    });
    const outboundPayload = await outbound.json() as any;
    checkEqual(outbound.status, 503, 'outbound validation boundary fails closed without Hub configuration');
    checkEqual(outboundPayload.code, 'CORE_CONFIGURATION_MISSING', 'outbound configuration failure is explicit');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

{
  const app = createConnectServer({
    env: {
      CONNECT_STORAGE_READINESS_PROBE_ENABLED: 'true',
      FIREBASE_PROJECT_ID: 'millionsnest',
    },
    fetchImpl: async (input) => String(input).includes('metadata.google.internal')
      ? {
          ok: true,
          status: 200,
          async json() {
            return { access_token: 'runtime-test-token' };
          },
        } as Response
      : {
          ok: true,
          status: 200,
          async json() {
            return {
              permissions: [
                'datastore.entities.get',
                'datastore.entities.list',
                'datastore.entities.create',
                'datastore.entities.update',
              ],
            };
          },
        } as Response,
  });
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address() as AddressInfo;
    const response = await fetch(
      `http://127.0.0.1:${address.port}/api/health/storage-readiness`,
    );
    const payload = await response.json() as any;
    checkEqual(response.status, 200, 'enabled storage readiness probe is reachable');
    checkEqual(
      payload.storageReadiness,
      'read_write_confirmed',
      'storage readiness endpoint reports runtime effective state',
    );
    checkEqual(
      JSON.stringify(payload).includes('runtime-test-token'),
      false,
      'storage readiness endpoint never exposes runtime access token',
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

{
  const app = createConnectServer({
    env: {
      CONNECT_INBOX_DURABLE_ENABLED: 'false',
    },
  });
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address() as AddressInfo;
    const response = await fetch(
      `http://127.0.0.1:${address.port}/api/core/inbox/threads/thread-1?organizationId=org-1`,
      {
        headers: { Authorization: 'Bearer user-token' },
      },
    );
    const payload = await response.json() as any;
    checkEqual(response.status, 404, 'durable Inbox route is dark by default');
    checkEqual(
      payload.code,
      'INBOX_DURABLE_DISABLED',
      'disabled durable Inbox has explicit code',
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

{
  const store = new InMemoryConnectThreadStore();
  const commands = new ConnectThreadCommandService(
    store,
    () => new Date('2026-09-19T00:00:00.000Z'),
  );
  await commands.open({
    requestId: 'server-seed',
    organizationId: 'org-1',
    conversationId: 'thread-1',
    evidenceRef: 'provider-conversation:server-seed',
    channel: 'whatsapp',
  });

  const inboxContextProvider: CanonicalContextProvider = {
    async resolve() {
      return {
        status: 'resolved',
        context: {
          actorUid: 'owner-1',
          systemRole: null,
          globalAccess: false,
          organizationId: 'org-1',
          organizationRole: 'owner',
          permissions: [],
          capabilities: [],
          appAccess: { musicscale: false },
        },
      };
    },
  };

  const app = createConnectServer({
    env: {
      CONNECT_INBOX_DURABLE_ENABLED: 'true',
    },
    inboxContextProvider,
    inboxStore: store,
    inboxStorageReadinessProbe: async () => ({
      state: 'denied_or_missing',
      permissions: {
        read: false,
        list: false,
        create: false,
        update: false,
      },
      source: 'runtime_metadata',
    }),
  });
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address() as AddressInfo;
    const response = await fetch(
      `http://127.0.0.1:${address.port}/api/core/inbox/threads/thread-1?organizationId=org-1`,
      {
        headers: { Authorization: 'Bearer user-token' },
      },
    );
    const payload = await response.json() as any;
    checkEqual(
      response.status,
      503,
      'durable Inbox fails closed while runtime IAM is missing',
    );
    checkEqual(
      payload.code,
      'INBOX_STORAGE_NOT_READY',
      'missing runtime IAM has explicit storage gate code',
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

{
  const store = new InMemoryConnectThreadStore();
  const commands = new ConnectThreadCommandService(
    store,
    () => new Date('2026-09-19T00:00:00.000Z'),
  );
  await commands.open({
    requestId: 'server-ready-seed',
    organizationId: 'org-1',
    conversationId: 'thread-ready',
    evidenceRef: 'provider-conversation:server-ready-seed',
    channel: 'whatsapp',
  });

  let readinessCalls = 0;
  const inboxContextProvider: CanonicalContextProvider = {
    async resolve({ requestedOrganizationId }) {
      return {
        status: 'resolved',
        context: {
          actorUid: 'owner-1',
          systemRole: null,
          globalAccess: false,
          organizationId: requestedOrganizationId || 'org-1',
          organizationRole: 'owner',
          permissions: [],
          capabilities: [],
          appAccess: { musicscale: false },
        },
      };
    },
  };

  const app = createConnectServer({
    env: {
      CONNECT_INBOX_DURABLE_ENABLED: 'true',
    },
    inboxContextProvider,
    inboxStore: store,
    inboxStorageReadinessProbe: async () => {
      readinessCalls++;
      return {
        state: 'read_write_confirmed',
        permissions: {
          read: true,
          list: true,
          create: true,
          update: true,
        },
        source: 'runtime_metadata',
      };
    },
  });
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address() as AddressInfo;
    const origin = `http://127.0.0.1:${address.port}`;

    const read = await fetch(
      `${origin}/api/core/inbox/threads/thread-ready?organizationId=org-1`,
      {
        headers: { Authorization: 'Bearer user-token' },
      },
    );
    const readPayload = await read.json() as any;
    checkEqual(read.status, 200, 'ready durable Inbox read route is mounted');
    checkEqual(
      readPayload.thread.conversationId,
      'thread-ready',
      'mounted Inbox read stays tenant/thread scoped',
    );

    const resolve = await fetch(
      `${origin}/api/core/inbox/threads/thread-ready/actions`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer user-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          organizationId: 'org-1',
          action: 'resolve',
          requestId: 'server-resolve-1',
          evidenceRef: 'connect-request:server-resolve-1',
        }),
      },
    );
    const resolvePayload = await resolve.json() as any;
    checkEqual(resolve.status, 200, 'ready durable Inbox command route is mounted');
    checkEqual(
      resolvePayload.thread.status,
      'resolved',
      'mounted command persists canonical thread transition',
    );
    checkEqual(
      readinessCalls,
      1,
      'readiness proof is cached across adjacent Inbox requests',
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

console.log(`✅ Passed ${passed} / ${total} tests.`);
