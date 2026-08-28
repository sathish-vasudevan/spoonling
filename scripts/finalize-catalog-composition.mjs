import fs from "node:fs";
import pg from "pg";
for(const line of fs.readFileSync(".env.local","utf8").split(/\r?\n/)){const m=line.match(/^([^#=]+)=(.*)$/);if(m)process.env[m[1].trim()]??=m[2].trim();}
const client=new pg.Client({host:"db.zaggwdmnoebtjediykhl.supabase.co",port:5432,database:"postgres",user:"postgres",password:Buffer.from(process.env.SUPABASE_DB_PASSWORD_BASE64??"","base64").toString("utf8"),ssl:{rejectUnauthorized:false}});
await client.connect();
try{
  await client.query(`update meal_base_master set child_friendly=null,senior_friendly=null,updated_at=now()
    where source_type='MANUAL' and quality_status='APPROVED'`);
  const result=await client.query(`insert into base_side_slot_rule(base_id,side_category,minimum_count,default_count,auto_maximum_count,display_order,is_user_addable,is_active)
    select a.base_id,s.side_category,0,
      least(1,count(*) filter(where a.pairing_type in('REQUIRED','DEFAULT')))::int,
      greatest(1,count(*))::int,row_number() over(partition by a.base_id order by min(a.display_order))::int,true,true
    from base_side_affinity a join side_master s on s.side_id=a.side_id
    join meal_base_master b on b.base_id=a.base_id
    where b.source_type='MANUAL' and b.is_active and b.quality_status='APPROVED'
      and a.is_active and a.quality_status='APPROVED'
    group by a.base_id,s.side_category
    on conflict(base_id,side_category) do update set default_count=excluded.default_count,
      auto_maximum_count=excluded.auto_maximum_count,display_order=excluded.display_order,is_active=true,updated_at=now()
    returning slot_rule_id`);
  console.log(JSON.stringify({compositionRulesUpserted:result.rowCount}));
}finally{await client.end();}
