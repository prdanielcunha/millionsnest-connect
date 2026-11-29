# Reviewed shared privacy dependency — 2026-10-18

Canonical Hub production `d91b2d1d513a7a25a7f97b8d4b8238d6c95b24c1` published the Finance gateway storage boundary through [39091831513](https://github.com/prdanielcunha/millionsnest/actions/runs/39091831513), job117570025604 SUCCESS. Exact source/published SHA256 is `6835b7c1d5d520e7446b41469ecf008f09e232fb40c1723a4dd8551465659f43`. The job tested445 Connect private-store assertions before publication and again against the downloaded actual published bytes, with `CONNECT_ACTUAL_PUBLISHED_PRIVATE_STORAGE_PROOF_OK`. Dedicated Finance gateway, Journey, MusicScale and Affiliate Rules QA also passed. Hub application deployment was intentionally skipped; this Rules-only release did not change the served Hub image.

Independent diff review against the previous reviewed Hub Rules03107a…: the existing generic organization catch-all additionally excludes the finance namespace from read/create/update/delete. This restricts browser SDK access in favor of the existing Finance server gateway. No Connect private collection, outbox, agent, push-device, membership, consent, tenant check or server authorization was widened. Connect does not publish these shared Rules or overwrite them with Finance-local Rules.

The expected exact hash and its review provenance now live in the single `config/connect-shared-privacy-proof.json` operations manifest. Its fixed-path loader rejects malformed, missing, unknown-field, foreign-project/repository and insufficient-proof metadata before credentials or live calls are used. No live hash or environment variable can approve itself. Routing and internal automation still import the same expected SHA and require byte equality with the single published source file plus ACTIVE TTL. Future drift still blocks.

The new production-only existing-WIF workflow runs these same GET-only metadata gates after manifest changes. It never publishes Rules, reads customer documents, changes TTL/IAM, resolves provider secrets or activates a feature. The existing protected application release retains both gates unchanged. Verification-script changes still follow its existing application-release path filter; future manifest-only review updates require their PR checks and real protected privacy proof without rebuilding unchanged application code. The manifest is not a browser/runtime configuration or a permission grant.

This is a scoped Connect privacy review and deployment-maintenance correction, not operational WhatsApp/source/Push certification. All external gates in #226 remain mandatory.

## Published Hub Rules reviewed on 2026-11-29

The [Hub production Rules run](https://github.com/prdanielcunha/millionsnest/actions/runs/42012088989)
downloaded the published Rules, verified SHA-256
`8d9406eade2fd552e996d2a90305a495a4f1756b75e56703a16567d46343c724` and
passed all 445 private-storage checks on those bytes. The source at Hub
`52667345e318b14cec2cf05c2be50fb855b3e197` matches that published hash.
The reviewed diff affects scoped NestJourney attendance sessions, corrections
and birthday access. The Connect storage and generic catch-all Rules are
unchanged. This update pins the independent proof. The release still compares
the published bytes and checks active TTL before deployment.
