import fs from "node:fs";
import pg from "pg";

for(const line of fs.readFileSync(".env.local","utf8").split(/\r?\n/)){
  const match=line.match(/^([^#=]+)=(.*)$/); if(match) process.env[match[1].trim()]??=match[2].trim();
}
const client=new pg.Client({host:"db.zaggwdmnoebtjediykhl.supabase.co",port:5432,database:"postgres",user:"postgres",password:Buffer.from(process.env.SUPABASE_DB_PASSWORD_BASE64??"","base64").toString("utf8"),ssl:{rejectUnauthorized:false}});

const meals=[
  // Kerala: broaden NON_VEG across categories so diversity can still return a full batch.
  ["Kerala","Kerala Chicken Curry Rice","RICE_MEAL","NON_VEG",["LUNCH","DINNER"],["Chicken Curry","Fish Fry"]],
  ["Kerala","Kerala Fish Curry Meals","RICE_MEAL","NON_VEG",["LUNCH","DINNER"],["Fish Curry","Fish Fry"]],
  ["Kerala","Malabar Chicken Biryani","BIRYANI","NON_VEG",["LUNCH","DINNER"],["Chicken Curry","Boiled Egg"]],
  ["Kerala","Malabar Mutton Biryani","BIRYANI","NON_VEG",["LUNCH","DINNER"],["Mutton Curry","Boiled Egg"]],
  ["Kerala","Appam with Chicken Stew","TIFFIN","NON_VEG",["BREAKFAST","DINNER"],["Chicken Stew"]],
  ["Kerala","Appam with Egg Curry","TIFFIN","EGG",["BREAKFAST","DINNER"],["Egg Curry"]],
  ["Kerala","Idiyappam with Chicken Curry","TIFFIN","NON_VEG",["BREAKFAST","DINNER"],["Chicken Curry","Chicken Stew"]],
  ["Kerala","Kerala Parotta with Chicken Curry","BREAD","NON_VEG",["LUNCH","DINNER"],["Chicken Curry","Chicken Salna"]],
  ["Kerala","Kerala Parotta with Mutton Curry","BREAD","NON_VEG",["LUNCH","DINNER"],["Mutton Curry","Mutton Salna"]],
  ["Kerala","Prawn Curry Rice","RICE_MEAL","NON_VEG",["LUNCH","DINNER"],["Prawn Curry","Prawn Fry"]],
  ["Kerala","Kappa with Fish Curry","OTHER","NON_VEG",["LUNCH","DINNER"],["Fish Curry","Fish Fry"]],
  ["Kerala","Kerala Chicken Roast Meal","OTHER","NON_VEG",["LUNCH","DINNER"],["Chicken Fry","Pepper Chicken Dry"]],
  // Chettinad.
  ["Chettinad","Chettinad Chicken Rice Meal","RICE_MEAL","NON_VEG",["LUNCH","DINNER"],["Chicken Chettinad","Chicken Varuval"]],
  ["Chettinad","Chettinad Mutton Rice Meal","RICE_MEAL","NON_VEG",["LUNCH","DINNER"],["Mutton Kuzhambu","Mutton Chukka"]],
  ["Chettinad","Chettinad Pepper Chicken Meal","OTHER","NON_VEG",["LUNCH","DINNER"],["Pepper Chicken Gravy","Pepper Chicken Dry"]],
  ["Chettinad","Chettinad Country Chicken Meal","OTHER","NON_VEG",["LUNCH","DINNER"],["Country Chicken Curry","Chicken Varuval"]],
  ["Chettinad","Chettinad Fish Curry Meal","RICE_MEAL","NON_VEG",["LUNCH","DINNER"],["Meen Kuzhambu","Fish Fry"]],
  ["Chettinad","Chettinad Prawn Curry Meal","RICE_MEAL","NON_VEG",["LUNCH","DINNER"],["Prawn Curry","Prawn Fry"]],
  ["Chettinad","Chettinad Egg Curry Meal","RICE_MEAL","EGG",["LUNCH","DINNER"],["Egg Curry","Egg Podimas"]],
  ["Chettinad","Chettinad Vegetable Rice Meal","RICE_MEAL","VEG",["LUNCH","DINNER"],["Vendakkai Mandi","Keerai Kootu"]],
  ["Chettinad","Chettinad Kuzhi Paniyaram","TIFFIN","VEG",["BREAKFAST","DINNER"],["Kara Chutney","Tiffin Sambar"]],
  ["Chettinad","Chettinad Vegetable Kurma Parotta","BREAD","VEG",["LUNCH","DINNER"],["Vegetable Kurma","Vegetable Salna"]],
  ["Chettinad","Chettinad Chicken Biryani","BIRYANI","NON_VEG",["LUNCH","DINNER"],["Chicken Chettinad","Biryani Brinjal Gravy"]],
  ["Chettinad","Chettinad Mutton Biryani","BIRYANI","NON_VEG",["LUNCH","DINNER"],["Mutton Curry","Biryani Brinjal Gravy"]],
  // Andhra / Telugu.
  ["Andhra / Telugu","Andhra Chicken Curry Meals","RICE_MEAL","NON_VEG",["LUNCH","DINNER"],["Chicken Curry","Chicken Fry"]],
  ["Andhra / Telugu","Andhra Mutton Curry Meals","RICE_MEAL","NON_VEG",["LUNCH","DINNER"],["Mutton Curry","Mutton Pepper Fry"]],
  ["Andhra / Telugu","Andhra Fish Curry Meals","RICE_MEAL","NON_VEG",["LUNCH","DINNER"],["Fish Curry","Fish Fry"]],
  ["Andhra / Telugu","Andhra Chicken Biryani","BIRYANI","NON_VEG",["LUNCH","DINNER"],["Chicken Curry","Boiled Egg"]],
  ["Andhra / Telugu","Andhra Egg Curry Rice","RICE_MEAL","EGG",["LUNCH","DINNER"],["Egg Curry","Egg Podimas"]],
  ["Andhra / Telugu","Andhra Pappu Rice Meal","RICE_MEAL","VEG",["LUNCH","DINNER"],["Plain Paruppu","Okra Fry"]],
  ["Andhra / Telugu","Andhra Pulihora","RICE_MEAL","VEG",["BREAKFAST","LUNCH"],["Peanut Chutney","Papad"]],
  ["Andhra / Telugu","Andhra Pesarattu","TIFFIN","VEG",["BREAKFAST","DINNER"],["Ginger Chutney","Tiffin Sambar"]],
  ["Andhra / Telugu","Andhra Punugulu","SNACK","VEG",["EVENING_SNACK"],["Peanut Chutney","Ginger Chutney"]],
  ["Andhra / Telugu","Andhra Vegetable Biryani","BIRYANI","VEG",["LUNCH","DINNER"],["Onion Raita","Vegetable Shorba"]],
  ["Andhra / Telugu","Andhra Gongura Rice","RICE_MEAL","VEG",["LUNCH","DINNER"],["Plain Curd","Papad"]],
  ["Andhra / Telugu","Andhra Chicken Fry Rice","OTHER","NON_VEG",["LUNCH","DINNER"],["Chicken Fry","Pepper Chicken Dry"]],
  // Kongunadu non-vegetarian coverage.
  ["Kongunadu","Kongu Chicken Curry Meal","RICE_MEAL","NON_VEG",["LUNCH","DINNER"],["Country Chicken Curry","Chicken Fry"]],
  ["Kongunadu","Kongu Mutton Kuzhambu Meal","RICE_MEAL","NON_VEG",["LUNCH","DINNER"],["Mutton Kuzhambu","Mutton Chukka"]],
  ["Kongunadu","Kongu Pepper Chicken Meal","OTHER","NON_VEG",["LUNCH","DINNER"],["Pepper Chicken Gravy","Pepper Chicken Dry"]],
  ["Kongunadu","Kongu Chicken Biryani","BIRYANI","NON_VEG",["LUNCH","DINNER"],["Chicken Curry","Onion Raita"]],
  ["Kongunadu","Kongu Mutton Biryani","BIRYANI","NON_VEG",["LUNCH","DINNER"],["Mutton Curry","Onion Raita"]],
  ["Kongunadu","Kongu Fish Curry Meal","RICE_MEAL","NON_VEG",["LUNCH","DINNER"],["Fish Curry","Fish Fry"]],
  ["Kongunadu","Kongu Parotta Chicken Salna","BREAD","NON_VEG",["LUNCH","DINNER"],["Chicken Salna","Chicken Fry"]],
  ["Kongunadu","Kongu Egg Curry Meal","RICE_MEAL","EGG",["LUNCH","DINNER"],["Egg Curry","Egg Podimas"]],
  // Tamil home-style non-vegetarian coverage.
  ["Tamil Home-style","Tamil Chicken Kuzhambu Meal","RICE_MEAL","NON_VEG",["LUNCH","DINNER"],["Chicken Curry","Chicken Fry"]],
  ["Tamil Home-style","Tamil Mutton Kuzhambu Meal","RICE_MEAL","NON_VEG",["LUNCH","DINNER"],["Mutton Kuzhambu","Mutton Chukka"]],
  ["Tamil Home-style","Tamil Meen Kuzhambu Meal","RICE_MEAL","NON_VEG",["LUNCH","DINNER"],["Meen Kuzhambu","Fish Fry"]],
  ["Tamil Home-style","Tamil Nethili Fry Meal","OTHER","NON_VEG",["LUNCH","DINNER"],["Nethili Fry","Rasam"]],
  ["Tamil Home-style","Tamil Prawn Curry Meal","RICE_MEAL","NON_VEG",["LUNCH","DINNER"],["Prawn Curry","Prawn Fry"]],
  ["Tamil Home-style","Tamil Egg Curry Rice Meal","RICE_MEAL","EGG",["LUNCH","DINNER"],["Egg Curry","Egg Podimas"]],
  ["Tamil Home-style","Tamil Chicken Salna Parotta","BREAD","NON_VEG",["LUNCH","DINNER"],["Chicken Salna","Chicken Fry"]],
  ["Tamil Home-style","Tamil Mutton Salna Parotta","BREAD","NON_VEG",["LUNCH","DINNER"],["Mutton Salna","Mutton Chukka"]],
  // North Indian non-vegetarian coverage.
  ["North Indian","North Indian Chicken Curry Rice","RICE_MEAL","NON_VEG",["LUNCH","DINNER"],["Chicken Curry","Kachumber Salad"]],
  ["North Indian","North Indian Mutton Curry Rice","RICE_MEAL","NON_VEG",["LUNCH","DINNER"],["Mutton Curry","Sliced Onion"]],
  ["North Indian","Chicken Curry with Roti","BREAD","NON_VEG",["LUNCH","DINNER"],["Chicken Curry","Green Salad"]],
  ["North Indian","Mutton Curry with Roti","BREAD","NON_VEG",["LUNCH","DINNER"],["Mutton Curry","Sliced Onion"]],
  ["North Indian","North Indian Egg Curry Rice","RICE_MEAL","EGG",["LUNCH","DINNER"],["Egg Curry","Kachumber Salad"]],
  ["North Indian","Pepper Chicken Rice Bowl","OTHER","NON_VEG",["LUNCH","DINNER"],["Pepper Chicken Gravy","Green Salad"]],
  ["North Indian","Chicken Kebab Rice Meal","OTHER","NON_VEG",["LUNCH","DINNER"],["Chicken Fry","Mint Mayonnaise"]],
  ["North Indian","North Indian Chicken Biryani","BIRYANI","NON_VEG",["LUNCH","DINNER"],["Chicken Curry","Onion Raita"]],
];

await client.connect();
try{
  await client.query("begin");
  let inserted=0,updated=0,affinities=0;
  for(const [cuisineName,baseName,category,diet,slots,sideNames] of meals){
    const cuisine=(await client.query("select cuisine_id from cuisine_master where cuisine_name=$1 and is_active",[cuisineName])).rows[0];
    if(!cuisine) throw new Error(`Missing cuisine: ${cuisineName}`);
    let base=(await client.query("select base_id from meal_base_master where lower(base_name)=lower($1) limit 1",[baseName])).rows[0];
    if(!base){
      base=(await client.query(`insert into meal_base_master(base_name,cuisine_id,base_category,diet_type,context_mode,
        base_popularity_score,is_complete_meal,child_friendly,senior_friendly,source_type,quality_status,is_active)
        values($1,$2,$3,$4,'BOTH',65,true,null,null,'MANUAL','APPROVED',true) returning base_id`,[baseName,cuisine.cuisine_id,category,diet])).rows[0]; inserted++;
    }else{
      await client.query(`update meal_base_master set cuisine_id=$2,base_category=$3,diet_type=$4,
        child_friendly=null,senior_friendly=null,quality_status='APPROVED',is_active=true,updated_at=now() where base_id=$1`,[base.base_id,cuisine.cuisine_id,category,diet]); updated++;
    }
    await client.query(`insert into meal_base_cuisine_mapping(base_id,cuisine_id,relationship_type,cuisine_relevance_score,is_primary,source_type,quality_status,is_active)
      values($1,$2,'NATIVE',95,true,'MANUAL','APPROVED',true)
      on conflict(base_id,cuisine_id) do update set relationship_type='NATIVE',cuisine_relevance_score=95,is_primary=true,quality_status='APPROVED',is_active=true,updated_at=now()`,[base.base_id,cuisine.cuisine_id]);
    for(const slot of slots) await client.query(`insert into meal_base_slot_mapping(base_id,meal_slot,slot_relevance_score,is_primary,source_type,quality_status,is_active)
      values($1,$2,90,false,'MANUAL','APPROVED',true) on conflict(base_id,meal_slot) do update set slot_relevance_score=90,quality_status='APPROVED',is_active=true,updated_at=now()`,[base.base_id,slot]);
    let order=1;
    for(const sideName of sideNames){
      const side=(await client.query("select side_id from side_master where side_name=$1 and is_active and quality_status='APPROVED'",[sideName])).rows[0];
      if(!side) throw new Error(`Missing side: ${sideName}`);
      await client.query(`insert into base_side_affinity(base_id,side_id,affinity_score,pairing_type,display_order,is_replaceable,context_mode,source_type,quality_status,is_active)
        values($1,$2,$3,$4,$5,true,'BOTH','MANUAL','APPROVED',true)
        on conflict(base_id,side_id) do update set affinity_score=excluded.affinity_score,pairing_type=excluded.pairing_type,display_order=excluded.display_order,quality_status='APPROVED',is_active=true,updated_at=now()`,[base.base_id,side.side_id,order===1?92:82,order===1?"DEFAULT":"OPTIONAL",order]); affinities++; order++;
    }
  }
  await client.query("commit");
  console.log(JSON.stringify({catalogRows:meals.length,inserted,updated,affinities}));
}catch(error){await client.query("rollback");throw error;}finally{await client.end();}
