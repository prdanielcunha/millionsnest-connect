import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const registry='us-central1-docker.pkg.dev/millionsnest/millionsnest-web/connect-api';
const fail=code=>{throw new Error(code);};

// Cloud Run v1 RevisionStatus.imageDigest is the controller-observed digest,
// resolved when the immutable revision is created (not the mutable input tag).
// https://docs.cloud.google.com/run/docs/reference/rest/v1/namespaces.revisions

// Verify the exact bytes fetched by digest, not a mutable tag, a guessed child,
// a BuildKit attestation, or a foreign architecture. CLI may append one LF.
export function resolveRuntimeDigest(raw,rootDigest){
  if(!/^sha256:[a-f0-9]{64}$/.test(rootDigest??''))fail('RECOVERY_EXPECTED_PROVENANCE_INVALID');
  const data=Buffer.from(raw);
  const hash=bytes=>'sha256:'+createHash('sha256').update(bytes).digest('hex');
  if(hash(data)!==rootDigest&&!(data.at(-1)===10&&hash(data.subarray(0,-1))===rootDigest))fail('RECOVERY_REGISTRY_MANIFEST_DIGEST_MISMATCH');
  let manifest;try{manifest=JSON.parse(data.toString('utf8'));}catch{fail('RECOVERY_REGISTRY_MANIFEST_INVALID');}
  if(manifest?.schemaVersion!==2)fail('RECOVERY_REGISTRY_MANIFEST_INVALID');
  const imageTypes=['application/vnd.oci.image.manifest.v1+json','application/vnd.docker.distribution.manifest.v2+json'];
  if(imageTypes.includes(manifest.mediaType)&&manifest.config&&Array.isArray(manifest.layers))return rootDigest;
  if(!['application/vnd.oci.image.index.v1+json','application/vnd.docker.distribution.manifest.list.v2+json'].includes(manifest.mediaType)||!Array.isArray(manifest.manifests))fail('RECOVERY_REGISTRY_MANIFEST_INVALID');
  const runtime=manifest.manifests.filter(m=>m.platform?.os==='linux'&&m.platform?.architecture==='amd64'&&(!m.platform.variant||m.platform.variant==='v1')&&imageTypes.includes(m.mediaType)&&m.annotations?.['vnd.docker.reference.type']!=='attestation-manifest');
  if(runtime.length!==1||!/^sha256:[a-f0-9]{64}$/.test(runtime[0]?.digest??''))fail('RECOVERY_RUNTIME_MANIFEST_AMBIGUOUS');
  return runtime[0].digest;
}

export function verifyRecoveryImage(revision,sha,digest,runtimeDigest=digest) {
  if(!/^[a-f0-9]{40}$/.test(sha??'')||!/^sha256:[a-f0-9]{64}$/.test(digest??'')||!/^sha256:[a-f0-9]{64}$/.test(runtimeDigest??'')) fail('RECOVERY_EXPECTED_PROVENANCE_INVALID');
  if(!revision?.status?.conditions?.some(c=>c.type==='Ready'&&c.status==='True')) fail('RECOVERY_REVISION_NOT_READY');
  const containers=revision.spec?.containers;
  if(!Array.isArray(containers)||containers.length!==1)fail('RECOVERY_REVISION_CONTAINER_SCOPE_INVALID');
  const c=containers[0];
  const env=Object.fromEntries((c.env??[]).map(e=>[e.name,e.value]));
  if(env.CONNECT_RELEASE_SHA!==sha)fail('RECOVERY_LIVE_SHA_REVISION_MISMATCH');
  const expectedTag=registry+':'+sha, expectedRef=registry+'@'+digest, runtimeRef=registry+'@'+runtimeDigest;
  // Strict allowlist: only the canonical repo, exact release tag or exact digest.
  if(![expectedTag,expectedRef,expectedTag+'@'+digest,runtimeRef,expectedTag+'@'+runtimeDigest].includes(c.image))fail('RECOVERY_CONFIGURED_IMAGE_MISMATCH');
  const observed=revision.status.imageDigest;
  if(![runtimeDigest,runtimeRef,expectedTag+'@'+runtimeDigest].includes(observed))fail(observed?'RECOVERY_OBSERVED_DIGEST_MISMATCH':'RECOVERY_OBSERVED_DIGEST_UNAVAILABLE');
  if(env.CONNECT_INTERNAL_ALERT_QUEUE_ENABLED!=='true'||env.CONNECT_AUTOMATION_EXECUTION_ENABLED!=='false'||env.CONNECT_WEB_PUSH_ENABLED!=='false')fail('RECOVERY_QUEUE_POLICY_MISMATCH');
  return true;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const root=process.env.EXPECTED_IMAGE_DIGEST;
    const runtime=resolveRuntimeDigest(readFileSync(process.argv[3]),root);
    verifyRecoveryImage(JSON.parse(readFileSync(process.argv[2],'utf8')),process.env.EXPECTED_CORE_SHA,root,runtime);
    console.log('RECOVERY_REGISTRY_PLATFORM_MANIFEST_OK');
    console.log('RECOVERY_PRODUCTION_LIVE_SHA_OK');
    console.log('RECOVERY_OBSERVED_IMAGE_DIGEST_OK');
    console.log('RECOVERY_QUEUE_ONLY_FLAGS_OK');
  }catch(e){
    // Emit fixed reason codes only, never the revision document or env values.
    console.error(/^RECOVERY_[A-Z_]+$/.test(e?.message??'')?e.message:'RECOVERY_REVISION_PROOF_UNAVAILABLE');
    process.exitCode=1;
  }
}
