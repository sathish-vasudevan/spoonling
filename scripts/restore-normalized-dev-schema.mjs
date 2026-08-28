import fs from "node:fs";
import pg from "pg";

for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const match = line.match(/^([^#=]+)=(.*)$/);
  if (match) process.env[match[1].trim()] ??= match[2].trim();
}

const client = new pg.Client({
  host: "db.zaggwdmnoebtjediykhl.supabase.co",
  port: 5432,
  database: "postgres",
  user: "postgres",
  password: Buffer.from(process.env.SUPABASE_DB_PASSWORD_BASE64 ?? "", "base64").toString("utf8"),
  ssl: { rejectUnauthorized: false },
});

const legacyTables = [
  "location_master", "cuisine_master", "meal_tag_master", "meal_base_master", "side_master",
  "location_cuisine_mapping", "meal_base_cuisine_mapping", "side_cuisine_mapping",
  "meal_base_slot_mapping", "meal_base_tag_mapping", "side_tag_mapping", "base_side_affinity",
  "base_side_slot_rule",
];

const transformSql = `
begin;
insert into public.location_master(country_code,state_code,state_name,district_code,district_name,is_active)
select country_code,state_code,state_name,district_code,district_name,status='active'
from dev_legacy_backup_20260808.location_master;

insert into public.city_district_mapping(city_name,district_location_id,alternate_names,is_active)
select district_name,location_id,array[district_name],is_active from public.location_master;

insert into public.cuisine_master(cuisine_name,cuisine_group,cuisine_scope,is_active)
select cuisine_name,null,
  case cuisine_scope when 'global' then 'GLOBAL' when 'fusion' then 'FUSION'
    when 'regional' then 'REGIONAL' when 'subregional' then 'LOCAL'
    when 'tradition' then 'LOCAL' else 'NATIONAL' end,
  status='active'
from dev_legacy_backup_20260808.cuisine_master;

insert into public.location_cuisine_mapping(location_id,cuisine_id,relationship_type,base_relevance_score,is_featured,is_active)
select location.location_id,cuisine.cuisine_id,
  case when old.is_native then 'NATIVE' when old.relevance_score>=70 then 'POPULAR' else 'AVAILABLE' end,
  old.relevance_score,old.relevance_score>=80,old.status='active'
from dev_legacy_backup_20260808.location_cuisine_mapping old
join dev_legacy_backup_20260808.location_master old_location on old_location.location_id=old.district_id
join public.location_master location on location.district_code=old_location.district_code
join dev_legacy_backup_20260808.cuisine_master old_cuisine on old_cuisine.cuisine_id=old.cuisine_id
join public.cuisine_master cuisine on lower(cuisine.cuisine_name)=lower(old_cuisine.cuisine_name);

insert into public.meal_tag_master(tag_code,tag_name,tag_category,description,is_filterable,is_rankable,is_active)
select tag_code,tag_name,
  case when upper(tag_category) in('MOOD','NUTRITION_STYLE','COOKING_STYLE','OCCASION','CONVENIENCE','TRADITION','EXPERIENCE','OTHER')
    then upper(tag_category) else 'OTHER' end,
  description,true,true,status='active'
from dev_legacy_backup_20260808.meal_tag_master;

insert into public.meal_base_master(base_name,cuisine_id,base_category,diet_type,context_mode,
  base_popularity_score,is_complete_meal,child_friendly,senior_friendly,source_type,quality_status,is_active)
select old.meal_base_name,cuisine.cuisine_id,
  case old.meal_base_type when 'tiffin' then 'TIFFIN' when 'biryani' then 'BIRYANI'
    when 'noodles' then 'NOODLES' when 'snack' then 'SNACK' when 'bread' then 'BREAD'
    when 'parotta' then 'BREAD' when 'rice' then 'RICE_MEAL' when 'mixed_rice' then 'RICE_MEAL'
    when 'fried_rice' then 'RICE_MEAL' when 'bowl' then 'RICE_MEAL'
    when 'north_indian_meal' then 'OTHER' else 'OTHER' end,
  case when old.vegetarian_flag then 'VEG' else 'NON_VEG' end,'BOTH',50,false,
  exists(select 1 from dev_legacy_backup_20260808.meal_base_tag_mapping map
    join dev_legacy_backup_20260808.meal_tag_master tag on tag.tag_id=map.tag_id
    where map.meal_base_id=old.meal_base_id and tag.tag_code in('CHILD_FRIENDLY','TAG_CHILD_FRIENDLY') and map.status='active'),
  exists(select 1 from dev_legacy_backup_20260808.meal_base_tag_mapping map
    join dev_legacy_backup_20260808.meal_tag_master tag on tag.tag_id=map.tag_id
    where map.meal_base_id=old.meal_base_id and tag.tag_code in('SENIOR_FRIENDLY','TAG_SENIOR_FRIENDLY') and map.status='active'),
  'IMPORT','APPROVED',old.status='active'
from dev_legacy_backup_20260808.meal_base_master old
join dev_legacy_backup_20260808.meal_base_cuisine_mapping old_map
  on old_map.meal_base_id=old.meal_base_id and old_map.is_primary and old_map.status='active'
join dev_legacy_backup_20260808.cuisine_master old_cuisine on old_cuisine.cuisine_id=old_map.cuisine_id
join public.cuisine_master cuisine on lower(cuisine.cuisine_name)=lower(old_cuisine.cuisine_name);

insert into public.side_master(side_name,side_category,diet_type,context_mode,side_popularity_score,
  source_type,quality_status,is_active)
select side_name,
  case when upper(side_category) in('CURRY','GRAVY','CHUTNEY','CONDIMENT','FRY','PORIYAL','KOOTU','RAITA','CRUNCH','ADD_ON','SOUP','OTHER')
    then upper(side_category) else 'OTHER' end,
  case when vegetarian_flag then 'VEG' else 'NON_VEG' end,'BOTH',50,'IMPORT','APPROVED',status='active'
from dev_legacy_backup_20260808.side_master;

insert into public.meal_base_cuisine_mapping(base_id,cuisine_id,relationship_type,cuisine_relevance_score,
  is_primary,source_type,quality_status,is_active)
select base.base_id,cuisine.cuisine_id,case when old.is_primary then 'NATIVE' else 'ASSOCIATED' end,
  old.relevance_score,old.is_primary,'IMPORT','APPROVED',old.status='active'
from dev_legacy_backup_20260808.meal_base_cuisine_mapping old
join dev_legacy_backup_20260808.meal_base_master old_base on old_base.meal_base_id=old.meal_base_id
join public.meal_base_master base on lower(base.base_name)=lower(old_base.meal_base_name)
join dev_legacy_backup_20260808.cuisine_master old_cuisine on old_cuisine.cuisine_id=old.cuisine_id
join public.cuisine_master cuisine on lower(cuisine.cuisine_name)=lower(old_cuisine.cuisine_name);

insert into public.side_cuisine_mapping(side_id,cuisine_id,relationship_type,cuisine_relevance_score,is_primary,is_active)
select side.side_id,cuisine.cuisine_id,case when old.is_primary then 'NATIVE' else 'ASSOCIATED' end,
  old.relevance_score,old.is_primary,old.status='active'
from dev_legacy_backup_20260808.side_cuisine_mapping old
join dev_legacy_backup_20260808.side_master old_side on old_side.side_id=old.side_id
join public.side_master side on lower(side.side_name)=lower(old_side.side_name)
join dev_legacy_backup_20260808.cuisine_master old_cuisine on old_cuisine.cuisine_id=old.cuisine_id
join public.cuisine_master cuisine on lower(cuisine.cuisine_name)=lower(old_cuisine.cuisine_name);

insert into public.meal_base_slot_mapping(base_id,meal_slot,slot_relevance_score,is_primary,source_type,quality_status,is_active)
select base.base_id,upper(old.meal_slot),old.applicability_score,old.is_default_slot,'IMPORT','APPROVED',old.status='active'
from dev_legacy_backup_20260808.meal_base_slot_mapping old
join dev_legacy_backup_20260808.meal_base_master old_base on old_base.meal_base_id=old.meal_base_id
join public.meal_base_master base on lower(base.base_name)=lower(old_base.meal_base_name);

insert into public.meal_base_tag_mapping(base_id,tag_id,tag_weight,source_type,quality_status,is_active)
select base.base_id,tag.tag_id,least(1,old.tag_value/100.0),'IMPORT','APPROVED',old.status='active'
from dev_legacy_backup_20260808.meal_base_tag_mapping old
join dev_legacy_backup_20260808.meal_base_master old_base on old_base.meal_base_id=old.meal_base_id
join public.meal_base_master base on lower(base.base_name)=lower(old_base.meal_base_name)
join dev_legacy_backup_20260808.meal_tag_master old_tag on old_tag.tag_id=old.tag_id
join public.meal_tag_master tag on tag.tag_code=old_tag.tag_code;

insert into public.side_tag_mapping(side_id,tag_id,tag_weight,source_type,quality_status,is_active)
select side.side_id,tag.tag_id,least(1,old.tag_value/100.0),'IMPORT','APPROVED',old.status='active'
from dev_legacy_backup_20260808.side_tag_mapping old
join dev_legacy_backup_20260808.side_master old_side on old_side.side_id=old.side_id
join public.side_master side on lower(side.side_name)=lower(old_side.side_name)
join dev_legacy_backup_20260808.meal_tag_master old_tag on old_tag.tag_id=old.tag_id
join public.meal_tag_master tag on tag.tag_code=old_tag.tag_code;

insert into public.base_side_affinity(base_id,side_id,affinity_score,pairing_type,display_order,
  is_replaceable,context_mode,source_type,quality_status,is_active)
select base.base_id,side.side_id,greatest(1,old.affinity_score),
  case when old.is_default_side then 'DEFAULT' else 'OPTIONAL' end,
  row_number() over(partition by base.base_id order by old.is_default_side desc,old.affinity_score desc),
  not old.is_default_side,'BOTH','IMPORT','APPROVED',old.status='active'
from dev_legacy_backup_20260808.base_side_affinity old
join dev_legacy_backup_20260808.meal_base_master old_base on old_base.meal_base_id=old.meal_base_id
join public.meal_base_master base on lower(base.base_name)=lower(old_base.meal_base_name)
join dev_legacy_backup_20260808.side_master old_side on old_side.side_id=old.side_id
join public.side_master side on lower(side.side_name)=lower(old_side.side_name);

insert into public.base_side_slot_rule(base_id,side_category,minimum_count,default_count,auto_maximum_count,display_order,is_active)
select affinity.base_id,side.side_category,0,
  least(1,count(*) filter(where affinity.pairing_type='DEFAULT')),
  greatest(1,count(*)),row_number() over(partition by affinity.base_id order by side.side_category),true
from public.base_side_affinity affinity join public.side_master side on side.side_id=affinity.side_id
where affinity.is_active group by affinity.base_id,side.side_category;

insert into public.district_cuisine_popularity(district_location_id,cuisine_id,popularity_score,trend_score,confidence_score)
select location_id,cuisine_id,base_relevance_score/100.0,case when is_featured then .1 else 0 end,50
from public.location_cuisine_mapping where is_active;

insert into public.recommendation_model_config(model_name,model_version,strategy_type,weight_config,
  rule_config,exploration_rate,minimum_confidence,is_active)
values('spoonling-ppl','ppl-v2','HYBRID','{"base":0.55,"slot":0.30,"location":0.15}'::jsonb,
  '{"uniqueBase":true}'::jsonb,.05,30,true);
commit;
`;

await client.connect();
try {
  await client.query("begin");
  await client.query("drop schema if exists dev_legacy_backup_20260808 cascade");
  await client.query("create schema dev_legacy_backup_20260808");
  for (const table of legacyTables) {
    await client.query(`create table dev_legacy_backup_20260808.${table} as table public.${table}`);
  }
  await client.query("commit");
  console.log("Backup created: dev_legacy_backup_20260808");

  for (const file of [
    "supabase/migrations/202608020001_reset_application_schema.sql",
    "supabase/migrations/202608020002_create_locked_schema.sql",
    "supabase/migrations/202608020003_indexes_and_triggers.sql",
    "supabase/migrations/202608020004_row_level_security.sql",
  ]) {
    await client.query(fs.readFileSync(file, "utf8"));
    console.log(`Applied ${file}`);
  }
  await client.query(transformSql);
  console.log("Legacy master data transformed into normalized schema");

  const counts = await client.query(`
    select 'locations' entity,count(*)::int count from location_master union all
    select 'cities',count(*)::int from city_district_mapping union all
    select 'cuisines',count(*)::int from cuisine_master union all
    select 'bases',count(*)::int from meal_base_master union all
    select 'sides',count(*)::int from side_master union all
    select 'affinities',count(*)::int from base_side_affinity
  `);
  console.table(counts.rows);
} catch (error) {
  console.error(error);
  console.error("The pre-reset data remains recoverable in dev_legacy_backup_20260808 if backup creation completed.");
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
