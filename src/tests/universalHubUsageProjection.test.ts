import assert from 'node:assert/strict';
import { projectHubUsageCandidate } from '../core/runtime/universalHubUsageProjection';
import { projectUsageAlert } from '../core/runtime/universalUsageAlertShadow';
const inbound = [{kind:'audio' as const,seconds:60},{kind:'image' as const},{kind:'pdf' as const,pages:2}];
const outbound = [{kind:'audio' as const,ttsCharacters:42},{kind:'image_with_caption' as const}];
const wa = projectHubUsageCandidate({channel:'whatsapp',inbound,outbound});
assert.equal(wa.kind,'shadow_projection');
if (wa.kind !== 'shadow_projection') throw Error('projection unavailable');
assert.deepEqual(wa.packageDemand,{messages:2,voiceReplies:1,sttSeconds:60,images:1,pdfPages:2});
assert.deepEqual(wa.technicalDemand,{sttSeconds:60,images:1,pdfPages:2,ttsCharacters:42});
assert.equal(wa.dispatchAllowed,false);
const app = projectHubUsageCandidate({channel:'inapp',inbound,outbound});
if (app.kind !== 'shadow_projection') throw Error('projection unavailable');
assert.deepEqual(app.packageDemand,{messages:0,voiceReplies:0,sttSeconds:0,images:0,pdfPages:0});
assert.deepEqual(app.technicalDemand,wa.technicalDemand);
assert.equal(projectHubUsageCandidate({channel:'whatsapp',inbound:[{kind:'pdf',pages:0}],outbound:[]}).kind,'blocked');

const base={total:300,consumed:0,available:300,dailyUsage:[10,10,10],minCompleteDays:3,forecastDays:5 as const};
const check=(consumed:number,available=300-consumed)=>{
  const r=projectUsageAlert({...base,consumed,available});
  if(r.kind!=='shadow_alert')throw Error('alert unavailable');
  assert.equal(r.notificationAllowed,false);
  return r;
};
for(const [used,level] of [[149,0],[150,50],[239,50],[240,80],[284,80],[285,95],[300,100]]) assert.equal(check(used).level,level);
assert.equal(check(150).proactiveCandidate,false);
assert.equal(check(240).proactiveCandidate,true);
assert.equal(check(250).predictedDays,5);
assert.equal(check(250).forecastCandidate,true);
assert.equal(check(0,0).exhausted,false);
assert.equal(check(0,0).noAvailableUnits,true);
assert.equal(check(300).exhausted,true);
for(const dailyUsage of [[10],[0,0,0]]) {
  const r=projectUsageAlert({...base,dailyUsage});
  if(r.kind!=='shadow_alert')throw Error('alert unavailable');
  assert.equal(r.predictedDays,null);
}
for(const patch of [{total:0},{consumed:-1},{consumed:301},{available:301},{dailyUsage:[-1]},{minCompleteDays:1}]) assert.equal(projectUsageAlert({...base,...patch}).kind,'unavailable');
console.log('Hub usage candidate and alert shadow: tests passed; dispatch and notifications always disabled.');
