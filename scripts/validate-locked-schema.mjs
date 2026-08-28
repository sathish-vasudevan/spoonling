import fs from "node:fs";
import path from "node:path";
import pg from "pg";

for (const line of fs.readFileSync(path.resolve(".env.local"), "utf8").split(/\r?\n/)) {
  const match = line.match(/^([^#=]+)=(.*)$/);
  if (match) process.env[match[1].trim()] ??= match[2].trim();
}
const password = Buffer.from(process.env.SUPABASE_DB_PASSWORD_BASE64 ?? "", "base64").toString("utf8");
if (!password) throw new Error("Missing SUPABASE_DB_PASSWORD_BASE64");
const client = new pg.Client({host:"db.zaggwdmnoebtjediykhl.supabase.co",port:5432,database:"postgres",user:"postgres",password,ssl:{rejectUnauthorized:false}});
const files = [
  "202608020001_reset_application_schema.sql",
  "202608020002_create_locked_schema.sql",
  "202608020003_indexes_and_triggers.sql",
  "202608020004_row_level_security.sql",
];
const unwrapped = (sql) => sql.replace(/^\s*begin;\s*/i, "").replace(/\s*commit;\s*$/i, "");
try {
  await client.connect(); await client.query("begin");
  for (const file of files) await client.query(unwrapped(fs.readFileSync(path.join("supabase","migrations",file),"utf8")));
  const {rows:[summary]} = await client.query(`select
    (select count(*)::int from pg_tables where schemaname='public' and tablename = any($1)) as locked_tables,
    (select count(*)::int from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relrowsecurity and c.relname = any($1)) as rls_tables,
    to_regclass('public.meals_inventory') is null as legacy_absent`, [[
      'location_master','city_district_mapping','cuisine_master','location_cuisine_mapping','meal_base_master','side_master','side_cuisine_mapping','meal_base_cuisine_mapping','base_side_affinity','base_side_slot_rule','meal_base_slot_mapping','meal_tag_master','meal_base_tag_mapping','side_tag_mapping','app_profile','anonymous_sessions','meal_recommendation','meal_recommendation_side','meal_history_log','meal_history_side','meal_interaction_log','profile_meal_learning','profile_cuisine_preference','district_cuisine_popularity','district_base_side_popularity','recommendation_model_config','admin_data_review_queue','food_media_asset','data_import_batch','data_import_record','event_outbox','event_inbox','audit_log','consent_log','privacy_request'
    ]]);
  if (summary.locked_tables !== 35 || summary.rls_tables !== 35 || !summary.legacy_absent) throw new Error(`Schema invariant failed: ${JSON.stringify(summary)}`);
  const reject = async (name, sql) => { await client.query(`savepoint ${name}`); try { await client.query(sql); } catch { await client.query(`rollback to savepoint ${name}`); return true; } throw new Error(`${name} was not rejected`); };
  await client.query(`
    insert into location_master(location_id,state_code,state_name,district_name) values('10000000-0000-0000-0000-000000000001','TN','Tamil Nadu','Test District');
    insert into cuisine_master(cuisine_id,cuisine_name,cuisine_scope) values('20000000-0000-0000-0000-000000000001','Test Cuisine','LOCAL'),('20000000-0000-0000-0000-000000000002','Test Cuisine Two','REGIONAL');
    insert into meal_base_master(base_id,base_name,cuisine_id,base_category,diet_type,context_mode) values('30000000-0000-0000-0000-000000000001','Test Base','20000000-0000-0000-0000-000000000001','OTHER','VEG','BOTH');
    insert into side_master(side_id,side_name,side_category,diet_type,context_mode) values
      ('40000000-0000-0000-0000-000000000001','Test Side One','OTHER','VEG','BOTH'),('40000000-0000-0000-0000-000000000002','Test Side Two','OTHER','VEG','BOTH');
    insert into app_profile(profile_id) values('50000000-0000-0000-0000-000000000001');
    insert into anonymous_sessions(session_token,profile_id) values('60000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001');
    insert into meal_recommendation(recommendation_id,profile_id,session_token,base_id,model_version,ranking_strategy) values('70000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','test','validator');
    insert into meal_recommendation_side(recommendation_id,side_id,selection_source,display_order) values
      ('70000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','DEFAULT',1),('70000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SYSTEM_ADDED',2);
    insert into meal_interaction_log(profile_id,recommendation_id,base_id,event_type) values('50000000-0000-0000-0000-000000000001','70000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','SHOWN');
    insert into event_outbox(event_type,aggregate_type,aggregate_id,payload) values('recommendation.shown','meal_recommendation','70000000-0000-0000-0000-000000000001','{}');
    insert into event_inbox(event_id,consumer_name,event_type) values('80000000-0000-0000-0000-000000000001','validator','TEST');
    insert into meal_base_cuisine_mapping(base_id,cuisine_id,is_primary) values('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',true);
    insert into meal_base_slot_mapping(base_id,meal_slot,is_primary) values('30000000-0000-0000-0000-000000000001','ANYTIME',true);
    insert into food_media_asset(entity_type,base_id,asset_url,quality_status,is_primary) values('BASE','30000000-0000-0000-0000-000000000001','https://example.invalid/one','APPROVED',true);
  `);
  await reject('duplicate_inbox',"insert into event_inbox(event_id,consumer_name,event_type) values('80000000-0000-0000-0000-000000000001','validator','TEST')");
  await reject('duplicate_primary_cuisine',"insert into meal_base_cuisine_mapping(base_id,cuisine_id,is_primary) values('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002',true)");
  await reject('duplicate_primary_slot',"insert into meal_base_slot_mapping(base_id,meal_slot,is_primary) values('30000000-0000-0000-0000-000000000001','LUNCH',true)");
  await reject('duplicate_primary_image',"insert into food_media_asset(entity_type,base_id,asset_url,quality_status,is_primary) values('BASE','30000000-0000-0000-0000-000000000001','https://example.invalid/two','APPROVED',true)");
  await client.query("set local role anon");
  await reject('public_master_write',"insert into cuisine_master(cuisine_name,cuisine_scope) values('Forbidden','GLOBAL')");
  await client.query("reset role");
  console.log(JSON.stringify({...summary,anonymous_flow:true,multi_side_recommendation:true,interaction_and_outbox:true,partial_uniques:true,duplicate_inbox_rejected:true,public_master_write_blocked:true}));
} finally { await client.query("rollback").catch(()=>{}); await client.end().catch(()=>{}); }
