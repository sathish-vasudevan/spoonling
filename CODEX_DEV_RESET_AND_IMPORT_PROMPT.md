# Codex task: reset DEV Supabase database structure and load meal master seed v1

## Environment and authorization

This Supabase project is used only for initial development and testing. It is not production.

You are authorized to erase the existing application-owned database structure and data in the DEV project, then rebuild it using the approved new schema and seed files.

Before making destructive changes:

1. Confirm the connected Supabase project reference.
2. Confirm the environment is DEV/testing.
3. Stop immediately if the target appears to be production or contains production data.
4. Export the existing public-schema definition and current row counts for troubleshooting.

You may remove and recreate application-owned objects in the `public` schema.

Do not drop, truncate, alter, or recreate Supabase-managed schemas or system objects, including:

- `auth`
- `storage`
- `realtime`
- `extensions`
- `vault`
- `supabase_migrations`
- PostgreSQL system schemas

Do not delete the Supabase project itself.

---

## Objective

1. Inspect the existing repository, migrations, schema, and application dependencies.
2. Compare the approved CSV files with the intended new schema.
3. Generate a complete fresh migration for the new structure.
4. Reset the current application-owned DEV schema.
5. Apply the new migrations.
6. Load all master-data CSVs in the exact dependency sequence below.
7. Validate row counts, constraints, relationships, and sample recommendation queries.
8. Produce a final import report.

---

## Source location

Use the extracted seed package under:

`supabase/seed/master_data_v1/`

Read these control files first:

- `README.md`
- `schema_contract.json`
- `load_order.csv`
- `docs/validation_report.csv`
- `docs/quality_corrections.csv`

Treat all CSV IDs as stable business keys. Do not regenerate or replace them.

Do not create or load food media assets.

---

## Locked scope

Geography is district-level only.

Approved initial districts:

- Chennai
- Tiruvallur
- Kancheepuram
- Chengalpattu

Do not create:

- locality-level geography;
- pincode-level geography;
- city-zone mapping;
- neighbourhood mapping;
- `city_district_mapping`;
- `food_media_asset`.

---

## Phase 1 — pre-reset inspection

Before deleting anything:

1. Inventory all application-owned objects in `public`:
   - tables;
   - views;
   - functions;
   - triggers;
   - sequences;
   - enum types;
   - indexes;
   - foreign keys;
   - RLS policies.
2. Inspect existing migrations.
3. Inspect application code that references old table or column names.
4. Compare every CSV header against the proposed target table.
5. Report:
   - missing tables;
   - missing or extra columns;
   - datatype mismatches;
   - nullability mismatches;
   - enum/check-constraint mismatches;
   - primary-key mismatches;
   - foreign-key mismatches;
   - application compatibility risks.
6. Generate:
   - `reports/01_current_dev_inventory.md`
   - `reports/01_old_public_objects.csv`
   - `reports/01_csv_schema_mapping.csv`
7. Build and validate the replacement migration before deleting the old structure.

Stop if the replacement migration is incomplete or invalid.

---

## Phase 2 — reset and rebuild DEV schema

After the pre-reset checks pass:

1. Remove application-owned views, functions, triggers, policies, tables, sequences, and enum types from `public` in dependency-safe order.
2. Do not modify Supabase-managed schemas.
3. Recreate the new approved schema using migration files.
4. Add all required:
   - primary keys;
   - unique constraints;
   - foreign keys;
   - check constraints;
   - indexes;
   - timestamps;
   - status fields;
   - RLS policies.
5. Ensure all mappings use stable business IDs from the CSV files.
6. Regenerate database types if the project uses generated Supabase types.
7. Save:
   - `reports/02_dev_schema_reset.md`

The reset must be reproducible through migrations and scripts, not undocumented manual dashboard changes.

---

## Phase 3 — pre-load CSV validation

Validate every CSV before loading:

1. UTF-8 encoding.
2. Valid CSV structure.
3. Exact or explicitly mapped headers.
4. Required fields populated.
5. Primary-key uniqueness.
6. Composite-key uniqueness.
7. Valid datatypes.
8. Valid boolean values.
9. Valid status values.
10. Score values within `0–100`.
11. Foreign-key references resolve to parent CSV records.
12. No duplicate base-side relationship.
13. Every `rule_id` is unique.
14. Only the four approved districts are present.
15. No locality-level records exist.
16. No food-media records exist.
17. Vegetarian default pairings do not use non-vegetarian sides.
18. Every active base and side participates in at least one valid relationship unless documented as an exception.

Create:

- `reports/03_preload_validation.md`
- `reports/03_rejected_rows.csv`

Stop if any blocking validation error exists.

---

# Exact loading sequence

Load the following files strictly in this order.

Do not parallelize dependent tables.

## 1. `location_master.csv`

Target table: `location_master`  
Expected rows: `4`  
Conflict key: `location_id`

## 2. `cuisine_master.csv`

Target table: `cuisine_master`  
Expected rows: `14`  
Conflict key: `cuisine_id`

## 3. `meal_tag_master.csv`

Target table: `meal_tag_master`  
Expected rows: `20`  
Conflict key: `tag_id`

## 4. `meal_base_master.csv`

Target table: `meal_base_master`  
Expected rows: `160`  
Conflict key: `meal_base_id`

## 5. `side_master.csv`

Target table: `side_master`  
Expected rows: `151`  
Conflict key: `side_id`

## 6. `location_cuisine_mapping.csv`

Target table: `location_cuisine_mapping`  
Expected rows: `56`  
Dependencies:

- `location_master`
- `cuisine_master`

Conflict key:

`district_id,cuisine_id`

## 7. `meal_base_cuisine_mapping.csv`

Target table: `meal_base_cuisine_mapping`  
Expected rows: `270`  
Dependencies:

- `meal_base_master`
- `cuisine_master`

Conflict key:

`meal_base_id,cuisine_id`

## 8. `side_cuisine_mapping.csv`

Target table: `side_cuisine_mapping`  
Expected rows: `328`  
Dependencies:

- `side_master`
- `cuisine_master`

Conflict key:

`side_id,cuisine_id`

## 9. `meal_base_slot_mapping.csv`

Target table: `meal_base_slot_mapping`  
Expected rows: `321`  
Dependency:

- `meal_base_master`

Conflict key:

`meal_base_id,meal_slot`

## 10. `meal_base_tag_mapping.csv`

Target table: `meal_base_tag_mapping`  
Expected rows: `631`  
Dependencies:

- `meal_base_master`
- `meal_tag_master`

Conflict key:

`meal_base_id,tag_id`

## 11. `side_tag_mapping.csv`

Target table: `side_tag_mapping`  
Expected rows: `485`  
Dependencies:

- `side_master`
- `meal_tag_master`

Conflict key:

`side_id,tag_id`

## 12. `base_side_affinity.csv`

Target table: `base_side_affinity`  
Expected rows: `862`  
Dependencies:

- `meal_base_master`
- `side_master`

Conflict key:

`meal_base_id,side_id`

## 13. `base_side_slot_rule.csv`

Target table: `base_side_slot_rule`  
Expected rows: `93`  
Dependencies:

- `meal_base_master`
- `side_master`

Conflict key:

`rule_id`

Expected total loaded rows: `3,395`.

---

## Loading rules

For every table:

1. Load in batches of `200–500` rows.
2. Use a transaction where supported.
3. Use idempotent upsert against the specified conflict key.
4. Stop on any schema, constraint, foreign-key, or parsing error.
5. Do not silently skip failed rows.
6. Record:
   - inserted rows;
   - updated rows;
   - unchanged rows;
   - rejected rows;
   - failed rows.
7. Verify expected row count immediately after each table.
8. Verify foreign-key integrity before loading the next dependent table.
9. Produce:
   - `reports/04_import_results.csv`

---

## Post-load verification

After all 13 tables load:

1. Compare expected versus actual row counts.
2. Confirm no orphan foreign-key records.
3. Confirm no duplicate primary or composite keys.
4. Confirm only the four approved districts exist.
5. Confirm no locality-level data exists.
6. Confirm no food-media records exist.
7. Confirm all scores remain within range.
8. Confirm every active meal base and side has at least one valid affinity.
9. Confirm vegetarian filters exclude non-vegetarian defaults.
10. Test representative queries for:
    - Idli with sambar and chutney;
    - Dosa with sambar and chutney;
    - Ven Pongal with sambar or chutney;
    - Steamed rice with rasam and potato fry;
    - Chicken biryani with onion raita;
    - breakfast filtering;
    - lunch filtering;
    - dinner filtering;
    - district filtering;
    - vegetarian filtering.
11. Generate:
    - `reports/05_postload_validation.md`
    - `reports/05_sample_query_results.md`

Do not claim completion unless every expected count and blocking validation passes.

---

## Application update

After the database load succeeds:

1. Update application queries and generated types to the new schema.
2. Remove references to obsolete tables and columns.
3. Run application build and tests.
4. Run smoke tests for:
   - district selection;
   - cuisine selection;
   - meal-base recommendations;
   - side recommendations;
   - meal-slot filtering;
   - vegetarian filtering;
   - recommendation ranking.
5. Document any remaining application changes in:
   - `reports/06_application_compatibility.md`

---

## Final report

Provide a final summary containing:

- confirmed DEV project reference;
- objects removed;
- migrations created;
- tables created;
- row counts per table;
- inserted, updated, unchanged, rejected, and failed counts;
- validation results;
- sample-query results;
- application compatibility results;
- unresolved issues.

Do not claim success if any blocking validation fails.
