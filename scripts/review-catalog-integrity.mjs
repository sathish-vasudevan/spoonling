import fs from "node:fs";
import pg from "pg";
for(const line of fs.readFileSync(".env.local","utf8").split(/\r?\n/)){const m=line.match(/^([^#=]+)=(.*)$/);if(m)process.env[m[1].trim()]??=m[2].trim();}
const client=new pg.Client({host:"db.zaggwdmnoebtjediykhl.supabase.co",port:5432,database:"postgres",user:"postgres",password:Buffer.from(process.env.SUPABASE_DB_PASSWORD_BASE64??"","base64").toString("utf8"),ssl:{rejectUnauthorized:false}});
await client.connect();
try{
  const coverage=await client.query(`select c.cuisine_name,count(distinct bcm.base_id)::int bases,
    count(distinct bcm.base_id) filter(where b.diet_type='VEG')::int veg,
    count(distinct bcm.base_id) filter(where b.diet_type='NON_VEG')::int non_veg,
    count(distinct bcm.base_id) filter(where b.diet_type='EGG')::int egg
    from cuisine_master c left join meal_base_cuisine_mapping bcm on bcm.cuisine_id=c.cuisine_id and bcm.is_active and bcm.quality_status='APPROVED'
    left join meal_base_master b on b.base_id=bcm.base_id and b.is_active and b.quality_status='APPROVED'
    where c.is_active group by c.cuisine_id order by c.cuisine_name`);
  console.table(coverage.rows);
  const integrity=await client.query(`select
    (select count(*) from meal_base_master where is_active and quality_status='APPROVED')::int approved_bases,
    (select count(*) from meal_base_master b where b.is_active and b.quality_status='APPROVED' and not exists(select 1 from meal_base_cuisine_mapping m where m.base_id=b.base_id and m.is_active and m.quality_status='APPROVED'))::int missing_cuisine,
    (select count(*) from meal_base_master b where b.is_active and b.quality_status='APPROVED' and not exists(select 1 from meal_base_slot_mapping m where m.base_id=b.base_id and m.is_active and m.quality_status='APPROVED'))::int missing_slots,
    (select count(*) from meal_base_master b where b.is_active and b.quality_status='APPROVED' and not exists(select 1 from base_side_affinity a where a.base_id=b.base_id and a.is_active and a.quality_status='APPROVED'))::int missing_affinities,
    (select count(*) from (select lower(base_name) from meal_base_master group by lower(base_name) having count(*)>1) duplicates)::int duplicate_names,
    (select count(*) from base_side_affinity a left join meal_base_master b on b.base_id=a.base_id left join side_master s on s.side_id=a.side_id where b.base_id is null or s.side_id is null)::int orphan_affinities`);
  console.log("--- Integrity ---"); console.table(integrity.rows);
}finally{await client.end();}
