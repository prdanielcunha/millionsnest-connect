import assert from 'node:assert/strict';
import { planUniversalUsage, type PlannedInput, type PlannedOutput } from '../core/runtime/universalUsageShadow';

const plan = (inbound: PlannedInput[], outbound: PlannedOutput[], channel: 'whatsapp' | 'inapp' = 'whatsapp') =>
  planUniversalUsage({ channel, inbound, outbound });
const units = (result: ReturnType<typeof plan>) => {
  assert.equal(result.dispatchAllowed, false);
  if (result.kind !== 'shadow_estimate') throw new Error('expected estimate');
  return result.units;
};
const zero = { whatsappMessages: 0, whatsappVoiceReplies: 0, sttSeconds: 0, images: 0, pdfPages: 0, ttsCharacters: 0 };
assert.deepEqual(units(plan([{kind:'text'}], [])), zero);
assert.deepEqual(units(plan([{kind:'audio',seconds:42},{kind:'image'},{kind:'pdf',pages:3}], [])), {...zero, sttSeconds:42,images:1,pdfPages:3});
assert.deepEqual(units(plan([], [{kind:'audio',ttsCharacters:100}])), {...zero,whatsappMessages:1,whatsappVoiceReplies:1,ttsCharacters:100});
assert.deepEqual(units(plan([], [{kind:'text'},{kind:'audio',ttsCharacters:100}])), {...zero,whatsappMessages:2,whatsappVoiceReplies:1,ttsCharacters:100});
assert.deepEqual(units(plan([], [{kind:'image_with_caption'},{kind:'document'},{kind:'interactive'}])), {...zero,whatsappMessages:3});
assert.deepEqual(units(plan([{kind:'pdf',pages:4}], [{kind:'text'},{kind:'audio',ttsCharacters:9}], 'inapp')), {...zero,pdfPages:4,ttsCharacters:9});
for (const seconds of [0,-1,1.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1]) {
  assert.equal(plan([{kind:'audio',seconds}], []).kind, 'blocked');
  assert.equal(plan([{kind:'pdf',pages:seconds}], []).kind, 'blocked');
  assert.equal(plan([], [{kind:'audio',ttsCharacters:seconds}]).kind, 'blocked');
}
assert.equal(plan([{kind:'audio',seconds:Number.MAX_SAFE_INTEGER},{kind:'audio',seconds:1}], []).kind,'blocked');
assert.equal(plan([{kind:'unknown'} as unknown as PlannedInput], []).kind, 'blocked');
assert.equal(plan([], [{kind:'unknown'} as unknown as PlannedOutput]).kind, 'blocked');
assert.equal(planUniversalUsage({channel:'unknown' as 'whatsapp',inbound:[],outbound:[]}).kind,'blocked');
assert.equal(plan([], []).dispatchAllowed,false);
console.log('Universal usage shadow: independent meters, voice subset, in-app and invalid plans passed; dispatch always disabled.');
