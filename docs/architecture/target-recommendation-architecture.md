# Target Recommendation Architecture

## Dependency direction

`UI → API/controller → recommendation orchestrator → recommendation core → repository interfaces → PostgreSQL repositories → Supabase`

The core depends on domain types and repository interfaces, never on `pg`, HTTP requests, database rows, React types, or API response shapes.

## Layer responsibilities

### API/controller

- Parse and validate request DTOs.
- Resolve/validate the session through the identity repository/service.
- Invoke `recommendMeals()` or the interaction service.
- Map known domain errors to HTTP responses.
- Return stable response DTOs.

It contains no SQL or scoring formulas.

### Recommendation orchestrator

`src/core/recommendation/recommend-meals.ts` coordinates:

1. normalized context construction;
2. candidate repository reads;
3. pure hard eligibility;
4. deterministic applicability and personalized ranking;
5. diversity selection;
6. bulk side retrieval for selected bases;
7. side eligibility/ranking/composition;
8. meal score composition;
9. snapshot persistence;
10. response construction.

Transaction ownership should sit in a repository-provided unit-of-work/application boundary, not in the pure decision modules.

### Recommendation core

Planned focused modules:

```text
src/core/recommendation/
  recommend-meals.ts
  eligibility.ts
  base-ranking.ts
  diversity.ts
  side-ranking.ts
  learning.ts
  types.ts
  ports.ts
  config/
    base-scoring.config.ts
    side-scoring.config.ts
    diversity.config.ts
    model-versions.ts
```

Core functions accept domain DTOs and injected randomness/time where needed. They remain unit-testable without Supabase.

### Repositories

```text
src/repositories/
  recommendation/
    meal-candidate.repository.ts
    side-candidate.repository.ts
    recommendation.repository.ts
  learning/
    learning.repository.ts
    popularity.repository.ts
    cuisine-preference.repository.ts
  interaction/
    interaction.repository.ts
    history.repository.ts
  identity/
    session.repository.ts
```

Repositories own SQL, database-to-domain mapping, and set-oriented reads/writes. They return facts, not ranking decisions.

## Core domain contracts

`RecommendationContext` should include profile/session/district identity, cuisine IDs, slot, diets, household flags, optional adult count, context mode, current time, learning signals, exposure signals, prior decisions, and district trends.

`BaseCandidate` should contain base identity, category, cuisine IDs, diet, independent master/slot/district/cuisine signals, suitability flags, supported structured attributes, and tags. It must not contain invented carb/cooking values.

`SideCandidate` should contain identity, category/role when available, affinity, pairing type, default/required state, controlled attributes that actually exist, preference/location signals, and hard-rule facts.

`RecommendedMeal` should contain a structured base, structured sides, base score, side bundle score, final score, breakdowns, reason codes, recommendation ID, and independent model versions.

## Scoring preservation

The first implementation preserves deterministic applicability:

`0.55 × master popularity + 0.30 × slot relevance + 0.15 × district relevance`

Cuisine relevance remains a separate signal until its current effective behavior and weight are explicitly approved. Personalized multipliers preserve Thompson sampling only when learning exists, trend adjustment by stable IDs, rejection/mood/oil signals only when their source data is valid, and a corrected exposure penalty.

No tuning is part of the architectural refactor.

## Candidate-pool strategy

For the current 160-base catalogue, retrieve all hard-eligible bases without popularity ordering or an arbitrary pre-ranking limit. If catalogue growth later requires bounds, use a documented stratified pool that reserves candidates by cuisine/category and personalization—not a single master-popularity cutoff.

## Diversity assumptions requiring approval

The engine should enforce configurable maxima for category, cuisine, mood, and a variant/cooking family. The schema has no explicit variant-family field, so family control cannot safely be name-derived as a permanent rule. Initial implementation should support the constraint but apply only dimensions backed by data. Proposed thresholds must be characterized against DEV data and approved before cutover.

## Side engine

Side retrieval will be bulk by selected base IDs. Hard filters precede scoring: active/approved, valid affinity, diet compatibility, context, and applicable pairing restrictions. Required/default sides are selected first; additional sides use `mvp-side-v1` weights from centralized config. Signals absent from the schema remain disabled and documented rather than filled with constants.

## Interactions and learning

- `POST /api/recommendations`: retrieval and snapshot persistence only.
- `POST /api/interactions`: records supported event types and drives learning updates.

Current DB events support `SHOWN`, `OPENED`, `REFRESHED`, `REJECTED`, `SIDE_ADDED`, `SIDE_REMOVED`, `SIDE_CHANGED`, `ACCEPTED`, and `SAVED`. Requested `SIDE_REPLACED`, `COOKED`, and `ORDERED` are not interaction enum values. `COOKED`/`ORDERED` fit `meal_history_log.outcome_type`; `SIDE_REPLACED` should initially map to a documented pair of `SIDE_REMOVED` + `SIDE_ADDED` or remain unsupported pending schema approval.

Learning priorities are BASE, BASE_SIDE/SIDE where schema semantics permit, then cuisine preference. Transformation rules live in `learning.ts` and are invoked by an interaction application service, not a route.

## Model version persistence

Independent versions will live in code. `meal_recommendation.model_version` can store the orchestrator version, while `score_breakdown` or `request_context` can persist the structured component-version map without a schema change. This is adequate for MVP but not strongly queryable; dedicated JSON/version columns are a future schema consideration, not required for the refactor.
