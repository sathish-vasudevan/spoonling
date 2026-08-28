import fs from "node:fs";
import pg from "pg";

for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const match = line.match(/^([^#=]+)=(.*)$/);
  if (match) process.env[match[1].trim()] ??= match[2].trim();
}

const sourceReference = "GOLDEN_BREAKFAST_NONVEG_V1_2026-08-09";
const sources = [
  "https://gyansanchay.csjmu.ac.in/wp-content/uploads/2021/11/tamil-nadu-and-chettinad-cuisine.pdf",
  "https://www.uou.ac.in/sites/default/files/slm/BHM-602AT.pdf",
  "https://kadapa.ap.gov.in/culinary-delight/culinary-breakfast/",
  "https://andhraportal.org/culinary-tour-of-andhra/",
  "https://food.ndtv.com/lists/10-best-south-indian-breakfast-recipes-1233442",
];

// A base is a complete, orderable combination. Slots describe observed meal usage,
// not every time at which the ingredients could technically be eaten.
const meals = [
  ["Chettinad", "Chettinad Kari Dosai", "TIFFIN", ["Mutton Kuzhambu", "Kara Chutney"], 88, "SPICY"],
  ["Chettinad", "Chettinad Idiyappam with Chicken Curry", "TIFFIN", ["Chicken Chettinad", "Coconut Chutney"], 84, "SPICY"],
  ["Chettinad", "Chettinad Kal Dosai with Mutton Kuzhambu", "TIFFIN", ["Mutton Kuzhambu", "Kara Chutney"], 82, "SPICY"],
  ["Chettinad", "Chettinad Appam with Chicken Curry", "TIFFIN", ["Chicken Chettinad", "Coconut Chutney"], 80, "SPICY"],
  ["Andhra / Telugu", "Andhra Dosa with Kodi Kura", "TIFFIN", ["Country Chicken Curry", "Peanut Chutney"], 82, "SPICY"],
  ["Andhra / Telugu", "Andhra Idli with Kodi Kura", "TIFFIN", ["Country Chicken Curry", "Ginger Chutney"], 80, "SPICY"],
  ["Andhra / Telugu", "Andhra Egg Dosa", "TIFFIN", ["Egg Podimas", "Peanut Chutney"], 84, "CONTAINS_EGG"],
  ["Kongunadu", "Kongu Kari Dosai", "TIFFIN", ["Mutton Kuzhambu", "Onion Tomato Chutney"], 84, "SPICY"],
  ["Kongunadu", "Kongu Sandhagai with Chicken Curry", "TIFFIN", ["Country Chicken Curry", "Coconut Chutney"], 78, "SPICY"],
  ["Kongunadu", "Kongu Kal Dosai with Chicken Salna", "TIFFIN", ["Chicken Salna", "Kara Chutney"], 80, "SPICY"],
  ["Tamil Home-style", "Idiyappam with Mutton Paya", "TIFFIN", ["Mutton Paya", "Coconut Chutney"], 90, "COMFORT_FOOD"],
  ["Tamil Home-style", "Appam with Mutton Paya", "TIFFIN", ["Mutton Paya", "Coconut Chutney"], 88, "COMFORT_FOOD"],
  ["Tamil Home-style", "Dosai with Chicken Kuzhambu", "TIFFIN", ["Chicken Curry", "Kara Chutney"], 84, "SPICY"],
  ["Tamil Home-style", "Idli with Mutton Kuzhambu", "TIFFIN", ["Mutton Kuzhambu", "Coconut Chutney"], 82, "SPICY"],
  ["Mughlai & Biryani", "Nihari with Khameeri Roti", "BREAD", ["Nihari", "Sliced Onion"], 86, "HEAVY_MEAL"],
  ["Mughlai & Biryani", "Mutton Keema Paratha", "BREAD", ["Mutton Keema", "Plain Curd"], 84, "HIGH_PROTEIN_POTENTIAL"],
  ["Mughlai & Biryani", "Chicken Keema Paratha", "BREAD", ["Chicken Keema", "Plain Curd"], 80, "HIGH_PROTEIN_POTENTIAL"],
  ["North Indian", "Egg Bhurji with Paratha", "BREAD", ["Egg Podimas", "Plain Curd"], 84, "CONTAINS_EGG"],
  ["North Indian", "Chicken Keema Paratha", "BREAD", ["Chicken Keema", "Plain Curd"], 78, "HIGH_PROTEIN_POTENTIAL"],
  ["North Indian", "Mutton Keema with Roti", "BREAD", ["Mutton Keema", "Sliced Onion"], 76, "HIGH_PROTEIN_POTENTIAL"],
  ["Kerala", "Puttu with Chicken Curry", "TIFFIN", ["Chicken Curry", "Kadala Curry"], 86, "STEAMED"],
  ["Kerala", "Appam with Fish Molee", "TIFFIN", ["Fish Molee", "Coconut Chutney"], 82, "MILD"],
  ["Tamil Muslim", "Idiyappam with Mutton Paya", "TIFFIN", ["Mutton Paya", "Coconut Chutney"], 92, "COMFORT_FOOD"],
  ["Tamil Muslim", "Bun with Mutton Paya", "BREAD", ["Mutton Paya", "Sliced Onion"], 86, "HEAVY_MEAL"],
  ["Tamil Tiffin", "Muttai Dosai", "TIFFIN", ["Egg Podimas", "Kara Chutney"], 90, "CONTAINS_EGG"],
  ["Tamil Tiffin", "Idiyappam with Chicken Salna", "TIFFIN", ["Chicken Salna", "Coconut Chutney"], 84, "COMFORT_FOOD"],
  ["Continental / Café", "Chicken Breakfast Sandwich", "BREAD", ["Omelette", "Coleslaw"], 78, "PORTABLE"],
  ["Continental / Café", "Chicken Sausage and Eggs", "OTHER", ["Omelette", "Coleslaw"], 76, "HIGH_PROTEIN_POTENTIAL"],
  ["Indian Street Food & Chaat", "Chicken Keema Pav", "BREAD", ["Chicken Keema", "Sliced Onion"], 78, "PORTABLE"],
  ["Indian Street Food & Chaat", "Mutton Keema Pav", "BREAD", ["Mutton Keema", "Sliced Onion"], 76, "PORTABLE"],
];

const newSides = [
  ["Mutton Paya", "GRAVY", "NON_VEG", 82, "MEDIUM", "MEDIUM", true],
  ["Nihari", "GRAVY", "NON_VEG", 82, "MEDIUM", "MEDIUM", true],
  ["Chicken Keema", "GRAVY", "NON_VEG", 78, "MEDIUM", "MEDIUM", false],
  ["Mutton Keema", "GRAVY", "NON_VEG", 80, "MEDIUM", "MEDIUM", false],
  ["Fish Molee", "GRAVY", "NON_VEG", 78, "SOFT", "MILD", false],
];

const client = new pg.Client({
  host: "db.zaggwdmnoebtjediykhl.supabase.co", port: 5432, database: "postgres", user: "postgres",
  password: Buffer.from(process.env.SUPABASE_DB_PASSWORD_BASE64 ?? "", "base64").toString("utf8"),
  ssl: { rejectUnauthorized: false },
});

await client.connect();
try {
  await client.query("begin");
  const batch = (await client.query(`insert into data_import_batch(batch_name,source_type,source_file_name,source_reference,entity_type,
    batch_status,total_record_count,valid_record_count,invalid_record_count,published_record_count,started_at,completed_at)
    values($1,'MIGRATION',$2,$3,'BREAKFAST_CATALOG_DELTA','COMPLETED',$4,$4,0,$4,now(),now()) returning batch_id`,
    ["Governed Chennai non-veg breakfast golden delta v1", "scripts/apply-breakfast-nonveg-golden-delta.mjs", sourceReference, meals.length])).rows[0];

  const cuisineIds = new Map((await client.query("select cuisine_name,cuisine_id from cuisine_master where is_active")).rows.map(r => [r.cuisine_name, r.cuisine_id]));
  for (const [name, category, diet, popularity, texture, spice, bones] of newSides) {
    const existing = (await client.query("select side_id from side_master where lower(side_name)=lower($1) limit 1", [name])).rows[0];
    if (!existing) await client.query(`insert into side_master(side_name,side_category,diet_type,context_mode,side_popularity_score,
      texture_level,spice_level,oil_level,sodium_level,contains_bones,choking_risk_level,easy_to_digest,child_friendly,senior_friendly,
      source_type,quality_status,is_active) values($1,$2,$3,'BOTH',$4,$5,$6,'MEDIUM','MEDIUM',$7,'LOW',null,null,null,'MANUAL','APPROVED',true)`,
      [name, category, diet, popularity, texture, spice, bones]);
  }

  let created = 0;
  for (let i = 0; i < meals.length; i++) {
    const [cuisineName, baseName, category, sideNames, popularity, characteristicTag] = meals[i];
    const dietType = characteristicTag === "CONTAINS_EGG" ? "EGG" : "NON_VEG";
    const cuisineId = cuisineIds.get(cuisineName);
    if (!cuisineId) throw new Error(`Missing cuisine ${cuisineName}`);
    let base = (await client.query("select base_id from meal_base_master where lower(base_name)=lower($1) and cuisine_id=$2 limit 1", [baseName, cuisineId])).rows[0];
    if (!base) {
      base = (await client.query(`insert into meal_base_master(base_name,cuisine_id,base_category,diet_type,context_mode,base_popularity_score,
        is_complete_meal,texture_level,spice_level,oil_level,sodium_level,contains_bones,choking_risk_level,easy_to_digest,
        child_friendly,senior_friendly,source_type,quality_status,is_active)
        values($1,$2,$3,$4,'BOTH',$5,true,'MIXED','MEDIUM','MEDIUM','MEDIUM',false,'LOW',null,null,null,'MANUAL','APPROVED',true) returning base_id`,
        [baseName, cuisineId, category, dietType, popularity])).rows[0];
      created++;
    } else {
      await client.query(`update meal_base_master set base_category=$2,diet_type=$3,base_popularity_score=$4,
        quality_status='APPROVED',is_active=true,updated_at=now() where base_id=$1`, [base.base_id, category, dietType, popularity]);
    }
    await client.query(`insert into meal_base_cuisine_mapping(base_id,cuisine_id,relationship_type,cuisine_relevance_score,is_primary,source_type,quality_status,is_active)
      values($1,$2,'NATIVE',95,true,'MANUAL','APPROVED',true) on conflict(base_id,cuisine_id) do update set
      relationship_type='NATIVE',cuisine_relevance_score=95,is_primary=true,source_type='MANUAL',quality_status='APPROVED',is_active=true,updated_at=now()`, [base.base_id, cuisineId]);
    await client.query(`insert into meal_base_slot_mapping(base_id,meal_slot,slot_relevance_score,is_primary,source_type,quality_status,is_active)
      values($1,'BREAKFAST',95,true,'MANUAL','APPROVED',true) on conflict(base_id,meal_slot) do update set
      slot_relevance_score=95,is_primary=true,source_type='MANUAL',quality_status='APPROVED',is_active=true,updated_at=now()`, [base.base_id]);

    let displayOrder = 1;
    for (const sideName of sideNames) {
      const side = (await client.query("select side_id from side_master where lower(side_name)=lower($1) and is_active and quality_status='APPROVED'", [sideName])).rows[0];
      if (!side) throw new Error(`Missing approved side ${sideName}`);
      await client.query(`insert into side_cuisine_mapping(side_id,cuisine_id,relationship_type,cuisine_relevance_score,is_primary,is_active)
        values($1,$2,'COMMON',85,false,true) on conflict(side_id,cuisine_id) do update set cuisine_relevance_score=greatest(side_cuisine_mapping.cuisine_relevance_score,85),is_active=true,updated_at=now()`, [side.side_id, cuisineId]);
      await client.query(`insert into base_side_affinity(base_id,side_id,affinity_score,pairing_type,display_order,is_replaceable,context_mode,source_type,quality_status,is_active)
        values($1,$2,$3,$4,$5,true,'BOTH','MANUAL','APPROVED',true) on conflict(base_id,side_id) do update set
        affinity_score=excluded.affinity_score,pairing_type=excluded.pairing_type,display_order=excluded.display_order,quality_status='APPROVED',is_active=true,updated_at=now()`,
        [base.base_id, side.side_id, displayOrder === 1 ? 94 : 82, displayOrder === 1 ? "DEFAULT" : "OPTIONAL", displayOrder++]);
    }
    await client.query(`insert into base_side_slot_rule(base_id,side_category,minimum_count,default_count,auto_maximum_count,display_order,is_user_addable,is_active)
      values($1,'GRAVY',0,1,2,1,true,true) on conflict(base_id,side_category) do update set default_count=1,auto_maximum_count=2,is_active=true,updated_at=now()`, [base.base_id]);
    const tags = dietType === "EGG" ? [["CONTAINS_EGG", 1]] : [["NON_VEGETARIAN", 1], [characteristicTag, .85]];
    for (const [tag, weight] of tags) {
      await client.query(`insert into meal_base_tag_mapping(base_id,tag_id,tag_weight,source_type,quality_status,is_active)
        select $1,tag_id,$3,'MANUAL','APPROVED',true from meal_tag_master where tag_code=$2 and is_active
        on conflict(base_id,tag_id) do update set tag_weight=excluded.tag_weight,quality_status='APPROVED',is_active=true,updated_at=now()`, [base.base_id, tag, weight]);
    }
    const payload = { cuisineName, baseName, dietType, mealSlot: "BREAKFAST", sideNames, sources, sourceReference };
    await client.query(`insert into data_import_record(batch_id,source_row_number,raw_payload,normalized_payload,validation_status,published_entity_id)
      values($1,$2,$3,$3,'VALID_WITH_WARNINGS',$4)`, [batch.batch_id, i + 1, payload, base.base_id]);
    await client.query(`insert into audit_log(entity_type,entity_id,action_type,new_values,changed_fields,performed_by_service,source_reference)
      values('MEAL_BASE', $1, 'PUBLISH', $2, array['cuisine_id','diet_type','meal_slot','side_affinity','tags'], 'codex_catalog_governance', $3)`,
      [base.base_id, payload, sourceReference]);
  }
  await client.query("commit");
  console.log(JSON.stringify({ batchId: batch.batch_id, rows: meals.length, basesCreated: created, sourceReference }, null, 2));
} catch (error) {
  await client.query("rollback");
  throw error;
} finally {
  await client.end();
}
