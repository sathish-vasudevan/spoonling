# Current Architecture Assessment

## Scope and evidence

This review covers the current application under `app/` and `src/`, the locked schema migrations, and a read-only inspection of deployed Supabase on 2026-08-08. The deployed public schema contains 35 tables. No recommendation implementation was changed during this review gate.

## Current request flow

`app/page.tsx` calls `POST /api/recommendations`. The route currently performs all of the following in one database transaction:

1. validates the HTTP payload;
2. validates and updates the anonymous session;
3. records optional feedback;
4. mutates base-learning state;
5. retrieves bases, tags, and side names with a large SQL query;
6. retrieves learning and trends;
7. maps rows into the legacy `MealArm` type;
8. invokes `rankMeals()` and name/ID deduplication;
9. persists each recommendation separately;
10. returns UI-shaped meal records.

This is a working vertical slice, but the API controller simultaneously acts as controller, repository, mapper, application service, transaction manager, and part of the recommendation engine.

## Current strengths

- Stable UUIDs are used by the current UI/API for locations and cuisines.
- Hard database filters already cover active/approved bases, location availability, slot, diet, kids, and seniors.
- Unlearned candidates preserve deterministic ranking rather than sampling `Beta(1,1)`.
- Recommendation snapshots are persisted with ranks and score breakdowns.
- Base IDs are deduplicated before response.
- The database has explicit master, mapping, learning, history, governance, and event tables.
- Server-side PostgreSQL access keeps privileged writes out of the browser.

## Architectural defects

### Controller and persistence coupling

`app/api/recommendations/route.ts` contains large SQL, scoring-input construction, mood inference, applicability arithmetic, feedback mutation, learning updates, and persistence. It cannot be tested as recommendation logic without a database and HTTP request.

### Domain model leakage and incorrect semantics

- `MealArm` uses UI/legacy names such as `base_component`, `cuisine_tag`, and `side_components`.
- The derived 55/30/15 applicability value is assigned to `popularity_score`, conflating distinct signals.
- `base_carb_type` is fabricated as `"Unknown"`.
- all tag codes are exposed as `cooking_methods`.
- mood is inferred into only `Clean`, `Comfort`, or `Indulge`, with `Indulge` used as the default for missing mood data.
- sides are reduced to names; identity, role, affinity, selection source, and scores are lost.

### Learning and exposure semantics

`profile_meal_learning.last_event_at` is currently aliased to `last_shown_at`. These timestamps are not equivalent. `meal_recommendation.created_at` plus `status='SHOWN'` is the best current exposure source, but there is no dedicated exposure timestamp or per-profile/base `last_shown_at` column.

### Trend identity

District trend rows are joined to cuisine names and then matched against cuisine/meal text. Stable `cuisine_id` and `base_id` values exist and should drive matching.

### Candidate-pool bias

Candidates are ordered by master popularity and limited to 100 before personalization. The current catalogue has 160 bases, so relevant low-popularity candidates can be excluded before the core sees them. At current catalogue size, retrieving every hard-eligible base is simpler and removes this systematic bias.

### Side selection

The candidate SQL aggregates every compatible side name. It does not apply `base_side_slot_rule`, distinguish required/default/optional pairings, rank additional sides, persist recommendation sides, or use the existing `mvp-side-v1` scorer.

### Diversity

Current diversity is identity/name deduplication only. It cannot prevent variant-family, category, cuisine, or mood concentration.

### Interaction boundary

Feedback actions are accepted inside the recommendation request. This causes mutation and retrieval to be coupled and can generate replacement recommendation snapshots when callers only intend to record an action.

### Query pattern

Recommendations are inserted in a loop. Side persistence is absent. Side retrieval is embedded as a correlated subquery rather than a bulk repository operation for selected bases.

## Database-state observation

The deployed database exposes the 35 tables from the locked normalized model. However, `supabase_migrations.schema_migrations` still ends with `202608050001 reset_and_create_meal_master_v1`, which historically created a 13-table schema. The current normalized deployed state was restored after that migration. A fresh environment applying repository migrations in order would therefore end in the wrong schema. This is the highest migration/reproducibility risk and must be resolved before cutover, without dropping the current DEV database during this review.

## Existing functionality at risk during refactor

- exact hard-filter behavior for district, cuisine, slot, diet, kids, and seniors;
- deterministic cold-start ordering and current 55/30/15 applicability weights;
- recommendation snapshot creation and `SHOWN` status;
- accept/reject learning increments;
- unique-base output;
- current UI response fields and side-rotation behavior;
- anonymous session ownership and expiry validation;
- transaction behavior around recommendation generation;
- supported event values, which are constrained by the database.

These require characterization tests and an adapter/parallel comparison before cutover.
