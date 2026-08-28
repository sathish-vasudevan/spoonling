# Recommendation Refactor Plan

## Review-gate decision

No major implementation should begin until this assessment, the proposed domain semantics, diversity assumptions, and data-gap handling are approved.

## File/module plan

### Foundation

- Create `src/core/recommendation/types.ts`, `ports.ts`, config, and model-version modules.
- Create pure module shells for eligibility, ranking, diversity, sides, learning, and orchestration.
- Retain `src/core/ppl.ts`, `src/core/side-scoring.ts`, and the current route as the characterized legacy implementation.

### Repositories

- Add identity/session repository.
- Add set-oriented base candidate and bulk side candidate repositories.
- Add learning, exposure/popularity, cuisine-preference repositories.
- Add recommendation snapshot, interaction, and history repositories.
- Map database rows into domain DTOs inside repositories.

### Core migration

- Move hard eligibility to pure functions while retaining repository-level defensive filtering.
- Separate applicability from personalized multipliers.
- Inject randomness into Thompson sampling.
- Replace text trend matching with cuisine IDs.
- Derive exposure independently from learning events.
- Add diversity with only data-supported dimensions initially.
- Build structured side composition and keep base/side/final scores separate.

### API and UI

- Introduce a thin recommendation controller.
- Add `POST /api/interactions` using only supported DB event values.
- Add response compatibility mapping while the current UI expects legacy fields.
- Migrate the UI to structured base/sides, then remove compatibility fields.

## Migration impact

No database change is required for the foundation/core separation. Before reproducible deployment, add a forward migration that makes a clean migration run end in the current normalized schema; the present migration ledger would recreate the obsolete 13-table state. Do not drop/recreate the active DEV database for this refactor.

Possible later migrations, requiring separate approval:

- durable exposure/`last_shown_at` data;
- explicit variant/cooking family;
- constrained side taste/texture/heat/richness dimensions;
- stronger structured model-version persistence;
- event-enum additions only if existing interaction/history semantics are insufficient.

## Proposed implementation sequence

1. Add characterization tests around the current endpoint and scoring helpers.
2. Add domain types, ports, configs, and model versions with no behavior change.
3. Implement typed repositories and repository tests against DEV fixtures.
4. Implement pure base eligibility/applicability/ranking with deterministic sampler tests.
5. Compare legacy/new eligible sets and ranking on the required scenarios.
6. Implement diversity; begin with base identity, category, and cuisine because variant family is missing.
7. Implement bulk side retrieval, hard filtering, required/default selection, and data-supported scoring components.
8. Implement readable `recommendMeals()` orchestration and snapshot persistence.
9. Split interaction mutation into its own endpoint/service and learning transaction.
10. Add response adapter and parallel old/new execution in non-user-visible DEV diagnostics.
11. Document intentional differences and obtain cutover approval.
12. Cut over route, migrate UI contract, remove dead legacy code, and run full verification.

## Required verification scenarios

Cover the 20 cases in the approved request, grouped into location/slot/diet eligibility, household suitability, sparse catalogue behavior, learning/exposure outcomes, side scoring/diversity, empty/limited pools, and multi-cuisine duplicate identity. Add transaction tests for snapshot/side persistence and interaction-driven learning.

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| Ranking drift during code movement | Characterization fixtures and parallel comparison; preserve 55/30/15 weights. |
| Random test instability | Inject seeded sampling/random source. |
| Hard-filter behavior changes | Compare eligible base IDs before comparing scores. |
| Missing data silently changes ranking | Optional signals and explicit reason/gap reporting; no invented defaults. |
| Side response breaks UI | Temporary response adapter followed by explicit UI migration. |
| New diversity hides too many meals | Configured limits, small-pool fallback tests, DEV result review. |
| N+1 side queries | Bulk repository read for selected base IDs. |
| Snapshot/learning inconsistency | Explicit unit of work for writes and interaction transactions. |
| Unsupported event values | Route/service whitelist derived from DB checks; use history for cooked/ordered. |
| Fresh environments get obsolete schema | Forward corrective migration before deployment/cutover. |

## Approval questions

1. Approve keeping 55/30/15 applicability unchanged during refactoring?
2. Approve disabling carb, taste, richness, and oil-preference ranking until valid signals exist?
3. Approve deriving exposure from recommendation snapshots as an interim measure?
4. Approve category/cuisine diversity first, with variant-family diversity deferred pending data?
5. Approve using history outcomes for `COOKED`/`ORDERED` and existing side events instead of changing DB enums now?
