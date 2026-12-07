#!/usr/bin/env bash
# Sourced by protected production jobs. No secrets or manifest contents logged.
set -euo pipefail
PROJECT=millionsnest
REGION=us-central1
curl --fail --silent --show-error --max-time 20 --proto '=https' \
  -H 'Cache-Control: no-store' 'https://connect.millionsnest.com/api/health?recovery-verified=1' > /tmp/connect-recovery-live.json
# Obtain the SHA from the canonical live Core; do not rely on a stale
# hardcoded release hash. Accept it ONLY after independent protected
# Cloud Run 100%-traffic revision, immutable image and policy proof.
EXPECTED_CORE_SHA="$(node - <<'NODE'
const fs=require('fs'); const h=JSON.parse(fs.readFileSync('/tmp/connect-recovery-live.json','utf8'));
if(h.success!==true||h.service!=='millionsnest-connect-core'||!(/^[a-f0-9]{40}$/.test(h.releaseSha||''))) process.exit(1);
process.stdout.write(h.releaseSha);
NODE
)"
if [[ -n "${CONNECT_RECOVERY_EXPECTED_SERVING_SHA:-}" && "$EXPECTED_CORE_SHA" != "$CONNECT_RECOVERY_EXPECTED_SERVING_SHA" ]]; then echo RECOVERY_RELEASE_SHA_MISMATCH >&2; exit 1; fi
export EXPECTED_CORE_SHA
gcloud run services describe connect-api --project "$PROJECT" --region "$REGION" --format=json > /tmp/connect-recovery-service.json
SERVING_REVISION="$(node - <<'NODE'
const fs=require('fs'); const d=JSON.parse(fs.readFileSync('/tmp/connect-recovery-service.json','utf8'));
const matches=(d.status?.traffic||[]).filter(t=>Number(t.percent)===100&&typeof t.revisionName==='string');
if(matches.length!==1||!/^connect-api-[a-z0-9-]+$/.test(matches[0].revisionName))process.exit(1);
process.stdout.write(matches[0].revisionName);
NODE
)"
gcloud run revisions describe "$SERVING_REVISION" --project "$PROJECT" --region "$REGION" --format=json > /tmp/connect-recovery-revision.json
# Independently resolve the verified release SHA tag via Artifact
# Registry and compare it with Cloud Run RevisionStatus.imageDigest.
# Both the configured reference and immutable observed digest must agree.
IMAGE_TAG="us-central1-docker.pkg.dev/millionsnest/millionsnest-web/connect-api:$EXPECTED_CORE_SHA"
EXPECTED_IMAGE_DIGEST="$(gcloud artifacts docker images describe "$IMAGE_TAG" --project "$PROJECT" --format='value(image_summary.digest)')"
[[ "$EXPECTED_IMAGE_DIGEST" =~ ^sha256:[a-f0-9]{64}$ ]] || { echo RECOVERY_ARTIFACT_DIGEST_UNAVAILABLE >&2; exit 1; }
export EXPECTED_IMAGE_DIGEST
gcloud auth configure-docker us-central1-docker.pkg.dev --quiet >/dev/null
docker buildx imagetools inspect --raw "${IMAGE_TAG%:*}@$EXPECTED_IMAGE_DIGEST" > /tmp/connect-recovery-manifest.json
node scripts/verify-connect-recovery-image.mjs /tmp/connect-recovery-revision.json /tmp/connect-recovery-manifest.json
