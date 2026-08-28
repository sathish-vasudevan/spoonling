import fs from "node:fs";
import pg from "pg";
for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const match = line.match(/^([^#=]+)=(.*)$/); if (match) process.env[match[1].trim()] ??= match[2].trim();
}
const password = Buffer.from(process.env.SUPABASE_DB_PASSWORD_BASE64 ?? "", "base64").toString("utf8");
const client = new pg.Client({host:"db.zaggwdmnoebtjediykhl.supabase.co",port:5432,database:"postgres",user:"postgres",password,ssl:{rejectUnauthorized:false}});
const sql = fs.readFileSync("supabase/migrations/202608050001_reset_and_create_meal_master_v1.sql","utf8")
  .replace(/^\s*begin;\s*/i, "").replace(/\s*commit;\s*$/i, "");
const expected = ['location_master','cuisine_master','meal_tag_master','meal_base_master','side_master','location_cuisine_mapping','meal_base_cuisine_mapping','side_cuisine_mapping','meal_base_slot_mapping','meal_base_tag_mapping','side_tag_mapping','base_side_affinity','base_side_slot_rule'];
try {
  await client.connect(); await client.query('begin'); await client.query(sql);
  const tables=(await client.query("select tablename from pg_tables where schemaname='public' order by 1")).rows.map(r=>r.tablename);
  const policies=Number((await client.query("select count(*) count from pg_policies where schemaname='public'")).rows[0].count);
  const triggers=Number((await client.query("select count(*) count from information_schema.triggers where trigger_schema='public'")).rows[0].count);
  if (JSON.stringify(tables)!==JSON.stringify([...expected].sort())) throw new Error(`unexpected tables: ${tables}`);
  if (policies!==13 || triggers!==13) throw new Error(`expected 13 policies/triggers, got ${policies}/${triggers}`);
  console.log(JSON.stringify({status:'PASS',transactionRolledBack:true,tables:tables.length,policies,triggers}));
} finally { await client.query('rollback').catch(()=>{}); await client.end().catch(()=>{}); }
