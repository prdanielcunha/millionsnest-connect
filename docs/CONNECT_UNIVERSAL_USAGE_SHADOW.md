# Universal Connect — shadow usage slice (15 Dec 2026)

Source: MillionsNest_Connect_Especificacao_Mestre_v1.0.pdf, pp. 2–17. Coordination: [Hub #521](https://github.com/prdanielcunha/millionsnest/issues/521), [Connect #468](https://github.com/prdanielcunha/millionsnest-connect/issues/468). Proposed mapping only; the Hub versioned specification will supersede names/units after reconciliation. No API route is assumed.

## Current boundary

- Reuse existing product routing, Hub channel grants/session-context, official channel adapter, Tool Gateway, private Inbox/outbox, and the 900/32-day technical cap in FirestoreAssistReplyDispatchStore. That cap is not a customer credit wallet. Do not replace or weaken it.
- Existing OutboundDelivery/ZeroCostPolicy blocks paid resources. This slice does not change it.
- PR #465 is draft and tests candidate confirmation only; #464/#466 and domain issues NestFinance #377/#378 and NestBalance #151 remain authoritative for their scoped flows.
- NestAI has its own provider usage/grants contracts. Coordinate mapping through Hub #521; never charge the same provider usage twice.

## Code in this slice

`planUniversalUsage` is a pure shadow estimator, not attached to runtime. It counts planned deliveries (one image with caption is one delivery; separate text/audio are two), voice as a subset of WhatsApp messages, and independent STT seconds, images, PDF pages and TTS characters. In-app does not consume WhatsApp message units; processing is still measured separately. Strict integer/unknown-kind guards; no prices, IO, persisted balances or dispatch. `dispatchAllowed` is always false. Tests run inside existing `npm run test:outbound`.

Input counts are provisional upper bounds supplied by trusted bounded media inspection and dispatch planning; no authorization inferred. Do not run expensive inspection before preflight. Size, duration, page limits, internal token/provider budgets and courtesy allocation must come from authorized policy; these are not yet implemented. Interactive delivery meter is conservative pending Hub agreement. Actual processing may be billed independently of delivery failure. No marketing classification or customer credit consumption is decided here.

## Integration gates (not implemented)

1. Hub confirms catalog/quote, balance/history, reserve/commit/release and checkout/payment status; authenticated scope maps organization or personal/household contractor independently from channel org. Price version, units, idempotency, grant, expiry, correlation and budget bound server-side; do not duplicate ledger.
2. Authoritative atomic reservation before paid processing, and sufficient reserve for final acknowledgement before sensitive domain mutation. Recheck scope and grant at execution. Unknown provider outcome retains reservation pending reconciliation; definitive failure releases unused delivery units, not incurred processing; never blindly retry.
3. Outbox durable correlation/provider ID, signed status events and authoritative settlement; existing technical limits and consent/policy remain independent gates. No network adapter or provider enablement until certification.
4. Hub quote/checkout, multi-package cart, authenticated payment status, one grant per paid order, refund/chargeback reconciliation; no grant from screenshot/redirect. Keep existing billing and Lumévia catalog untouched.
5. Shared dialogue with stable menu IDs, corrections/expiry/replay, one question at a time; reuse #465 after review and preserve domain authorization. Deterministic reports use app facts with scope/date/source, HTML/SVG rendering, accessible caption and authenticated detail. Shared Meu Connect read model + alerts (50/80/95/100, forecast only with enough history, cooldown and consent).
6. Sandbox/emulator and E2E; pilot budget, margin, Meta policy and explicit activation gate. All new paid functionality remains inactive. No deploy, Stripe changes or new operational expense from this branch.

This file records a partial implementation, not a production certificate.

## Follow-up — Hub PR #524 and alert candidates

Hub #524 (draft) defines quote grant names `messages, voiceReplies, sttSeconds, images, pdfPages`. `projectHubUsageCandidate` maps the isolated plan to these candidate names; TTS characters remain a technical meter. In-app package demand is zero unless a future explicit approved sharing contract states otherwise; technical use remains visible. This is not a live wire contract or a debit. The Hub quote does not authorize reservation or checkout.

`projectUsageAlert` projects thresholds 50/80/95/100 using the verified snapshot's consumed quantity, distinguishes no available units (possibly reserved) from exhaustion, and forecasts using complete daily history only, with a server-supplied sample minimum and 3–5 day horizon. This pure helper never sends a notification. Durable dedup by holder/cycle/meter/event, consent, policy, cooldown, template, courtesy budget and authoritative balance still required. No new paid operations or network calls. Tests are part of the existing outbound gate. First revision 8d281ff passed Connect Quality 49569817754; follow-up requires its own CI.

## Settlement candidate — Hub #524 lifecycle

Previous SHA b38a1fe passed CI 49582595796. The new `projectSettlementCandidate` maps verified aggregate final receipt evidence into the Hub candidate lifecycle settle command. It checks operation/wallet/app/correlation/dispatch binding, revision, integer quantities and reserved ceilings. Definitive failed delivery may settle zero messages while retaining measured processing consumption. Pending or unknown delivery/processing retains the reservation; provider acceptance alone is not final delivery. This helper does not run Hub transitions, persist, reserve, send commands or grant authority. Final evidence aggregation, signed webhook verification, durable idempotency, provider status and technical cost reconciliation, auth and actual Hub DTO integration remain required. Existing runtime and paid flags untouched. New tests included in the outbound gate.

## My Connect read-only presentation

The previous settlement SHA bfd9de0 passed Connect Quality 49596150366. Added a reusable React card and pure display projection, using the five candidate Hub meters and conservation invariant granted = available + reserved + consumed + retired. No local balance, prices, purchase or network. Missing, expired, future, malformed, or mismatched wallet/actor/app snapshot fails closed; loading/unavailable never shows stale numbers. Locale PT-BR/EN-US/ES-ES, accessible progress bars, refresh control, mobile-first layout. Fixtures exist exclusively in tests; no live route or navigation exposes this surface yet. The host must supply an authenticated, authorized versioned Hub snapshot and clear/reload it on scope changes, revocation or expiry. The DTO is a candidate, pending approval and integration; Hub aggregation must be authoritative and cycle/lot semantics explicit. No new dependencies or paid operations. CI includes server-rendered component and data validation tests; visual/browser and cross-app QA remain pending. No deployment.

## Hub producer checkpoint

Hub PR #524 adds `connectUsageSnapshot.ts` with the v1 shape consumed by this view model, validates lot conservation, filters current eligible lots and bounds expiry to grant transitions. The producer and consumer tests now use the same synthetic JSON wire fixture (300 granted, 186 available, 100 consumed, 10 reserved, 4 retired; zero images/PDF). This aligns contracts, not a live endpoint or remote end-to-end test. The card's counters represent the current eligible lot window, not historical spend. Authorized API, snapshot invalidation and integration QA remain required. Previous Connect SHA e700de2 passed CI 49597455465; revalidate fixture revision.

## Session-bound read integration candidate
Hub #524 now has a candidate authenticated usage read handler (canonical authority/store port still absent). Connect #469 adds a session-bound read controller and React composition for My Connect. The host must independently resolve canonical scope and supply a stable authenticated transport, with revocation/scope invalidation; no hardcoded endpoint or live navigation. Controller drops stale results on refresh, scope change, cancellation, error and expiry, including late responses after a switch. React remounts for a different scope, rechecks expiry on focus/visibility and does not render when disabled. Async tests cover controller races and failure; browser QA, real authenticated transport, canonical authority and activation remain pending. Prior fixture revision 2866dba CI success 49601510500. New revision requires CI. No paid operation, provider call or deployment.

## Commercial dialogue candidate

Hub read handler CI 49602797323 passed. Connect controller revision cf5a11b failed lint (TS2322 React reconciliation key typing); fix 02a6074 explicitly declares optional key without reading it. Added connectCommercialDialogue.ts to classify balance, usage, package and top-up requests in explicit Connect context, normalize a bounded list of PT-BR typos and reply in PT/EN/ES using the same scoped, fresh usage projection as Meu Connect. Unrelated banking/domain questions remain outside the commercial classifier. Purchases remain unavailable, no prices or inferred balance, and dispatchAllowed stays false. This is not wired into the live WhatsApp orchestrator; canonical authentication, transport, route priority/context, approved catalog and checkout, consent/reservation and end-to-end verification remain mandatory. Tests added to outbound gate. Fresh CI required.

## Candidate authenticated transport

Connect 84da47b passed CI 49604512164. Hub #524 adds a transaction adapter that shares a canonical authority resolver and bounded lot query inside Firestore; resolver/composition remain missing. `createConnectUsageReadTransport` binds a host-resolved scope and exact app/holder selector, retrieves the current token via an injected session provider, sends only the selector through an explicitly configured same-origin API path, rejects redirects and cross-scope calls, uses no-store and no cookies, honors cancellation, hides upstream error details and checks response size/JSON. The existing controller validates the returned snapshot independently. No default URL, proxy registration, live navigation, credentials or activation. Tests use mock fetch only; real authenticated proxy and canonical authority still need integration. New CI pending.

## Gated organization route composition

Previous Connect transport SHA f6e4a4c passed CI 49605226921. Hub #524 now registers POST /api/ecosystem/connect/usage behind CONNECT_ORGANIZATION_USAGE_READ_ENABLED=true, with real canonical app-access resolution, explicit commercial grant/wallet and bounded transaction. Connect registers POST /api/core/usage only with the same opt-in flag and official HTTPS Hub origin; exact organization selector and caller bearer forwarded; no redirects, no upstream error disclosure. Server tests exercise disabled, missing/foreign origin, missing bearer, forged wallet and denied scope. No live flags changed. Personal/Lar denied in this phase. Independent canonical scope discovery, provisioning/revocation, actual authenticated successful end-to-end read and UI host/navigation remain pending. No checkout, sends, paid activation or deploy.

## NestBalance holder route

Connect 3e51b65 CI 49612046157 passed. Proxy now forwards NestBalance personal and household selectors only when independently opted in via CONNECT_NESTBALANCE_USAGE_READ_ENABLED; organization flag cannot enable those scopes and vice versa. Hub canonical authority revalidates session revocation, holder and explicit grant in Firestore transaction. New actual server composition tests use mock Hub. Both flags remain off; real provisioning, scope discovery and app host integration pending. No production activation.
