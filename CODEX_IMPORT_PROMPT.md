# Codex task: load meal master seed v1 into Supabase

Use the CSV package in this folder. First inspect the deployed Supabase schema and compare each table's columns and primary/unique keys with `schema_contract.json` and the CSV headers. Do not silently rename concepts. If a column differs only in physical naming, create an explicit mapping and report it.

## Required behavior
1. Load files strictly in the order in `load_order.csv`.
2. Use upsert, not blind insert. Use these conflict keys where present:
   - location_master: location_id
   - cuisine_master: cuisine_id
   - meal_tag_master: tag_id
   - meal_base_master: meal_base_id
   - side_master: side_id
   - location_cuisine_mapping: district_id,cuisine_id
   - meal_base_cuisine_mapping: meal_base_id,cuisine_id
   - side_cuisine_mapping: side_id,cuisine_id
   - meal_base_slot_mapping: meal_base_id,meal_slot
   - meal_base_tag_mapping: meal_base_id,tag_id
   - side_tag_mapping: side_id,tag_id
   - base_side_affinity: meal_base_id,side_id
   - base_side_slot_rule: rule_id
3. Validate foreign keys and row counts before and after loading.
4. Execute in batches of 200-500 rows. Stop on any schema or FK error.
5. Never load or create food media asset records.
6. Confirm geography remains district-only: Chennai, Tiruvallur, Kancheepuram and Chengalpattu.
7. Use a server-side/service-role environment only. Never expose the Supabase service-role key in browser code or committed files.
8. Produce a final import report with inserted, updated, skipped and failed counts per table.

Expected total loadable rows: 3395.
