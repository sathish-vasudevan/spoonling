# Recommendation Field Gap Analysis

| Signal | Status | Current source | Assessment / action |
|---|---|---|---|
| Base identity/name/category | AVAILABLE | `meal_base_master` | Use `base_id`, `base_name`, `base_category`. |
| Base cuisine identity | AVAILABLE | `meal_base_master.cuisine_id`, `meal_base_cuisine_mapping` | Return ID sets; presentation names remain outside ranking identity. |
| Diet compatibility | AVAILABLE | base/side `diet_type` | Hard filter. Multi-diet semantics need explicit compatibility tests. |
| Active/quality eligibility | AVAILABLE | `is_active`, `quality_status` | Hard filter before scoring. |
| Master popularity | AVAILABLE | `base_popularity_score` | Keep independent from applicability. |
| Slot relevance | AVAILABLE | `meal_base_slot_mapping.slot_relevance_score` | Hard slot eligibility plus scoring signal. |
| District relevance | AVAILABLE | `location_cuisine_mapping.base_relevance_score` | Current 15% applicability signal. |
| Base-cuisine relevance | AVAILABLE | `meal_base_cuisine_mapping.cuisine_relevance_score` | Keep separate; current formula does not explicitly weight it. |
| District trend | AVAILABLE | `district_cuisine_popularity` | Match by `cuisine_id`; remove text matching. |
| Child suitability | AVAILABLE | `meal_base_master.child_friendly`, side equivalent | Hard filter when child included. Null currently fails hard inclusion. |
| Senior suitability | AVAILABLE | `meal_base_master.senior_friendly`, side equivalent | Hard filter when senior included. Null currently fails hard inclusion. |
| Adult count | AVAILABLE | recommendation/history persistence | UI/request does not currently collect it; optional context signal, not ranking input yet. |
| Context mode | AVAILABLE | base, side, affinity, request/snapshot | Current UI fixes `HOME`; make explicit in context. |
| Base applicability | DERIVED | popularity + slot + district | Rename from misleading `popularity_score`; preserve 55/30/15 formula. |
| Base learning alpha/beta | AVAILABLE | `profile_meal_learning` | Scope `BASE`, `side_id is null`; inject sampler for deterministic tests. |
| Last interaction | AVAILABLE | `profile_meal_learning.last_event_at` | Interaction signal only. Do not use as exposure. |
| Last shown/exposure | DERIVED | latest `meal_recommendation` with `status='SHOWN'`/creation time | No dedicated exposure timestamp. Query latest snapshot per profile/base. Document ambiguity if status later changes to accepted/rejected. |
| Dedicated `last_shown_at` | MISSING | — | Schema gap. Current derivation may lose shown status after status transition. No schema change in this refactor. |
| Accepted/rejected bases | DERIVED | recommendation status + interaction log | Build recent decision sets with stable base IDs. |
| Mood | DERIVED / PARTIAL | rankable tags with category `MOOD` | Current tag-code mapping is narrow and defaults missing mood to `Indulge`, which is semantically incorrect. Represent optional mood IDs/codes. |
| Cooking methods | SEMANTICALLY INCORRECT | current code puts every tag code in `cooking_methods` | Only tags whose category/contract denotes cooking style may populate this signal. |
| Base carb/processing type | MISSING | — | Remove `base_carb_type = "Unknown"`; disable carb-based ranking until modeled. |
| Oil preference signal | PARTIAL | base/side `oil_level`; no explicit current profile oil preference | Master attribute exists; user preference source is missing. Keep multiplier neutral unless preference is collected/derived under approved rules. |
| Variant/cooking family | MISSING | — | Required for robust “Idli variant” diversity. Do not permanently infer from names. Category-only diversity is currently supportable. |
| Side identity/name/category | AVAILABLE | `side_master` | Use structured side DTOs. |
| Base-side validity/affinity | AVAILABLE | `base_side_affinity` | Hard validity plus affinity score. |
| Pairing type/default | AVAILABLE | `pairing_type`, `display_order`, `is_replaceable` | Supports required/default/optional composition. |
| Side slot/count constraints | AVAILABLE | `base_side_slot_rule` | Rules are category/count based, not meal-slot specific despite table name. |
| Side role | PARTIAL | `side_category`, affinity `pairing_type` | No independent semantic role field matching current scorer. Do not equate category/role without an approved mapping. |
| Side taste | MISSING | — | Current side scorer requires it; disable taste component or add reviewed data later. |
| Side texture | AVAILABLE / PARTIAL | `side_master.texture_level` | Controlled varchar but allowed scale is not constrained by DB check; profile values before numeric scoring. |
| Side heat | AVAILABLE / PARTIAL | `side_master.spice_level` | Text level, not controlled numeric scale in schema. Requires approved mapping/config. |
| Side richness | MISSING / PARTIAL | oil level may correlate but is not richness | Do not substitute oil for richness. Current richness formula lacks a valid source. |
| Side profile preference | AVAILABLE / PARTIAL | `profile_meal_learning` with `BASE_SIDE` scope | Schema couples side learning to a base. No global SIDE scope. Use base-side preference only. |
| Side cuisine/location | DERIVED | side cuisine mapping + district cuisine popularity / pair popularity | Can derive ID-based location compatibility. |
| Side bundle score | DERIVED | ranked structured sides | Preserve separately from base score. |
| Final meal score | DERIVED | base score + side bundle score | Formula is not currently defined. Keep isolated/versioned; approval needed before changing observable ordering. |
| Structured side response | MISSING IN APP | DB identities available | Replace string arrays after compatibility adapter is in place. |
| Independent model versions | AVAILABLE IN CODE / PARTIAL DB | `model_version`, JSON fields | Persist orchestrator in column and component map in JSON for MVP. |
| `SIDE_REPLACED` interaction | MISSING | interaction enum has `SIDE_CHANGED`, added, removed | Use supported enum or seek schema change later. |
| `COOKED` / `ORDERED` interaction | AVAILABLE ELSEWHERE | `meal_history_log.outcome_type` | Record as history outcomes, not invalid interaction events. |

## Principal conclusions

1. Carb/processing, variant family, taste, and richness must not influence ranking today because valid data is absent.
2. Mood and cooking method can be derived only from correctly categorized tags; generic tag substitution must stop.
3. Fatigue can be approximated from snapshots but lacks a durable `last_shown_at` semantic after status transitions.
4. The structured data required for side identities and affinity exists, so string-only side contracts are an application deficiency rather than a database gap.
5. Side heat/texture need a reviewed controlled-value mapping before numeric scoring; the database stores unconstrained text levels.
