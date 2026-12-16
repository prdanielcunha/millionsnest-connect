import fs from 'node:fs';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const release = fs.readFileSync('.github/workflows/connect-core-production-release.yml', 'utf8');
const hosting = fs.readFileSync('.github/workflows/firebase-hosting-deploy.yml', 'utf8');
const whatsappActivation = fs.readFileSync('.github/workflows/connect-whatsapp-production-activation.yml', 'utf8');
const whatsappActivationMarker = fs.readFileSync('.github/whatsapp-production-activation.json', 'utf8');
const directReleaseTrigger = fs.readFileSync('.github/workflows/connect-direct-official-sso-release.yml', 'utf8');

assert.match(release, /push:\s*\n\s*branches:\s*\[production\]/, 'Core production release must auto-run from production pushes');
assert.match(release, /workflow_dispatch:/, 'Core production release must retain explicit manual dispatch');
assert.doesNotMatch(release, /\n\s*pull_request:/, 'Core production release must not deploy from PR events');
assert.match(
  release,
  /if:\s*github\.ref == 'refs\/heads\/production'/,
  'Core production release must refuse non-production refs',
);
assert.match(release, /live_mode:/, 'Live UI activation must be an explicit workflow input');
assert.match(
  release,
  /live_activation_ack:/,
  'Live UI activation must have a separate human acknowledgement input',
);
assert.match(
  release,
  /CONNECT_LIVE_READY/,
  'Live UI activation must require the canonical acknowledgement phrase',
);
assert.match(
  release,
  /if: github\.event_name == 'push' \|\| inputs\.live_mode == true/,
  'Live dependency probes must run for production pushes or explicit manual live releases',
);
assert.match(
  release,
  /CONNECT_LIVE_MODE_PRESERVED_ON_PRODUCTION_PUSH/,
  'Production pushes must preserve the already activated live mode',
);
assert.match(
  release,
  /https:\/\/www\.millionsnest\.com\/api\/ecosystem\/connect\/session-context/,
  'Live activation must prove the Hub session-context route exists in production',
);
assert.match(
  release,
  /api\/ecosystem\/connect\/nestjourney\/followup-context/,
  'Live activation must prove the Hub NestJourney follow-up context route exists in production',
);
assert.match(release, /--header 'X-Organization-Id: release-smoke'/,
  'Unauthenticated MusicScale release probes must include the minimum organization context');
assert.match(release, /--header 'X-Connect-Channel: inapp'/,
  'Unauthenticated MusicScale probes must use the approved channel context');
assert.match(
  release,
  /https:\/\/musicscale\.millionsnest\.com\/api\/v1\/connect\/next-schedule/,
  'Live activation must prove the MusicScale read route exists in production',
);
assert.match(
  release,
  /api\/v1\/connect\/next-schedule\/repertoire/,
  'Live activation must prove the MusicScale repertoire route exists in production',
);
assert.match(
  release,
  /api\/v1\/connect\/next-schedule\/presence/,
  'Live activation must prove the MusicScale presence route exists in production',
);
assert.match(
  release,
  /api\/v1\/connect\/next-schedule\/chart\?title=release-smoke/,
  'Live activation must prove the MusicScale chart route exists in production',
);
assert.match(
  release,
  /VITE_CONNECT_LIVE_ENABLED: \$\{\{ github\.event_name == 'push' \|\| inputs\.live_mode == true \}\}/,
  'Production pushes must build the live UI while manual releases retain the explicit live input',
);
assert.match(release, /SERVICE:\s*connect-api/, 'Canonical Cloud Run service must remain connect-api');
assert.match(release, /REPOSITORY:\s*millionsnest-web/, 'Canonical Artifact Registry repository must remain millionsnest-web');
assert.match(
  release,
  /npm run test:radar-pilot/,
  'Production release must re-run the private Radar pilot contract suite',
);
assert.match(
  release,
  /npm run test:outbound/,
  'Production release must re-run outbound delivery guardrail tests',
);
assert.match(
  release,
  /RUNTIME_SA:\s*mn-connect-runtime@millionsnest\.iam\.gserviceaccount\.com/,
  'Connect must use its own dedicated Cloud Run runtime identity',
);
assert.match(
  release,
  /--service-account "\$RUNTIME_SA"/,
  'Cloud Run deploy must explicitly bind the dedicated Connect runtime identity',
);
assert.doesNotMatch(
  release,
  /555464791734-compute@developer\.gserviceaccount\.com/,
  'Connect release must never fall back to the default Compute Engine service account',
);
assert.match(release, /--min-instances 0/, 'Core must preserve scale-to-zero policy');
assert.match(release, /--allow-unauthenticated/, 'Firebase Hosting must be able to invoke the HTTP service');
assert.match(
  release,
  /Capture current serving revision/,
  'Release must capture the revision currently receiving production traffic before deployment',
);
assert.match(
  release,
  /--to-revisions="\$EXPECTED_RELEASE_REVISION=100"/,
  'Release must explicitly route traffic to the exact revision named for this certified run',
);
assert.match(
  release,
  /--to-revisions="\$PREVIOUS_TRAFFIC_REVISION=100"/,
  'Production smoke failure must be able to restore the previously serving revision',
);
assert.match(
  release,
  /trap rollback ERR/,
  'Production smoke must fail closed with traffic rollback',
);
assert.match(release, /MILLIONSNEST_HUB_ORIGIN=https:\/\/www\.millionsnest\.com/);
assert.match(release, /MUSICSCALE_ORIGIN=https:\/\/musicscale\.millionsnest\.com/);
assert.match(
  release,
  /CONNECT_RELEASE_SHA=\$\{\{ github\.sha \}\}/,
  'Production release must stamp the deployed revision into runtime environment',
);
assert.match(
  release,
  /CONNECT_RELEASE_RUN_ID=\$GITHUB_RUN_ID/,
  'Production release must change the Cloud Run template on every certified run so a fresh revision is created',
);
assert.match(
  release,
  /--revision-suffix "\$REVISION_SUFFIX"/,
  'Production release must give each certified Core revision a deterministic unique name',
);
assert.match(
  release,
  /EXPECTED_RELEASE_REVISION/,
  'Production release must carry the exact revision identity across deploy, traffic routing and smoke checks',
);
assert.match(
  release,
  /CONNECT_EXACT_REVISION_READY=/,
  'Production release must prove the exact named revision is Ready and stamped with the matching SHA/run ID',
);
assert.match(
  release,
  /CONNECT_DIRECT_RELEASE_SHA_OK=/,
  'Production release must prove the Cloud Run service itself serves the exact SHA before deploying Hosting',
);
assert.doesNotMatch(
  release,
  /--to-latest/,
  'Production release must route the exact ready revision and never adopt a later provider revision implicitly',
);
assert.match(
  release,
  /CONNECT_STORAGE_READINESS_PROBE_ENABLED=true/,
  'Production release must explicitly enable the narrow runtime storage readiness diagnostic',
);
assert.match(
  release,
  /CONNECT_INBOX_DURABLE_ENABLED=true/,
  'Production release must keep the durable Inbox enabled after the runtime IAM gate is proven',
);
assert.match(
  release,
  /CONNECT_INBOX_MESSAGE_CONTENT_ENABLED=true/,
  'Production release must mount the separate message-content store after the storage gate is proven',
);
assert.match(
  release,
  /--update-env-vars/,
  'Normal Core releases must update their own runtime config without replacing separately activated provider gates',
);
assert.doesNotMatch(
  release,
  /CONNECT_WHATSAPP_INGESTION_ENABLED=false/,
  'A later Core release must never silently disable an already activated WhatsApp ingestion boundary',
);
assert.doesNotMatch(
  release,
  /CONNECT_INBOX_HUMAN_REPLY_ENABLED=false/,
  'A later Core release must never silently disable an already activated human-reply boundary',
);
assert.doesNotMatch(
  release,
  /CONNECT_WHATSAPP_PROVIDER_DISPATCH_ENABLED=false/,
  'A later Core release must never silently disable an already activated provider dispatch boundary',
);
assert.match(
  release,
  /CONNECT_FIREBASE_API_KEY=\$VITE_FIREBASE_API_KEY/,
  'Core must receive the public Firebase Web API key used for safe custom-token exchange',
);
assert.match(
  release,
  /CONNECT_PUBLIC_ORIGIN=\$CONNECT_CANONICAL_ORIGIN/,
  'Core must build channel-link URLs only from the canonical Connect origin',
);
assert.match(
  release,
  /x\.storageReadiness!=='read_write_confirmed'/,
  'Production smoke must fail closed unless the deployed runtime confirms Firestore read/write',
);
assert.match(
  release,
  /test "\$INBOX_AUTH_STATUS" = "401"/,
  'Production smoke must prove the durable Inbox route is live but protected by canonical authority',
);
assert.match(
  release,
  /CONNECT_INBOX_DURABLE_AUTHORITY_OK/,
  'Production smoke must emit an explicit durable Inbox authority gate',
);
assert.match(
  release,
  /test "\$INBOX_LIST_STATUS" = "401"/,
  'Production smoke must prove the real conversation-list endpoint requires canonical authority',
);
assert.match(
  release,
  /CONNECT_INBOX_QUERY_AUTHORITY_OK/,
  'Production smoke must certify live Inbox query authority separately',
);
assert.match(
  release,
  /x\.releaseSha!==process\.env\.GITHUB_SHA/,
  'Local and production health smokes must verify the serving revision',
);

assert.match(
  release,
  /CORE_MATCHED=false/,
  'Canonical production smoke must converge on the exact Core release instead of failing on a stale healthy revision',
);
assert.match(
  release,
  /CONNECT_CANONICAL_RELEASE_SHA_OK/,
  'Production smoke must emit an explicit exact-SHA convergence marker',
);
assert.match(
  release,
  /Cache-Control: no-cache, no-store/,
  'Canonical release proof must bypass intermediary cache while traffic converges',
);

assert.match(
  release,
  /\/api\/health\/storage-readiness/,
  'Production smoke must query Firestore readiness from inside the deployed Connect runtime',
);
assert.match(
  release,
  /CONNECT_RUNTIME_FIRESTORE_SELF_PROBE_STATE=/,
  'Production smoke must emit a machine-readable runtime Firestore readiness state',
);
assert.match(
  release,
  /CONNECT_RUNTIME_FIRESTORE_SELF_PROBE_SOURCE=/,
  'Production smoke must emit the safe source of the runtime Firestore readiness probe',
);

assert.match(release, /CONNECT_PRODUCTION_RELEASE_OK/, 'Release must end with a production smoke gate');
assert.match(
  release,
  /test "\$MESSAGE_STATUS" = "401"/,
  'Release smoke must prove unauthenticated Core message access is denied',
);
assert.match(
  release,
  /test "\$SESSION_STATUS" = "401"/,
  'Release smoke must prove unauthenticated Core session access is denied',
);
assert.match(
  release,
  /test "\$OUTBOUND_STATUS" = "401"/,
  'Release smoke must prove unauthenticated outbound validation access is denied',
);
assert.match(
  release,
  /test "\$JOURNEY_STATUS" = "401"/,
  'Release smoke must prove unauthenticated NestJourney Resolve Loop access is denied',
);

assert.match(hosting, /on:\s*\n\s*workflow_dispatch:/, 'Hosting deploy must be manual-only');
assert.doesNotMatch(hosting, /\n\s*push:/, 'Hosting deploy must not auto-deploy on production push');
assert.match(
  hosting,
  /if:\s*github\.ref == 'refs\/heads\/production'/,
  'Hosting deploy must refuse non-production refs',
);
assert.match(
  hosting,
  /gcloud run services describe connect-api/,
  'Hosting deploy must fail closed until connect-api exists',
);
assert.match(hosting, /FIREBASE_HOSTING_SMOKE_OK=Connect\+Core/);


assert.match(
  whatsappActivation,
  /push:\s*\n\s*branches:\s*\[ production \]/,
  'WhatsApp activation must only auto-run from the production branch',
);
assert.match(
  whatsappActivation,
  /CONNECT_WHATSAPP_PRODUCTION_READY/,
  'WhatsApp production activation must require an explicit activation marker or acknowledgement',
);
assert.match(
  whatsappActivationMarker,
  /CONNECT_WHATSAPP_PRODUCTION_READY/,
  'The production marker must explicitly request WhatsApp activation',
);
for (const requiredConfig of [
  'CONNECT_WHATSAPP_PHONE_NUMBER_ID',
  'CONNECT_WHATSAPP_WABA_ID',
  'CONNECT_WHATSAPP_GRAPH_API_VERSION',
  'CONNECT_WHATSAPP_ORGANIZATION_ID',
  'CONNECT_WHATSAPP_APP_SECRET',
  'CONNECT_WHATSAPP_ACCESS_TOKEN',
  'CONNECT_WHATSAPP_WEBHOOK_VERIFY_TOKEN',
]) {
  assert.match(
    whatsappActivation,
    new RegExp(requiredConfig),
    `WhatsApp activation must require ${requiredConfig}`,
  );
}
assert.match(
  whatsappActivation,
  /connect-api/,
  'WhatsApp activation must target the canonical Connect Core service',
);
assert.match(
  whatsappActivation,
  /mn-web-deployer@millionsnest\.iam\.gserviceaccount\.com/,
  'WhatsApp activation must use the existing production deploy identity',
);
assert.match(
  whatsappActivation,
  /CONNECT_WHATSAPP_WEBHOOK_ENABLED=true/,
  'WhatsApp activation must enable the official webhook only after preflight',
);
assert.match(
  whatsappActivation,
  /CONNECT_WHATSAPP_INGESTION_ENABLED=true/,
  'WhatsApp activation must mount provider ingestion',
);
assert.match(
  whatsappActivation,
  /CONNECT_INBOX_HUMAN_REPLY_ENABLED=true/,
  'WhatsApp activation must enable human replies only after provider configuration passes',
);
assert.match(
  whatsappActivation,
  /CONNECT_WHATSAPP_PROVIDER_DISPATCH_ENABLED=true/,
  'WhatsApp activation must enable official provider dispatch',
);
assert.match(
  whatsappActivation,
  /CONNECT_WHATSAPP_ASSIST_ENABLED=true/,
  'WhatsApp activation must enable the known-intent Assist bridge only inside the explicit provider activation workflow',
);
assert.match(
  whatsappActivation,
  /Wait for matching Connect Core production release/,
  'WhatsApp activation must wait for the matching Core deployment instead of racing the production release',
);
assert.match(
  whatsappActivation,
  /CURRENT_SHA.*EXPECTED_SHA/s,
  'WhatsApp activation must prove the serving Core SHA matches the production commit before changing provider gates',
);
assert.match(
  whatsappActivation,
  /activationRun=\$GITHUB_RUN_ID/,
  'WhatsApp activation must cache-bust the matching-Core health probe',
);
assert.match(
  whatsappActivation,
  /api\/ecosystem\/connect\/channel-grants/,
  'WhatsApp activation must prove the Hub channel-grant boundary before enabling Assist',
);
assert.match(
  whatsappActivation,
  /api\/ecosystem\/connect\/channel-session/,
  'WhatsApp activation must prove the Hub channel-session boundary before enabling Assist',
);
assert.match(
  whatsappActivation,
  /api\/core\/channel-link\/confirm/,
  'WhatsApp activation must prove the protected Connect channel-link endpoint after deployment',
);
assert.match(
  whatsappActivation,
  /CONNECT_WHATSAPP_REPLY_POLICY_READY/,
  'WhatsApp activation must acknowledge the provider policy gate explicitly',
);
assert.match(
  whatsappActivation,
  /subscribed_apps/,
  'WhatsApp activation must subscribe the Meta app to the configured WABA',
);
assert.match(
  whatsappActivation,
  /X-Hub-Signature-256/,
  'WhatsApp activation must prove signed webhook ingress after deployment',
);
assert.match(
  whatsappActivation,
  /update-traffic/,
  'WhatsApp activation must roll traffic back to the prior revision if verification fails',
);
assert.match(
  whatsappActivation,
  /ACTIVATED_REVISION/,
  'WhatsApp activation must identify the exact config revision created after enabling Assist',
);
assert.match(
  whatsappActivation,
  /--revision-suffix "\$ACTIVATION_SUFFIX"/,
  'WhatsApp activation must create a deterministic revision unique to the activation run',
);
assert.match(
  whatsappActivation,
  /CONNECT_WHATSAPP_ACTIVATION_RUN_ID=\$GITHUB_RUN_ID/,
  'WhatsApp activation must force a new template revision and stamp the activation run',
);
assert.match(
  whatsappActivation,
  /Number\(v\.percent\)===100/,
  'WhatsApp rollback must capture the revision actually serving 100% traffic, not a stale tagged target',
);
assert.doesNotMatch(
  whatsappActivation,
  /status\.latestReadyRevisionName/,
  'WhatsApp activation must never select a stale latestReadyRevisionName',
);
assert.match(
  whatsappActivation,
  /--to-revisions="\$ACTIVATED_REVISION=100"/,
  'WhatsApp activation must explicitly route traffic to the activated Assist revision before smoke tests',
);
assert.match(
  whatsappActivation,
  /read_write_confirmed/,
  'WhatsApp activation must preserve the durable Firestore readiness gate',
);

assert.match(
  directReleaseTrigger,
  /paths:[\s\S]*connect-core-production-release\.yml[\s\S]*connect-whatsapp-production-activation\.yml/,
  'Production coordination must still observe Core and WhatsApp workflow changes',
);
assert.match(
  directReleaseTrigger,
  /CONNECT_CORE_AUTO_RELEASE_NATIVE/,
  'The coordination workflow must acknowledge that Core now owns production push releases natively',
);
assert.doesNotMatch(
  directReleaseTrigger,
  /gh workflow run connect-core-production-release\.yml/,
  'The coordination workflow must not dispatch a duplicate Core release',
);

console.log('Connect production release policy: OK');

// Recover both serving surfaces even if a deploy/route step fails before final smoke.
assert(release.indexOf('Capture existing Hosting version before any serving mutation') < release.indexOf('name: Deploy Connect Core revision'));
assert.match(release, /Restore serving revision and Hosting on any release failure\n\s+if: failure\(\)/);
assert.doesNotMatch(release, /releases\?versionName=\$PREVIOUS_HOSTING_VERSION/);
assert.match(release, /CONNECT_FAILURE_RUNTIME_TRAFFIC_RESTORED/);
assert.match(release, /if ! bash scripts\/restore-connect-hosting.sh; then\s+rollback_failed=1/);
assert(release.indexOf('echo CONNECT_HOSTING_RELEASE_STARTED=true') < release.indexOf('deploy --only hosting:connect'));

// Execute the actual recovery script with an isolated fake CLI, never cloud access.
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'connect-hosting-recovery-'));
try {
  const argsFile = path.join(temp, 'args');
  fs.writeFileSync(path.join(temp, 'firebase'), '#!/usr/bin/env bash\nset -euo pipefail\nprintf "%s\\n" "$@" > "$RECOVERY_TEST_ARGS"\nexit "${RECOVERY_TEST_EXIT:-0}"\n', { mode: 0o700 });
  const run = (overrides: Record<string, string> = {}) => spawnSync('bash', ['scripts/restore-connect-hosting.sh'], {
    encoding: 'utf8', env: { PATH: `${temp}:${process.env.PATH}`, PROJECT_ID: 'synthetic-project', RECOVERY_TEST_ARGS: argsFile,
      CONNECT_HOSTING_RELEASE_STARTED: 'false', PREVIOUS_HOSTING_VERSION: 'sites/mn-connect-555464791734/versions/synthetic-version', ...overrides },
  });
  assert.equal(run().status, 0);
  assert.equal(fs.existsSync(argsFile), false, 'Failure before Hosting publication must not call Firebase');
  for (const version of ['', 'sites/another-site/versions/v1', 'sites/mn-connect-555464791734/versions/../escape', 'sites/mn-connect-555464791734/versions/v1\n']) {
    assert.notEqual(run({ CONNECT_HOSTING_RELEASE_STARTED: 'true', PREVIOUS_HOSTING_VERSION: version }).status, 0);
    assert.equal(fs.existsSync(argsFile), false);
  }
  const restored = run({ CONNECT_HOSTING_RELEASE_STARTED: 'true' });
  assert.equal(restored.status, 0);
  assert.match(restored.stdout, /CONNECT_FAILURE_HOSTING_VERSION_RESTORED/);
  assert.deepEqual(fs.readFileSync(argsFile, 'utf8').trim().split('\n'), ['hosting:clone',
    'mn-connect-555464791734@synthetic-version', 'mn-connect-555464791734:live', '--project', 'synthetic-project', '--non-interactive']);
  const failed = run({ CONNECT_HOSTING_RELEASE_STARTED: 'true', RECOVERY_TEST_EXIT: '7' });
  assert.equal(failed.status, 7);
  assert.doesNotMatch(failed.stdout, /CONNECT_FAILURE_HOSTING_VERSION_RESTORED/);
} finally { fs.rmSync(temp, { recursive: true, force: true }); }
console.log('Connect Hosting recovery command and failure gates: OK');

assert.match(release, /CONNECT_SUPPORT_DRAFT_ENABLED=true/, 'Release mounts only the authenticated manual support draft');
assert.match(release, /test "\$SUPPORT_DRAFT_STATUS" = "401"/, 'Release must prove support drafts reject unauthenticated callers');
assert.match(release, /CONNECT_WEB_PUSH_ENABLED=false/, 'Physical push gate remains closed');
assert.match(release, /CONNECT_PRODUCT_ROUTING_ENABLED=true,CONNECT_PRODUCT_ROUTING_STORAGE_PRIVATE_CONFIRMED=true,CONNECT_PRODUCT_ROUTING_TTL_CONFIRMED=true/, 'Dedicated routing release requires all storage gates');
assert(release.indexOf('Verify existing product routing private storage and active TTL') < release.indexOf('name: Deploy Connect Core revision'));
assert.match(release, /CONNECT_CANONICAL_PRODUCT_ROUTING_MOUNTED_OK/);
assert.match(release, /CONNECT_DIRECT_PRODUCT_ROUTING_MOUNTED_OK/);
assert.match(release, /CONNECT_AUTOMATION_EXECUTION_ENABLED=false/, 'Manual draft activation must not enable automation');
assert.match(release, /CONNECT_INTERNAL_ALERT_QUEUE_ENABLED=true/, 'Only the separately verified internal queue may activate');
assert.match(release, /CONNECT_AUTOMATION_STORAGE_PRIVATE_CONFIRMED=true,CONNECT_AUTOMATION_TTL_CONFIRMED=true/);
assert.match(release, /node scripts\/verify-internal-automation-storage\.mjs/);
assert.match(release, /echo CONNECT_INTERNAL_AUTOMATION_QUEUE_AUTHORITY_OK/);

assert.match(release, /--revision-suffix "\$REVISION_SUFFIX"\s+\\\s+--no-traffic/, "Candidate must not receive general traffic before exact revision gate");

assert(release.indexOf('Install verified Firebase CLI before any serving mutation')<release.indexOf('name: Deploy Connect Core revision'));

// Re-run these operational suites on the exact deployed SHA, not only PR heads.
for(const suite of ['test:product-routing','test:push','test:inbox-mobile','test:whatsapp-assist']){
 const position=release.indexOf('npm run '+suite);
 assert.ok(position>=0&&position<release.indexOf('Build and smoke Core container locally'),suite+' must precede deployment');
}
