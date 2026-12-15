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
