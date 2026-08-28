# Meal Recommendation App — Master Seed Package v1.0.0

This package contains loadable UTF-8 CSV seed data for the district-level MVP. It excludes `city_district_mapping` and all food media assets.

## Scope
- Districts: Chennai, Tiruvallur, Kancheepuram, Chengalpattu
- 14 cuisines
- 160 meal bases
- 151 sides/accompaniments
- 862 curated base-side affinities
- 93 context/slot override rules

## Loadable files
- `location_master.csv` → **4 rows**
- `cuisine_master.csv` → **14 rows**
- `meal_tag_master.csv` → **20 rows**
- `meal_base_master.csv` → **160 rows**
- `side_master.csv` → **151 rows**
- `location_cuisine_mapping.csv` → **56 rows**
- `meal_base_cuisine_mapping.csv` → **270 rows**
- `side_cuisine_mapping.csv` → **328 rows**
- `meal_base_slot_mapping.csv` → **321 rows**
- `meal_base_tag_mapping.csv` → **631 rows**
- `side_tag_mapping.csv` → **485 rows**
- `base_side_affinity.csv` → **862 rows**
- `base_side_slot_rule.csv` → **93 rows**

## Quality process
- Loop 1: generated and normalized master records and mappings.
- Loop 2: deduplicated affinities, limited defaults to two per base, removed non-vegetarian defaults from vegetarian bases, checked all FKs/enums/scores and reran validation.
- Final checks are in `docs/validation_report.csv`; corrections are in `docs/quality_corrections.csv`.

## Important data-governance notes
- Scores are editorial seed priors, not observed user popularity.
- `child_friendly`, `senior_friendly`, protein and fibre tags are conservative editorial proxies, not medical or nutritional claims.
- Do not use the data for allergy, disease or therapeutic filtering without recipe-level ingredients and qualified nutrition review.
- `food_media_asset` is deliberately absent pending a separate asset strategy.
- Review `CODEX_IMPORT_PROMPT.md` before loading.
