# Locked schema application migration TODO

The database migration is complete, but the current UI/API still implements the legacy array-based inventory model. Converting it safely requires a recommendation-service refactor and inventory normalization, which is intentionally separate from this schema-only change.

| Severity | File | Legacy reference | Locked replacement | Required change |
|---|---|---|---|---|
| Critical | `app/api/recommendations/route.ts` | `meals_inventory`, `session_meal_learning`, `session_preference_flags` | base/side masters and mappings, `meal_recommendation`, `profile_meal_learning`, `meal_interaction_log` | Rebuild selection query around approved active bases, slots and affinities; persist recommendation snapshots and events using a server service role. |
| Critical | `app/page.tsx` | `locations_cuisine_mapping`; legacy meal shape | `location_master`, `city_district_mapping`, `location_cuisine_mapping`; base plus side rows | Replace direct browser location query and array-based meal rendering with a server endpoint returning a composed recommendation DTO. |
| High | `src/core/ppl.ts`, `src/core/side-scoring.ts` | `base_component`, `side_components`, `cuisine_tag`, legacy slots | normalized base, side, cuisine, slot, tag and affinity fields | Change scoring inputs to the new recommendation candidate DTO. |
| High | `scripts/import-meals.mjs`, `scripts/reload-meals-v2.mjs`, `scripts/load-market-seeds.mjs` | writes/deletes legacy tables | `data_import_batch`, `data_import_record`, review/publish pipeline | Retire destructive legacy loaders; implement staged normalization after mapping rules are approved. |
| Medium | `scripts/import-locations.mjs` | `locations_cuisine_mapping` CSV | district/city/cuisine mapping tables | Split location and cuisine arrays into normalized records. |
| Medium | `generate_market_seeds.py`, `scripts/inspect_data.py`, `supabase/data_quality_report.sql` | legacy CSV fields/tables | locked normalized entities | Update offline analysis only when inventory migration begins. |
| Low | `context.md`, exported CSVs, backup seeds | historical names | documentation/archive only | Keep as migration evidence; do not execute as current seed inputs. |

Suggested sequence: server DTO/query → API writes/ownership → UI DTO → scoring → staged import tooling → offline reports.
