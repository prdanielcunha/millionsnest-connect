# Universal financial report — isolated renderer candidate

Source: MillionsNest_Connect_Especificacao_Mestre_v1.0.pdf, p. 9 (Figure 05), pp. 12, 14–16. Coordination: Connect #467/#468, Hub #521 and draft #524. Existing chartDelivery serves MusicScale song charts and rights; it must remain unchanged. This slice adds a different presentation format for authorized financial projections, not financial rules.

- NestBalance and NestFinance domain APIs must return minimized, authorized facts. The renderer uses the reported total and rows exactly, never sums or infers missing values. Product, opaque scope and actor must match the separately verified expected scope; this is a defensive check, never a grant. Pessoal/Lar and organization/entity mapping remain in the domain API; no new storage or identity.
- Fixed SVG, brand variants, exact integer centavos, BRL, PT-BR/EN/ES, explicit fact/projection/hypothesis, period, timestamp, accessible plain text. Labels escaped; no scripts, external assets, links or network. No opaque scope or actor references in output.
- v1 supports at most 12 rows and bounded labels; unsupported or malformed input fails closed. Source app must provide a properly scoped, bounded projection or use authenticated detail views. No silent truncation, fabricated totals or extra provider calls. The total may reflect more entries than the rows; app must clearly label the projection/period and any later pagination.
- Tests cover deterministic output, precise cents, localization, mismatched scope/actor/product, malformed dates, bounds and XML escaping. Included in existing chart delivery test gate.

## Remaining before real delivery

Domain authorization and revalidation, versioned projection schemas, privacy-safe labels and scoped deep links, rasterization to PNG/PDF with pinned fonts and sandboxed renderer, visual QA on mobile, accessibility checks, media lifetime, private storage and cost preflight/reservation via Hub. A real renderer must fit or wrap long/wide Unicode labels without clipping; current SVG is a candidate and not visually certified. Consent, provider policy, existing dispatch gates and settlement remain mandatory. No runtime integration, report delivery, paid feature, network or production change in this PR.
