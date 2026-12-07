import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const registry='us-central1-docker.pkg.dev/millionsnest/millionsnest-web/connect-api';
const fail=code=>{throw new Error(code);};

// Cloud Run v1 RevisionStatus.imageDigest is the controller-observed digest,
// resolved when the immutable revision is created (not the mutable input tag).
// https://docs.cloud.google.com/run/docs/reference/rest/v1/namespaces.revisions
export function verifyRecoveryImage(revision,sha,digest) {
  if(!/^[a-f0-9]{40}$/.test(sha??'')||!/^sha256:[a-f0-9]{64}$/.test(digest??'')) fail('RECOVERY_EXPECTED_PROVENANCE_INVALID');
  if(!revision?.status?.conditions?.some(c=>c.type==='Ready'&&c.status==='True')) fail('RECOVERY_REVISION_NOT_READY');
  const containers=revision.spec?.containers;
  if(!Array.isArray(containers)||containers.length!==1)fail('RECOVERY_REVISION_CONTAINER_SCOPE_INVALID');
  const c=containers[0];
  const env=Object.fromEntries((c.env??[]).map(e=>[e.name,e.value]));
  if(env.CONNECT_RELEASE_SHA!==sha)fail('RECOVERY_LIVE_SHA_REVISION_MISMATCH');
  const expectedTag=registry+':'+sha, expectedRef=registry+'@'+digest;
  // Strict allowlist: only the canonical repo, exact release tag or exact digest.
  if(![expectedTag,expectedRef,expectedTag+'@'+digest].includes(c.image))fail('RECOVERY_CONFIGURED_IMAGE_MISMATCH');
  const observed=revision.status.imageDigest;
  if(![digest,expectedRef,expectedTag+'@'+digest].includes(observed))fail(observed?'RECOVERY_OBSERVED_DIGEST_MISMATCH':'RECOVERY_OBSERVED_DIGEST_UNAVAILABLE');
  if(env.CONNECT_INTERNAL_ALERT_QUEUE_ENABLED!=='true'||env.CONNECT_AUTOMATION_EXECUTION_ENABLED!=='false'||env.CONNECT_WEB_PUSH_ENABLED!=='false')fail('RECOVERY_QUEUE_POLICY_MISMATCH');
  return true;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    verifyRecoveryImage(JSON.parse(readFileSync(process.argv[2],'utf8')),process.env.EXPECTED_CORE_SHA,process.env.EXPECTED_IMAGE_DIGEST);
    console.log('RECOVERY_PRODUCTION_LIVE_SHA_OK');
    console.log('RECOVERY_OBSERVED_IMAGE_DIGEST_OK');
    console.log('RECOVERY_QUEUE_ONLY_FLAGS_OK');
  }catch(e){
    // Emit fixed reason codes only, never the revision document or env values.
    console.error(/^RECOVERY_[A-Z_]+$/.test(e?.message??'')?e.message:'RECOVERY_REVISION_PROOF_UNAVAILABLE');
    process.exitCode=1;
  }
}
