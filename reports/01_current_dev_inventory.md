# Current DEV inventory and pre-reset assessment

- Inspected: 2026-08-05T11:12:07.931Z
- Supabase project reference: `zaggwdmnoebtjediykhl`
- Database/user: `postgres` / `postgres`
- Environment conclusion: **DEV/testing confirmed** by repository configuration, the user's explicit designation, 0 rows in every public table, and 0 auth users. No production-data indicator was found.
- Existing migrations: `202607050001 create_spoonling_schema`, `202607050002 add_ppl_runtime_schema`, `202607050003 add_target_demographics`, `202608020001 reset_application_schema`, `202608020002 create_locked_schema`, `202608020003 indexes_and_triggers`, `202608020004 row_level_security`, `202608020005 seed`
- Troubleshooting export: `reports/01_current_dev_inventory.json`

## Inventory summary

| Kind | Count |
|---|---:|
| Tables | 35 |
| Views | 0 |
| Functions | 1 |
| Triggers | 26 |
| Sequences | 0 |
| Enum types | 0 |
| Indexes | 83 |
| Foreign keys | 62 |
| RLS policies | 26 |

All 35 tables have 0 rows. Full definitions are in `reports/01_old_public_objects.csv`.

## CSV/schema comparison

All 13 source CSVs exist and the package validator reports PASS. Row counts total 3,395. CSV headers do not match the live August schema: stable identifiers are text business keys (for example `meal_base_id`), whereas the live schema uses UUID surrogate keys (for example `base_id`) and several incompatible required columns and enum vocabularies. `city_district_mapping` and `food_media_asset` are live but prohibited by the new locked scope.

The replacement migration maps every CSV header exactly, adds only managed timestamps, uses the declared PK/composite conflict keys, defines all required FKs, score/status/boolean/enumeration checks, indexes, update triggers, and active-row read policies. No missing target table, missing/extra CSV column, nullability mismatch, PK mismatch, or FK mismatch remains in the replacement design. Detailed mapping: `reports/01_csv_schema_mapping.csv`.

## Application compatibility risks

- `app/api/recommendations/route.ts` still queries `meals_inventory`, `locations_cuisine_mapping`, and legacy array columns.
- `app/page.tsx` still queries `locations_cuisine_mapping` and consumes `base_component` / `side_components`.
- `src/core/ppl.ts`, `src/core/side-scoring.ts`, legacy import scripts, tests, and `src/lib/database.types.ts` use the old or superseded UUID schema.
- These are blocking application compatibility issues after database load and must be updated in Phase 6 before completion.

## Replacement migration validation

`supabase/migrations/202608050001_reset_and_create_meal_master_v1.sql` was executed against the connected DEV database inside a transaction and rolled back. Result: PASS; 13 expected tables, 13 RLS policies, 13 update triggers, excluded tables absent.

## Planned removal set

The reset will remove these 35 application-owned public tables (all empty), their dependent indexes, FKs, triggers and policies, then remove `public.set_updated_at()`: `admin_data_review_queue`, `anonymous_sessions`, `app_profile`, `audit_log`, `base_side_affinity`, `base_side_slot_rule`, `city_district_mapping`, `consent_log`, `cuisine_master`, `data_import_batch`, `data_import_record`, `district_base_side_popularity`, `district_cuisine_popularity`, `event_inbox`, `event_outbox`, `food_media_asset`, `location_cuisine_mapping`, `location_master`, `meal_base_cuisine_mapping`, `meal_base_master`, `meal_base_slot_mapping`, `meal_base_tag_mapping`, `meal_history_log`, `meal_history_side`, `meal_interaction_log`, `meal_recommendation`, `meal_recommendation_side`, `meal_tag_master`, `privacy_request`, `profile_cuisine_preference`, `profile_meal_learning`, `recommendation_model_config`, `side_cuisine_mapping`, `side_master`, `side_tag_mapping`.

No managed schema or project-level object will be changed. The migration is dependency-safe via explicit public-table drops with `cascade`, scoped only to the listed application objects.
