# Low-cost periodic internal recovery (fallback from GCP Scheduler)

**Proven blocker 2026-10-15:** Production workflow [38798802527](https://github.com/prdanielcunha/millionsnest-connect/actions/runs/38798802527) stopped with `RECOVERY_BLOCKED_CLOUD_SCHEDULER_API_NOT_ENABLED`. No recurring service was activated and the script did not enable/change billing. Cloud Run and Inbox continued serving the previously proven `4ba5e6f8fec95937ccdc5d6d581c4d4ab2d78107`.

The revised production script provisions a pinned one-task Cloud Run Job with the **existing** Connect HMAC recovery executable and Secret Manager mount, and proves one real signed execution before claiming the job works. It does not create a Cloud Scheduler resource or enable an API.

Periodic invocation is delegated to [`.github/workflows/connect-hourly-internal-recovery.yml`](../.github/workflows/connect-hourly-internal-recovery.yml) on the **default branch `main`**: every hour at UTC minute 17 it obtains short-lived GitHub OIDC/GCP credentials, checks the actual canonical serving SHA and queue-only flags, verifies the pre-provisioned Cloud Run Job image, then executes **one** signed bounded job with no automatic reattempt on ambiguous execution. It never obtains or logs HMAC credentials. No secrets or Meta configuration change is allowed. Avoid paid Cloud Scheduler configuration.

**Honest reliability boundary:** GitHub-hosted cron can run late or be skipped at high load; it is a zero/low-cost **best-effort recurring invoker**, not a guaranteed interval or guaranteed alert delivery. The next cron run must be verified in Actions before claiming unattended recovery operational. Missed cycles remain durable in the existing outbox for later catch-up. The job batch is capped and stores human-review failures. Monitor failed runs and age of pending jobs; for strict SLAs, formally approve Cloud Scheduler or an equivalent managed trigger with billing assessment.

To halt periodic recovery without losing data, disable the named GitHub workflow. No customer messages, jobs, budgets, Hub identity, Meta settings or subscriptions are removed. Push remains OFF, broad automations OFF, Meta templates OFF, and the physical iPhone test remains mandatory before any real push.


## 2026-12-07 — OCI index versus runtime digest and idle timeout

The user's screenshot shows no timeout after 14h42m. Production run 47737379444 built runtime manifest `075c6cb827dc490019663c568bb3b8a4448958045338197a484f7114191fe500`, pushed OCI index `44ab4972db60e1fd29b567846749c563ffd55f44014a6a2b56e8f8d828279274` including attestation, and Cloud Run reported the runtime manifest. Independent invokes 47743272114 and 47856426992 failed configured image proof. The verifier now checks exact registry index bytes against root SHA256, resolves exactly one linux/amd64 image manifest (not attestation), and requires observed runtime digest to match. The protected release uses the same proof before repinning the existing job. Worker logs only bounded aggregate idle counts; failures are visible as a failed job. The hourly GitHub schedule also skipped/delayed many cycles; it cannot meet a strict 60-minute SLA. Do not assert real recurring execution from a successful deployment. Cloud Scheduler remains disabled pending explicit infrastructure/cost authorization.


### Due query and independent aggregate evidence

The periodic worker now queries the existing tenant-scoped `updatedAt` index for the actual 60-minute to 24-hour due interval, oldest first, rather than an arbitrary document-list prefix. It remains bounded to 100 candidates and ten attempted closures per run. The independent protected invocation verifies its exact execution and reads only the aggregate idle counts from Cloud Logging; unavailable metrics fail the evidence gate, without printing raw logs. No permissions, billing, APIs, or scheduler cadence are changed. The scheduled job still requires a reliable trigger; GitHub schedules are best-effort. Cloud Scheduler may offer three jobs free per billing account, but Cloud Run execution and Firestore usage are separately metered and existing quota usage is not known.

## 2026-12-13 — weekday-only human idle closure

Automatic human-chat closure requires 24 elapsed hours on Monday through Friday in America/Sao_Paulo after a confirmed human reply, with no later customer message. All hours on weekdays count; Saturdays and Sundays contribute zero and suppress automatic closure. Friday 18:00 becomes eligible Monday 18:00; a weekend reply becomes eligible Tuesday 00:00. Holidays remain counted unless a separate policy is approved. The existing bounded worker may close eligible conversations later than the threshold; no exact-time execution is promised. Manual closure, follow-up reminders, and Meta's independent rolling 24-hour customer-service window are unchanged. Prior resolved threads are not mass-reopened. No new paid scheduler or billing changes.
