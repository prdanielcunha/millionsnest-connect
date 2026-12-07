import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyRecoveryImage,resolveRuntimeDigest} from './verify-connect-recovery-image.mjs';
const sha='a'.repeat(40),digest='sha256:'+'b'.repeat(64);
const registry='us-central1-docker.pkg.dev/millionsnest/millionsnest-web/connect-api';
const tag=registry+':'+sha,ref=registry+'@'+digest;
const env=[{name:'CONNECT_RELEASE_SHA',value:sha},{name:'CONNECT_INTERNAL_ALERT_QUEUE_ENABLED',value:'true'},{name:'CONNECT_AUTOMATION_EXECUTION_ENABLED',value:'false'},{name:'CONNECT_WEB_PUSH_ENABLED',value:'false'}];
const fixture=(image=tag,observed=ref)=>({spec:{containers:[{image,env:structuredClone(env)}]},status:{conditions:[{type:'Ready',status:'True'}],imageDigest:observed}});
for(const image of [tag,ref,tag+'@'+digest])for(const observed of [digest,ref,tag+'@'+digest])assert.equal(verifyRecoveryImage(fixture(image,observed),sha,digest),true);
assert.throws(()=>verifyRecoveryImage(fixture('foreign.example/connect-api@'+digest),sha,digest),/CONFIGURED_IMAGE_MISMATCH/);
assert.throws(()=>verifyRecoveryImage(fixture(tag,registry+'@sha256:'+'c'.repeat(64)),sha,digest),/OBSERVED_DIGEST_MISMATCH/);
assert.throws(()=>verifyRecoveryImage(fixture(tag,''),sha,digest),/OBSERVED_DIGEST_UNAVAILABLE/);
assert.throws(()=>verifyRecoveryImage(fixture(registry+':other'),sha,digest),/CONFIGURED_IMAGE_MISMATCH/);
const wrongSha=fixture();wrongSha.spec.containers[0].env[0].value='c'.repeat(40);assert.throws(()=>verifyRecoveryImage(wrongSha,sha,digest),/LIVE_SHA_REVISION_MISMATCH/);
const wrongPolicy=fixture();wrongPolicy.spec.containers[0].env[2].value='true';assert.throws(()=>verifyRecoveryImage(wrongPolicy,sha,digest),/QUEUE_POLICY_MISMATCH/);
const notReady=fixture();notReady.status.conditions[0].status='False';assert.throws(()=>verifyRecoveryImage(notReady,sha,digest),/REVISION_NOT_READY/);
const extra=fixture();extra.spec.containers.push(extra.spec.containers[0]);assert.throws(()=>verifyRecoveryImage(extra,sha,digest),/CONTAINER_SCOPE_INVALID/);
assert.throws(()=>verifyRecoveryImage(fixture(),sha,'bad'),/EXPECTED_PROVENANCE_INVALID/);
console.log('Recovery provenance: strict observed digest, repo, SHA, readiness and queue policy passed.');

const runtime='sha256:'+'c'.repeat(64),attestation='sha256:'+'d'.repeat(64);
const index={schemaVersion:2,mediaType:'application/vnd.oci.image.index.v1+json',manifests:[
 {mediaType:'application/vnd.oci.image.manifest.v1+json',digest:runtime,platform:{os:'linux',architecture:'amd64'}},
 {mediaType:'application/vnd.oci.image.manifest.v1+json',digest:attestation,platform:{os:'unknown',architecture:'unknown'},annotations:{'vnd.docker.reference.type':'attestation-manifest'}}
]};
const bytes=Buffer.from(JSON.stringify(index)), root='sha256:'+createHash('sha256').update(bytes).digest('hex');
assert.equal(resolveRuntimeDigest(bytes,root),runtime);
assert.equal(resolveRuntimeDigest(Buffer.concat([bytes,Buffer.from('\n')]),root),runtime);
assert.throws(()=>resolveRuntimeDigest(bytes,digest),/REGISTRY_MANIFEST_DIGEST_MISMATCH/);
const childRef=registry+'@'+runtime;
assert.equal(verifyRecoveryImage(fixture(childRef,childRef),sha,root,runtime),true);
assert.throws(()=>verifyRecoveryImage(fixture(childRef,registry+'@'+attestation),sha,root,runtime),/OBSERVED_DIGEST_MISMATCH/);
assert.throws(()=>verifyRecoveryImage(fixture(childRef,registry+'@'+root),sha,root,runtime),/OBSERVED_DIGEST_MISMATCH/);
assert.throws(()=>verifyRecoveryImage(fixture(registry+'@'+attestation,childRef),sha,root,runtime),/CONFIGURED_IMAGE_MISMATCH/);
for(const manifests of [[index.manifests[1]],[index.manifests[0],index.manifests[0]]]){
 const b=Buffer.from(JSON.stringify({...index,manifests}));
 assert.throws(()=>resolveRuntimeDigest(b,'sha256:'+createHash('sha256').update(b).digest('hex')),/RUNTIME_MANIFEST_AMBIGUOUS/);
}
const single=Buffer.from(JSON.stringify({schemaVersion:2,mediaType:'application/vnd.oci.image.manifest.v1+json',config:{},layers:[]}));
const singleDigest='sha256:'+createHash('sha256').update(single).digest('hex');
assert.equal(resolveRuntimeDigest(single,singleDigest),singleDigest);
console.log('OCI index: verified bytes, unique linux/amd64 child, reject attestation, wrong digest and ambiguous platform passed.');
