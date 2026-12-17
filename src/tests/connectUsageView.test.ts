import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { projectUsageView,usageMeters,type UsageSnapshot } from '../core/client/connectUsageViewModel';
import { MyConnectUsageCard } from '../features/commercial/MyConnectUsageCard';
const scope={walletId:'synthetic-wallet',actorRef:'synthetic-actor',appId:'nestbalance'};
const count={granted:300,available:186,consumed:100,reserved:10,retired:4};
const snapshot:UsageSnapshot={schemaVersion:1,scope,asOfMs:1500,validUntilMs:1900,meters:{messages:count,voiceReplies:{granted:60,available:42,consumed:18,reserved:0,retired:0},sttSeconds:{granted:3600,available:2280,consumed:1320,reserved:0,retired:0},images:{granted:0,available:0,consumed:0,reserved:0,retired:0},pdfPages:{granted:0,available:0,consumed:0,reserved:0,retired:0}}};
// Same candidate v1 fixture as Hub scripts/test_connect_usage_snapshot.ts.
const ready=projectUsageView(JSON.parse(JSON.stringify(snapshot)),scope,1500);
assert.equal(ready.kind,'ready');
if(ready.kind!=='ready')throw Error('not ready');
assert.equal(ready.meters[0].availablePercent,62);
assert.deepEqual(ready.meters.map(m=>m.id),[...usageMeters]);
const render=(view:typeof ready|{kind:'unavailable'},language:'pt-BR'|'en-US'|'es-ES'='pt-BR',loading=false)=>renderToStaticMarkup(React.createElement(MyConnectUsageCard,{view,language,loading,onRefresh:()=>{}}));
const html=render(ready);
assert.match(html,/Meu Connect/);assert.match(html,/186/);assert.match(html,/aria-valuenow="62"/);assert.match(html,/Reservados|reservados/);
assert.ok(!html.includes(scope.walletId)&&!html.includes(scope.actorRef));
assert.match(render(ready,'en-US'),/My Connect/);
assert.match(render(ready,'es-ES'),/Mi Connect/);
assert.ok(!render(ready,'pt-BR',true).includes('186'));
assert.ok(!render({kind:'unavailable'}).includes('186'));
for(const k of Object.keys(scope) as Array<keyof typeof scope>)assert.equal(projectUsageView(snapshot,{...scope,[k]:'other'},1500).kind,'unavailable');
assert.equal(projectUsageView(snapshot,scope,1900).kind,'unavailable');
assert.equal(projectUsageView(snapshot,scope,999).kind,'unavailable');
assert.equal(projectUsageView({...snapshot,meters:{...snapshot.meters,messages:{...count,available:187}}},scope,1500).kind,'unavailable');
assert.equal(projectUsageView({...snapshot,meters:{...snapshot.meters,messages:{...count,available:-1}}},scope,1500).kind,'unavailable');
assert.equal(projectUsageView(null,scope,1500).kind,'unavailable');
assert.equal(projectUsageView({...snapshot,asOfMs:8_640_000_000_000_001,validUntilMs:8_640_000_000_000_003},scope,8_640_000_000_000_002).kind,'unavailable');
console.log('My Connect usage view: scope, expiry, conservation, localized render and stale-state hiding passed.');

const reportUsage={granted:8,available:5,reserved:1,consumed:2,retired:0};
const withReports=projectUsageView({...snapshot,reportUsage},scope,1500);
assert.equal(withReports.kind,'ready');
if(withReports.kind!=='ready')throw Error('reports not ready');
assert.deepEqual(withReports.meters.at(-1),{id:'reports',...reportUsage,availablePercent:62});
assert.match(render(withReports),/Relatórios/);
assert.match(render(withReports,'en-US'),/Reports/);
assert.match(render(withReports,'es-ES'),/Informes/);
assert.ok(!render(ready).includes('Relatórios'),'legacy has no granted report quota');
for(const report of [{...reportUsage,available:6},{...reportUsage,available:-1},null,undefined])assert.equal(projectUsageView({...snapshot,reportUsage:report as any},scope,1500).kind,'unavailable');
console.log('Report quota additive contract: legacy, conservation and localized rendering passed.');

// A strict Hub wire projection must never expose accidental extra metadata or stale grants.
for(const invalid of [
 {...snapshot,privateMetadata:'must-not-pass'},
 {...snapshot,scope:{...scope,privateGrant:'must-not-pass'}},
 {...snapshot,meters:{...snapshot.meters,unexpected:count}},
 {...snapshot,meters:{...snapshot.meters,messages:{...count,privateReceipt:'must-not-pass'}}},
 {...snapshot,validUntilMs:snapshot.asOfMs+60001},
])assert.equal(projectUsageView(invalid as UsageSnapshot,scope,1500).kind,'unavailable');
assert.equal(projectUsageView({...snapshot,validUntilMs:snapshot.asOfMs+60000},scope,1500).kind,'ready');
