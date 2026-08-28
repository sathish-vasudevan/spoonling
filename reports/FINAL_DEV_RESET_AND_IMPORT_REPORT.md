# DEV reset and meal master v1 import report

Overall status: **PASS**

- Supabase project reference: `zaggwdmnoebtjediykhl`
- Environment: DEV/testing; 0 pre-reset public rows and 0 auth users
- Migration: `202608050001_reset_and_create_meal_master_v1.sql`
- Removed: 35 application-owned public tables, 83 indexes, 62 foreign keys, 26 triggers, 26 policies and `public.set_updated_at()`
- Created: 13 approved master/mapping/rule tables with PKs, unique constraints, FKs, checks, indexes, timestamps, status fields, triggers and RLS
- Excluded and absent: `city_district_mapping`, `food_media_asset`, locality/pincode/zone geography
- Managed Supabase schemas: untouched

## Import results

| Table | Expected | Actual | Inserted | Updated | Unchanged | Rejected | Failed |
|---|---:|---:|---:|---:|---:|---:|---:|
| location_master | 4 | 4 | 4 | 0 | 0 | 0 | 0 |
| cuisine_master | 14 | 14 | 14 | 0 | 0 | 0 | 0 |
| meal_tag_master | 20 | 20 | 20 | 0 | 0 | 0 | 0 |
| meal_base_master | 160 | 160 | 160 | 0 | 0 | 0 | 0 |
| side_master | 151 | 151 | 151 | 0 | 0 | 0 | 0 |
| location_cuisine_mapping | 56 | 56 | 56 | 0 | 0 | 0 | 0 |
| meal_base_cuisine_mapping | 270 | 270 | 270 | 0 | 0 | 0 | 0 |
| side_cuisine_mapping | 328 | 328 | 328 | 0 | 0 | 0 | 0 |
| meal_base_slot_mapping | 321 | 321 | 321 | 0 | 0 | 0 | 0 |
| meal_base_tag_mapping | 631 | 631 | 631 | 0 | 0 | 0 | 0 |
| side_tag_mapping | 485 | 485 | 485 | 0 | 0 | 0 | 0 |
| base_side_affinity | 862 | 862 | 862 | 0 | 0 | 0 | 0 |
| base_side_slot_rule | 93 | 93 | 93 | 0 | 0 | 0 | 0 |
| **Total** | **3,395** | **3,395** | **3,395** | **0** | **0** | **0** | **0** |

## Validation

All blocking checks passed: expected counts, PK/composite uniqueness, foreign-key integrity, score ranges, status/enum checks, four-district scope, excluded-object absence, full active base/side affinity coverage, and vegetarian default integrity. Representative pair, slot, district and vegetarian queries passed. The active application build and smoke tests passed.

## Unresolved issues

- Persistent feedback, history, and personalization are not included because the approved schema is limited to the 13 master-data tables. Feedback-shaped UI requests currently trigger a fresh recommendation without persistence.
- Historical legacy loaders remain in the repository as evidence and must not be run against this schema.
