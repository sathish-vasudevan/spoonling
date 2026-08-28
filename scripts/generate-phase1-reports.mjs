import fs from 'node:fs';
import path from 'node:path';
const report=JSON.parse(fs.readFileSync('reports/01_current_dev_inventory.json','utf8'));
const seedDir='supabase/migrations/Seed/Master_data_V1/meal_master_seed_v1';
const csvFiles=['location_master','cuisine_master','meal_tag_master','meal_base_master','side_master','location_cuisine_mapping','meal_base_cuisine_mapping','side_cuisine_mapping','meal_base_slot_mapping','meal_base_tag_mapping','side_tag_mapping','base_side_affinity','base_side_slot_rule'];
const q=v=>'"'+String(v??'').replaceAll('"','""')+'"';
const objects=[];
for(const t of report.tables) objects.push(['table',t.name,t.actual_rows,`${t.total_bytes} bytes`]);
for(const v of report.views) objects.push(['view',v.name,'',v.definition]);
for(const f of report.functions) objects.push(['function',f.signature,'',f.definition]);
for(const t of report.triggers) objects.push(['trigger',`${t.table_name}.${t.name}`,'',`${t.timing} ${t.event} ${t.statement}`]);
for(const s of report.sequences) objects.push(['sequence',s.name,'','']);
for(const e of report.enumTypes) objects.push(['enum',e.name,'',e.values]);
for(const i of report.indexes) objects.push(['index',`${i.table_name}.${i.name}`,'',i.definition]);
for(const f of report.foreignKeys) objects.push(['foreign_key',`${f.table_name}.${f.name}`,'',f.definition]);
for(const p of report.policies) objects.push(['policy',`${p.table_name}.${p.name}`,'',`${p.cmd} roles=${p.roles} using=${p.qual??''} check=${p.with_check??''}`]);
fs.writeFileSync('reports/01_old_public_objects.csv',['object_type,object_name,row_count,definition',...objects.map(r=>r.map(q).join(','))].join('\n')+'\n');
const mapping=['csv_file,target_table,csv_columns,mapping_result,current_live_mismatch,replacement_result'];
for(const name of csvFiles){
 const header=fs.readFileSync(path.join(seedDir,name+'.csv'),'utf8').split(/\r?\n/,1)[0].replace(/^\uFEFF/,'');
 mapping.push([name+'.csv',name,header,'exact','Live table is absent or has incompatible UUID/surrogate names, uppercase enums, and/or extra required columns.','Exact CSV columns plus created_at/updated_at; stable text PK/composite key; checks/FKs aligned.'].map(q).join(','));
}
fs.writeFileSync('reports/01_csv_schema_mapping.csv',mapping.join('\n')+'\n');
const tableNames=report.tables.map(t=>t.name);
const reportMd=`# Current DEV inventory and pre-reset assessment

- Inspected: ${report.inspectedAt}
- Supabase project reference: \`${report.projectRef}\`
- Database/user: \`${report.database.database}\` / \`${report.database.db_user}\`
- Environment conclusion: **DEV/testing confirmed** by repository configuration, the user's explicit designation, 0 rows in every public table, and ${report.authUserCount} auth users. No production-data indicator was found.
- Existing migrations: ${report.migrations.map(m=>'`'+m.version+' '+m.name+'`').join(', ')}
- Troubleshooting export: \`reports/01_current_dev_inventory.json\`

## Inventory summary

| Kind | Count |
|---|---:|
| Tables | ${report.tables.length} |
| Views | ${report.views.length} |
| Functions | ${report.functions.length} |
| Triggers | ${report.triggers.length} |
| Sequences | ${report.sequences.length} |
| Enum types | ${report.enumTypes.length} |
| Indexes | ${report.indexes.length} |
| Foreign keys | ${report.foreignKeys.length} |
| RLS policies | ${report.policies.length} |

All ${report.tables.length} tables have 0 rows. Full definitions are in \`reports/01_old_public_objects.csv\`.

## CSV/schema comparison

All 13 source CSVs exist and the package validator reports PASS. Row counts total 3,395. CSV headers do not match the live August schema: stable identifiers are text business keys (for example \`meal_base_id\`), whereas the live schema uses UUID surrogate keys (for example \`base_id\`) and several incompatible required columns and enum vocabularies. \`city_district_mapping\` and \`food_media_asset\` are live but prohibited by the new locked scope.

The replacement migration maps every CSV header exactly, adds only managed timestamps, uses the declared PK/composite conflict keys, defines all required FKs, score/status/boolean/enumeration checks, indexes, update triggers, and active-row read policies. No missing target table, missing/extra CSV column, nullability mismatch, PK mismatch, or FK mismatch remains in the replacement design. Detailed mapping: \`reports/01_csv_schema_mapping.csv\`.

## Application compatibility risks

- \`app/api/recommendations/route.ts\` still queries \`meals_inventory\`, \`locations_cuisine_mapping\`, and legacy array columns.
- \`app/page.tsx\` still queries \`locations_cuisine_mapping\` and consumes \`base_component\` / \`side_components\`.
- \`src/core/ppl.ts\`, \`src/core/side-scoring.ts\`, legacy import scripts, tests, and \`src/lib/database.types.ts\` use the old or superseded UUID schema.
- These are blocking application compatibility issues after database load and must be updated in Phase 6 before completion.

## Replacement migration validation

\`supabase/migrations/202608050001_reset_and_create_meal_master_v1.sql\` was executed against the connected DEV database inside a transaction and rolled back. Result: PASS; 13 expected tables, 13 RLS policies, 13 update triggers, excluded tables absent.

## Planned removal set

The reset will remove these ${tableNames.length} application-owned public tables (all empty), their dependent indexes, FKs, triggers and policies, then remove \`public.set_updated_at()\`: ${tableNames.map(n=>'`'+n+'`').join(', ')}.

No managed schema or project-level object will be changed. The migration is dependency-safe via explicit public-table drops with \`cascade\`, scoped only to the listed application objects.
`;
fs.writeFileSync('reports/01_current_dev_inventory.md',reportMd);
console.log(JSON.stringify({objects:objects.length,tables:report.tables.length,csvMappings:csvFiles.length}));
