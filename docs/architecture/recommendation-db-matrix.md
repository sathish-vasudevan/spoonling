# Recommendation Database Matrix

Deployed Supabase inspection on 2026-08-08 found 35 public tables. “MVP” means directly required for the recommendation/interaction slice, not whether the table should be removed.

| Classification | Table | Purpose | Access | Owning repository | Core consumer | Important fields | MVP | Notes / gaps |
|---|---|---|---|---|---|---|---|---|
| Master data | `location_master` | District reference | Read | meal candidate, popularity | context/eligibility | `location_id`, district/state, `is_active` | Yes | Request calls this district/location ID. |
| Master mapping | `city_district_mapping` | UI city to district | Read | location/query repository | context builder | `city_name`, `district_location_id` | Yes | Presentation lookup, not ranking. |
| Master data | `cuisine_master` | Cuisine identity | Read | meal/side candidate | ranking presentation | `cuisine_id`, name, scope, active | Yes | Match trends/selections by ID. |
| Master mapping | `location_cuisine_mapping` | District cuisine availability/relevance | Read | meal candidate | eligibility/applicability | location/cuisine IDs, relationship, relevance, featured, active | Yes | Hard availability and district relevance. |
| Master data | `meal_base_master` | Meal-base facts | Read | meal candidate | eligibility/base ranking | base/cuisine IDs, category, diet, context, popularity, suitability, attributes, quality/active | Yes | Carb/variant family absent. |
| Master data | `side_master` | Side facts | Read | side candidate | side eligibility/ranking | side ID/name/category/diet/context, popularity, texture/spice/oil, suitability, quality | Yes | Taste/richness and scorer role absent/partial. |
| Master mapping | `side_cuisine_mapping` | Side-cuisine relation | Read | side candidate | side ranking | side/cuisine IDs, relation, relevance, primary, active | Yes | Supports cuisine compatibility/location signal. |
| Master mapping | `meal_base_cuisine_mapping` | Additional base-cuisine relation | Read | meal candidate | eligibility/applicability | base/cuisine IDs, relevance, primary, quality/active | Yes | Primary should remain synchronized with base master. |
| Master mapping | `base_side_affinity` | Approved valid base-side pairings | Read | side candidate | side eligibility/ranking | base/side IDs, affinity, pairing type, order, replaceable, context, quality | Yes | Absence means invalid pairing. |
| Master mapping | `base_side_slot_rule` | Side-category bundle counts | Read | side candidate | side composition | base, side category, min/default/max counts, order, addable | Yes | Despite name, no meal-slot column. |
| Master mapping | `meal_base_slot_mapping` | Base-slot eligibility/relevance | Read | meal candidate | eligibility/applicability | base, slot, relevance, primary, quality/active | Yes | Supports `ANYTIME`. |
| Master data | `meal_tag_master` | Controlled tag vocabulary | Read | meal candidate | mood/cooking signals | tag ID/code/category, filterable/rankable/active | Yes | Category must govern interpretation. |
| Master mapping | `meal_base_tag_mapping` | Weighted base tags | Read | meal candidate | base ranking/diversity | base/tag IDs, weight, quality/active | Yes | Do not treat all tags as cooking methods. |
| Master mapping | `side_tag_mapping` | Weighted side tags | Read | side candidate | side ranking | side/tag IDs, weight, quality/active | Later | Can supplement attributes when semantics reviewed. |
| Profile / identity | `app_profile` | Anonymous/authenticated profile | Read/write | session | context | profile ID, auth ID, anonymous flag | Yes | Server-owned anonymous creation. |
| Profile / identity | `anonymous_sessions` | Session ownership/context | Read/write | session | context builder | token, profile/location, saved preferences, consent, active/expiry | Yes | Validate before orchestration. |
| Recommendation | `meal_recommendation` | Base recommendation snapshot/exposure | Read/write | recommendation | fatigue/result | recommendation/profile/session/base/location, request facts, model, score/breakdown, rank/status/time | Yes | Best interim shown/exposure source. |
| Recommendation | `meal_recommendation_side` | Structured recommended-side snapshot | Read/write | recommendation | result composition | recommendation/side IDs, source, order | Yes | Current application does not write it. |
| Interaction/history | `meal_history_log` | Accepted/saved/cooked/ordered outcomes | Read/write | history | learning/context | profile/session/recommendation/base/cuisine/location, slot/context, outcome, final score/time | Yes | Correct home for `COOKED`/`ORDERED`. |
| Interaction/history | `meal_history_side` | Final sides for history outcome | Read/write | history | learning | history/side IDs, source/order | Yes | Needed for side learning from outcomes. |
| Interaction/history | `meal_interaction_log` | Fine-grained user actions | Read/write | interaction | learning/context | recommendation/base/side/cuisine/location, event, value, rank/score/time | Yes | DB enum excludes replaced/cooked/ordered. |
| Learning | `profile_meal_learning` | Beta/count learning for base/base-side | Read/write | learning | base/side ranking | profile/base/side, scope, alpha/beta/counts, confidence, event timestamps, versions | Yes | No global SIDE scope; `last_event_at` is not shown. |
| Learning | `profile_cuisine_preference` | Profile cuisine preference | Read/write | cuisine preference | base ranking/context | profile/cuisine, counts, preference/confidence, timestamps/version | Yes | Currently unused by application. |
| Learning | `district_cuisine_popularity` | District cuisine popularity/trend | Read/write | popularity | context/base ranking | district/cuisine, counts, popularity/trend/confidence/window/version | Yes | Use IDs, not names. |
| Learning | `district_base_side_popularity` | District pair behavior | Read/write | popularity | side ranking | district/base/side, behavior counts, popularity/trend/confidence | Yes | Supports location-side signal. |
| Recommendation | `recommendation_model_config` | Active model configuration | Read/write admin | recommendation config | configs/orchestrator | model/version/strategy, weights/rules, exploration/confidence, effective dates | Yes | Decide code-vs-DB config authority; validate schema. |
| Governance | `admin_data_review_queue` | Review proposed master changes | Read/write admin | governance (outside rec) | None | entity/operation/payload/source/status/validation/reviewer | No | Recommendation reads only published master data. |
| Master data | `food_media_asset` | Base/side images | Read | media/location API | response presentation | entity/base/side, URLs, quality/order/primary/active | Later | Not a ranking signal. |
| Governance | `data_import_batch` | Import batch lifecycle | Read/write admin | import (outside rec) | None | source/entity/status/counts/errors/times | No | Operational only. |
| Governance | `data_import_record` | Per-row import validation | Read/write admin | import (outside rec) | None | batch/raw/normalized/status/errors/review/published ID | No | Operational only. |
| Event infrastructure | `event_outbox` | Reliable outgoing events | Read/write worker | event publisher | None | event/aggregate/payload/version/correlation/status/retries | Later | Could publish interaction/outcome changes after MVP. |
| Event infrastructure | `event_inbox` | Idempotent consumer processing | Read/write worker | event consumer | None | event/consumer/type/version/status/attempts | No | No current consumer. |
| Governance | `audit_log` | Administrative/service audit | Write/read admin | audit (outside rec) | None | entity/action/values/actor/correlation/time | No | Not recommendation history. |
| Profile / identity | `consent_log` | Consent evidence | Read/write | session/privacy | context policy | profile/session/type/status/version/source/times | Later | Personalization consent enforcement is not implemented. |
| Governance | `privacy_request` | Export/delete/learning reset | Read/write | privacy (outside rec) | None | profile/type/status/times/failure/service | No | Learning reset will affect repository behavior later. |

## Classification totals

- Master data/mappings: 15 tables (including media).
- Profile/identity/privacy context: 3 direct identity/consent tables plus privacy workflow.
- Recommendation and model configuration: 3 tables.
- Interaction/history: 3 tables.
- Learning/popularity: 4 tables.
- Governance/import/audit/privacy workflow: 5 tables.
- Event infrastructure: 2 tables.

All 35 deployed tables are accounted for above.
