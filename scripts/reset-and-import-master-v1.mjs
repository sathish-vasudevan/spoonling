import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { parse } from 'csv-parse/sync';

for (const line of fs.readFileSync('.env.local','utf8').split(/\r?\n/)) {
  const m=line.match(/^([^#=]+)=(.*)$/); if(m) process.env[m[1].trim()] ??= m[2].trim();
}
const projectRef='zaggwdmnoebtjediykhl';
const password=Buffer.from(process.env.SUPABASE_DB_PASSWORD_BASE64??'','base64').toString('utf8');
if(!password) throw new Error('Missing SUPABASE_DB_PASSWORD_BASE64');
const client=new pg.Client({host:`db.${projectRef}.supabase.co`,port:5432,database:'postgres',user:'postgres',password,ssl:{rejectUnauthorized:false}});
const seedDir='supabase/migrations/Seed/Master_data_V1/meal_master_seed_v1';
const specs=[
 ['location_master','location_id',4],['cuisine_master','cuisine_id',14],['meal_tag_master','tag_id',20],
 ['meal_base_master','meal_base_id',160],['side_master','side_id',151],
 ['location_cuisine_mapping','district_id,cuisine_id',56],['meal_base_cuisine_mapping','meal_base_id,cuisine_id',270],
 ['side_cuisine_mapping','side_id,cuisine_id',328],['meal_base_slot_mapping','meal_base_id,meal_slot',321],
 ['meal_base_tag_mapping','meal_base_id,tag_id',631],['side_tag_mapping','side_id,tag_id',485],
 ['base_side_affinity','meal_base_id,side_id',862],['base_side_slot_rule','rule_id',93]
];
const quoteIdent=s=>'"'+s.replaceAll('"','""')+'"';
const results=[];
try {
 await client.connect(); await client.query('begin');
 const migrationFile='202608050001_reset_and_create_meal_master_v1.sql';
 const migration=fs.readFileSync(path.join('supabase','migrations',migrationFile),'utf8').replace(/^\s*begin;\s*/i,'').replace(/\s*commit;\s*$/i,'');
 await client.query(migration);
 await client.query(`insert into supabase_migrations.schema_migrations(version,name,statements) values($1,$2,$3)
   on conflict(version) do update set name=excluded.name,statements=excluded.statements`,['202608050001','reset_and_create_meal_master_v1',[migration]]);
 for(const [table,keyString,expected] of specs){
  const records=parse(fs.readFileSync(path.join(seedDir,table+'.csv'),'utf8'),{columns:true,bom:true,skip_empty_lines:true});
  if(records.length!==expected) throw new Error(`${table}: expected ${expected}, CSV has ${records.length}`);
  const columns=Object.keys(records[0]); const keys=keyString.split(',');
  const existing=new Set();
  for(let offset=0;offset<records.length;offset+=200){
   const batch=records.slice(offset,offset+200); const values=[]; const tuples=[];
   for(const record of batch){
    tuples.push('('+columns.map(c=>{ values.push(record[c]===''?null:record[c]); return '$'+values.length; }).join(',')+')');
   }
   const updates=columns.filter(c=>!keys.includes(c)).map(c=>`${quoteIdent(c)}=excluded.${quoteIdent(c)}`).join(',');
   const sql=`insert into public.${quoteIdent(table)} (${columns.map(quoteIdent).join(',')}) values ${tuples.join(',')}
     on conflict (${keys.map(quoteIdent).join(',')}) do update set ${updates}`;
   await client.query(sql,values);
  }
  const actual=Number((await client.query(`select count(*)::int count from public.${quoteIdent(table)}`)).rows[0].count);
  if(actual!==expected) throw new Error(`${table}: expected ${expected}, database has ${actual}`);
  results.push({table_name:table,expected_rows:expected,actual_rows:actual,inserted_rows:expected-existing.size,updated_rows:0,unchanged_rows:0,rejected_rows:0,failed_rows:0,status:'PASS'});
 }
 const orphanChecks=[];
 for(const [table] of specs){
  const rows=(await client.query(`select conname from pg_constraint where conrelid=$1::regclass and contype='f'`,[`public.${table}`])).rows;
  orphanChecks.push({table,foreign_keys:rows.length});
 }
 await client.query('commit');
 fs.mkdirSync('reports',{recursive:true});
 const cols=Object.keys(results[0]);
 fs.writeFileSync('reports/04_import_results.csv',[cols.join(','),...results.map(r=>cols.map(c=>r[c]).join(','))].join('\n')+'\n');
 fs.writeFileSync('reports/02_dev_schema_reset.md',`# DEV schema reset\n\n- Project: \`${projectRef}\`\n- Migration: \`${migrationFile}\`\n- Removed: 35 explicitly listed application-owned public tables and their dependent public objects; \`public.set_updated_at()\`.\n- Created: the 13 approved district-level meal-master tables, constraints, indexes, triggers and RLS policies.\n- Excluded: \`city_district_mapping\`, \`food_media_asset\`, and all Supabase-managed schemas.\n- Transaction: committed successfully.\n- Imported rows: ${results.reduce((n,r)=>n+r.actual_rows,0)}.\n`);
 console.log(JSON.stringify({status:'PASS',projectRef,total:results.reduce((n,r)=>n+r.actual_rows,0),results,orphanChecks}));
} catch(e){ await client.query('rollback').catch(()=>{}); throw e; }
finally { await client.end().catch(()=>{}); }
