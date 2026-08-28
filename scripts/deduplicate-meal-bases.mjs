import fs from "node:fs";
import pg from "pg";
for(const line of fs.readFileSync(".env.local","utf8").split(/\r?\n/)){const m=line.match(/^([^#=]+)=(.*)$/);if(m)process.env[m[1].trim()]??=m[2].trim();}
const client=new pg.Client({host:"db.zaggwdmnoebtjediykhl.supabase.co",port:5432,database:"postgres",user:"postgres",password:Buffer.from(process.env.SUPABASE_DB_PASSWORD_BASE64??"","base64").toString("utf8"),ssl:{rejectUnauthorized:false}});
await client.connect();
try{
  await client.query("begin");
  const groups=(await client.query(`select lower(base_name) name,array_agg(base_id order by created_at,base_id) ids
    from meal_base_master group by lower(base_name) having count(*)>1`)).rows;
  let removed=0;
  for(const group of groups){
    const [keep,...duplicates]=group.ids;
    for(const duplicate of duplicates){
      // Newly loaded duplicates have no user history. Refuse destructive merge if they do.
      const usage=(await client.query(`select
        (select count(*) from meal_recommendation where base_id=$1)+
        (select count(*) from meal_history_log where base_id=$1)+
        (select count(*) from meal_interaction_log where base_id=$1)+
        (select count(*) from profile_meal_learning where base_id=$1) count`,[duplicate])).rows[0];
      if(Number(usage.count)>0) throw new Error(`Duplicate ${duplicate} has behavioral data; manual merge required`);
      for(const [table,columns] of [
        ["meal_base_cuisine_mapping",["cuisine_id"]],
        ["meal_base_slot_mapping",["meal_slot"]],
        ["meal_base_tag_mapping",["tag_id"]],
        ["base_side_affinity",["side_id"]],
        ["base_side_slot_rule",["side_category"]],
      ]){
        const identity=columns.map((column)=>`target.${column}=source.${column}`).join(" and ");
        await client.query(`delete from ${table} source using ${table} target where source.base_id=$1 and target.base_id=$2 and ${identity}`,[duplicate,keep]);
        await client.query(`update ${table} set base_id=$2 where base_id=$1`,[duplicate,keep]);
      }
      await client.query("delete from meal_base_master where base_id=$1",[duplicate]); removed++;
    }
  }
  await client.query("commit"); console.log(JSON.stringify({duplicateGroups:groups.length,removed}));
}catch(error){await client.query("rollback");throw error;}finally{await client.end();}
