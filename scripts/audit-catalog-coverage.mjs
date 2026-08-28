import fs from "node:fs";
import pg from "pg";

for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const match = line.match(/^([^#=]+)=(.*)$/);
  if (match) process.env[match[1].trim()] ??= match[2].trim();
}
const client = new pg.Client({
  host:"db.zaggwdmnoebtjediykhl.supabase.co",port:5432,database:"postgres",user:"postgres",
  password:Buffer.from(process.env.SUPABASE_DB_PASSWORD_BASE64??"","base64").toString("utf8"),
  ssl:{rejectUnauthorized:false},
});
await client.connect();
try {
  const coverage=await client.query(`
    select c.cuisine_name,b.diet_type,s.meal_slot,count(distinct b.base_id)::int meal_count
    from cuisine_master c
    left join meal_base_cuisine_mapping bcm on bcm.cuisine_id=c.cuisine_id and bcm.is_active and bcm.quality_status='APPROVED'
    left join meal_base_master b on b.base_id=bcm.base_id and b.is_active and b.quality_status='APPROVED'
    left join meal_base_slot_mapping s on s.base_id=b.base_id and s.is_active and s.quality_status='APPROVED'
    where c.is_active group by c.cuisine_name,b.diet_type,s.meal_slot
    order by c.cuisine_name,b.diet_type,s.meal_slot`);
  console.table(coverage.rows);
  const kerala=await client.query(`
    select b.base_name,b.base_category,b.diet_type,
      string_agg(distinct s.meal_slot,', ' order by s.meal_slot) slots,
      count(distinct a.side_id)::int approved_sides
    from cuisine_master c join meal_base_cuisine_mapping bcm on bcm.cuisine_id=c.cuisine_id
    join meal_base_master b on b.base_id=bcm.base_id
    left join meal_base_slot_mapping s on s.base_id=b.base_id and s.is_active and s.quality_status='APPROVED'
    left join base_side_affinity a on a.base_id=b.base_id and a.is_active and a.quality_status='APPROVED'
    where c.cuisine_name='Kerala' and c.is_active and bcm.is_active and bcm.quality_status='APPROVED'
      and b.is_active and b.quality_status='APPROVED'
    group by b.base_id order by b.diet_type,b.base_name`);
  console.log("--- Kerala catalogue ---");
  console.table(kerala.rows);
  const duplicates=await client.query(`select lower(base_name) normalized_name,count(*)::int copies
    from meal_base_master group by lower(base_name) having count(*)>1 order by normalized_name`);
  console.log("--- Duplicate base names ---");
  console.table(duplicates.rows);
} finally { await client.end(); }
