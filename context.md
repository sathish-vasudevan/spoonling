# Spoonling Project Context

Source reviewed: `Workspace/Openr.xlsx`

Sheets reviewed: `db`, `core logic`, `app`, and `data_usage`.

This file is the implementation reference derived from those sheets. Do not write code from field-name assumptions alone: the workbook contains several cross-sheet inconsistencies listed under **Open decisions and schema gaps**.

## Product and processing model

Spoonling produces ranked meal suggestions from location, time, cuisine, diet, profile, session behavior, and recent meal history.

The intended pipeline is:

1. Bootstrap country, state/province, and locality/city from browser/network location, while allowing user selection.
2. Derive the meal-time context from the current browser date/time.
3. Dynamically expose local and locally adopted cuisines for the selected location; regional trends are populated asynchronously.
4. Apply hard contextual/profile filters before ranking. Diet (`Veg`, `Non-Veg`, or `Egg`) is a hard exclusion.
5. Build the eligible meal pool and run Layer 3, the Multi-Layer Probabilistic Prioritizer Layer (PPL).
6. Display the highest-ranked meals, record feedback, mutate session state, and re-rank.

Location changes must refresh dependent cuisine choices and the eligible meal pool. The `app` sheet describes Layers 1 and 2 as hard relevance filters (“100% weightage”), so excluded records must not re-enter through probabilistic ranking.

## Inputs and pre-ranking logic

### Contextual Filter — Layer 1

- `country`, `state_province`, and `locality_city`: detected from the browser/network or selected by the user.
- Current browser date/time: used to infer meal time.
- Cuisine choices: local cuisines, adopted cuisines, and an asynchronously sourced regional trend.
- Location selection constrains dependent location lists and dynamically determines available cuisine options.
- Recent food selection is intended to affect a 48-hour exclusion or suppression rule; the exact treatment is inconsistent across sheets and must be resolved before implementation.

### User Profile Modifier — Layer 2

- Diet preference: `Veg`, `Non-Veg`, or `Egg`; this is a hard global filter.
- The `app` sheet also mentions children (`0–5 years`) and senior citizens (`70+ years`), but no corresponding database fields or complete ranking rules are specified.
- The workbook refers to an active mood distribution with examples such as `clean`, `comfort`, and `indulge`.

## Multi-Layer Probabilistic Prioritizer Layer (PPL)

An eligible meal is modeled as an arm with:

- `meal_id`
- `mood_tile`
- `base_item`
- `popularity_score`
- `alpha = 1`
- `beta = 1`
- a last-shown timestamp used by fatigue logic

The workbook’s specified ranking sequence is:

1. **3A — Static Trait Evaluator (STE)**
   - Baseline prior: `prior_weight = popularity_score / 100`.
   - A score of `100` is neutral.
   - The `data_usage` sheet additionally specifies a `1.35x` boost when `cuisine_tag` matches `regionally_trending`, although this multiplier is absent from the `core logic` composite formula.

2. **3C — Fatigue & Frequency Balancer (FFB)**
   - On every ranking call, inspect each arm’s recency.
   - If it was shown within 48 hours, apply a linear fatigue penalty.
   - The penalty has a minimum of `0.05` and returns toward `1.0` as the age approaches 48 hours.
   - Showing a meal sets its last-shown timestamp.
   - On `REFRESH_PRESS`, re-stamp the rejected meal’s last-shown timestamp to prevent an immediate loop.

3. **3B — Session Behavior Adaptor (SBA)**
   - Sample each arm from `Beta(alpha, beta)` on every ranking call.
   - Accepting a meal increments `alpha` by 1.
   - Rejecting a meal increments `beta` by 1.
   - This is Thompson-style sampling: learned preference affects ranking while randomness preserves exploration.

4. **3B1 — Base-item rejection**
   - A first-spin rejection adds the rejected arm’s base item to the session’s `rejected_base_items`.
   - Any arm sharing a rejected base receives a `0.1` multiplier.
   - Workbook example: rejecting a rice-based meal suppresses other rice meals and may favor roti-based meals.

5. **3B2 — Mood rejection**
   - If a rejected meal belongs to the `Indulge` mood, add that mood to `rejected_mood_tiles`.
   - Arms in a rejected mood receive a `0.1` multiplier.
   - The `app` and `data_usage` sheets describe this more generally as dynamically mutating/recalibrating the mood distribution; the only fully specified executable rule in `core logic` is the `0.1` rejected-mood penalty, with the rejection-set addition explicitly conditional on `Indulge`.

The specified composite is:

```text
final_score =
    (popularity_score / 100)
    * beta_sample(alpha, beta)
    * fatigue_penalty
    * base_penalty
    * mood_penalty
```

Sort descending by `final_score` and return the top `N` meal IDs.

### Feedback state transitions

| Event | Required mutation |
|---|---|
| Meal displayed | Set the arm’s last-shown timestamp to now |
| Accepted | Increment the arm’s `alpha` |
| Rejected on `FIRST_SPIN` | Increment `beta`; add its base to `rejected_base_items`; if mood is `Indulge`, add it to `rejected_mood_tiles` |
| Rejected on `REFRESH_PRESS` | Apply the rejection mutations and re-stamp last-shown time |
| Any feedback | Re-run ranking with updated arm and session state |

Workbook code-reference names (design targets, not confirmed existing code):

- `MealArm.prior_weight()`
- `MealPrioritizer._fatigue_penalty()`
- `MealPrioritizer.rank()`
- `MealPrioritizer.record_shown()`
- `MealPrioritizer.record_accept()`
- `MealPrioritizer.record_reject()`

## Database schema

### `locations_cuisine_mapping`

| Field | Type | Constraints | Meaning |
|---|---|---|---|
| `id` | UUID | Primary key | Location mapping identifier |
| `country` | VARCHAR(100) | Not null | Country |
| `state_province` | VARCHAR(100) | Not null | State/province |
| `locality_city` | VARCHAR(100) | Not null, unique, indexed | Geo-IP and location lookup key |
| `local_cuisines` | TEXT[] | Not null | Native cuisine filter choices |
| `adopted_cuisines` | TEXT[] | Nullable | Locally adopted/external cuisine choices |
| `regionally_trending` | VARCHAR(100) | Nullable | Current regional trend/tag |
| `updated_at` | TIMESTAMPTZ | Default `NOW()` | Trend freshness/volatility check |

Population and use:

- Core geography and local cuisines are seeded from reference files.
- `adopted_cuisines` comes from asynchronous social ingestion.
- `regionally_trending` comes from a social-velocity batch/upsert and is consumed by PPL 3A.

### `meals_inventory`

| Field | Type | Constraints | Meaning |
|---|---|---|---|
| `id` | UUID | Primary key | Meal/arm identifier |
| `base_component` | VARCHAR(100) | Not null | Main dish anchor |
| `side_components` | TEXT[] | Not null | Shuffleable accompaniments |
| `base_carb_type` | VARCHAR(30) | Not null | `Complex`, `Regular`, or `Refined` |
| `cooking_methods` | TEXT[] | Not null | Tags such as `Steamed`, `Deep-Fried`, `Stir-Fried` |
| `cuisine_tag` | VARCHAR(50) | Not null, indexed | Matches location cuisine arrays and regional trends |
| `diet_preference` | VARCHAR(15) | Not null, indexed | `Veg`, `Non-Veg`, or `Egg` |
| `mood_tile_distribution` | JSONB (workbook typo: `JASONB`) | Not null, indexed | Baseline mood probability matrix |
| `context_mode` | VARCHAR(10) | Not null | `In-Home` or `Out-Home` |
| `popularity_score` | INT or NUMERIC | Default 100, not null | Static ranking prior, updated asynchronously |

Additional behavior attributed to inventory fields by `data_usage`:

- Rejecting `Refined` or `Deep-Fried` meals is intended to trigger `0.10x` oil/grease-averse penalties against related alternatives.
- These penalties are not included in the `core logic` ranking formula or feedback-state definition.

### `anonymous_sessions`

| Field | Type | Constraints | Meaning |
|---|---|---|---|
| `session_token` | UUID | Primary key | Client-generated anonymous identity, persisted in local storage |
| `last_detected_city` | VARCHAR(100) | Nullable | Cached city |
| `saved_diet_pref` | VARCHAR(15) | Nullable | Persisted diet choice |
| `created_at` | TIMESTAMPTZ | Default `NOW()` | Session creation/lifecycle timestamp |

### `meal_history_log`

| Field | Type | Constraints | Meaning |
|---|---|---|---|
| `id` | BIGSERIAL | Primary key | Chronological interaction record |
| `session_token` | UUID | Foreign key to `anonymous_sessions` | Acting anonymous session |
| `meal_id` | UUID | Foreign key to `meals_inventory` | Selected meal |
| `executed_side_components` | TEXT[] | Not null | Exact displayed sides when the user chose “Cooking This!” |
| `logged_at` | TIMESTAMPTZ | Default `NOW()`, indexed | Selection time and 48-hour lookup boundary |

The schema describes this log as recording executed/accepted selections. The `data_usage` sheet nevertheless assigns it to PPL 3C fatigue checks.

## Field-to-logic map

| Field(s) | Primary consumer |
|---|---|
| `country`, `state_province` | Cascading location constraints |
| `locality_city` | Geo-IP bootstrap and unique city lookup |
| `local_cuisines`, `adopted_cuisines` | Dynamic cuisine filter pills |
| `regionally_trending`, `updated_at` | PPL 3A trend boost and freshness gate |
| `base_component` | UI anchor and intended PPL base-rejection grouping |
| `side_components` | UI variants |
| `base_carb_type`, `cooking_methods` | Intended PPL 3B oil/grease-aversion behavior |
| `cuisine_tag` | Location eligibility and trend matching |
| `diet_preference` | Hard pre-ranking exclusion |
| Mood JSON field | Mood weighting/drift and PPL 3B2 |
| `context_mode` | Context filtering; downstream rule is not specified |
| `popularity_score` | PPL 3A prior |
| `session_token` | Anonymous state and history join |
| `last_detected_city`, `saved_diet_pref` | Fast return-session bootstrap |
| `meal_history_log.meal_id`, `logged_at` | Intended 48-hour fatigue lookup |
| `executed_side_components` | Exact accepted variant archive |

## Open decisions and schema gaps

These must be settled explicitly before database migrations or PPL implementation:

1. **Mood field name conflict:** `db` defines `mood_tile_distribution`; `data_usage` calls it `mood_tile_score`; `core logic` expects a scalar/category `mood_tile` per arm.
2. **Base field name conflict:** the schema has `base_component` and `base_carb_type`; PPL uses `base_item`. Define whether `base_item` maps to the complete `base_component`, the carb category, or a new normalized grouping.
3. **Missing shown/rejected event persistence:** PPL fatigue is based on meals “shown,” but `meal_history_log` only models accepted/executed meals. It has no event/action type and cannot distinguish shown, accepted, rejected, first-spin, or refresh events.
4. **Missing PPL state persistence:** no schema fields store `alpha`, `beta`, last-shown time, rejected bases, or rejected moods. Decide which are ephemeral session state and which survive sessions.
5. **Fatigue rule conflict:** `app` says remove foods selected in the last 48 hours; `core logic` says apply a linear `0.05 → 1.0` penalty to meals shown within 48 hours; `data_usage` points to accepted-history rows. Choose exclusion versus penalty and shown versus accepted semantics.
6. **Trend rule conflict:** `data_usage` specifies a `1.35x` regional-trend boost, while `core logic` only uses `popularity_score / 100`. Define whether and where the trend multiplier enters the composite.
7. **Oil-aversion rules are incomplete:** `data_usage` specifies `0.10x` effects for `Refined` and `Deep-Fried` rejection, but trigger scope, affected alternatives, state lifetime, and placement in the score are not defined in `core logic`.
8. **Mood mutation is underspecified:** the sheets alternate between mutating a probability distribution and applying a categorical `0.1` penalty. Define the authoritative representation and mutation formula.
9. **Regional trend cardinality:** `regionally_trending` is a single string, while matching may need multiple active tags.
10. **Incomplete profile model:** child and senior tiers are mentioned without input fields, persistence, or deterministic transformations.
11. **`context_mode` has no source/rule:** it is required in inventory but no sheet explains how `In-Home`/`Out-Home` is selected or filtered.
12. **Session lifecycle ambiguity:** `created_at` alone cannot reliably implement inactivity expiry if that requirement is later adopted; a last-activity timestamp would be needed.

Until these are resolved, preserve the workbook’s terminology at boundaries, isolate mappings, and avoid irreversible schema assumptions.
