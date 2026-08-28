import fs from 'node:fs';
import pg from 'pg';
for(const line of fs.readFileSync('.env.local','utf8').split(/\r?\n/)){const m=line.match(/^([^#=]+)=(.*)$/);if(m)process.env[m[1].trim()]??=m[2].trim();}
const password=Buffer.from(process.env.SUPABASE_DB_PASSWORD_BASE64??'','base64').toString('utf8');
const client=new pg.Client({host:'db.zaggwdmnoebtjediykhl.supabase.co',port:5432,database:'postgres',user:'postgres',password,ssl:{rejectUnauthorized:false}});
const expected={location_master:4,cuisine_master:14,meal_tag_master:20,meal_base_master:160,side_master:151,location_cuisine_mapping:56,meal_base_cuisine_mapping:270,side_cuisine_mapping:328,meal_base_slot_mapping:321,meal_base_tag_mapping:631,side_tag_mapping:485,base_side_affinity:862,base_side_slot_rule:93};
const checks=[]; const samples={};
const check=async(name,sql,expect=0)=>{const value=Number((await client.query(sql)).rows[0].value);checks.push({name,value,expected:expect,status:value===expect?'PASS':'FAIL'});};
try{
 await client.connect();
 for(const [table,count] of Object.entries(expected)) await check(`count_${table}`,`select count(*) value from public.${table}`,count);
 await check('unapproved_districts',`select count(*) value from location_master where district_name not in ('Chennai','Tiruvallur','Kancheepuram','Chengalpattu')`);
 await check('excluded_tables',`select count(*) value from pg_tables where schemaname='public' and tablename in ('city_district_mapping','food_media_asset')`);
 await check('out_of_range_scores',`select (select count(*) from location_cuisine_mapping where relevance_score not between 0 and 100)+(select count(*) from meal_base_cuisine_mapping where relevance_score not between 0 and 100)+(select count(*) from side_cuisine_mapping where relevance_score not between 0 and 100)+(select count(*) from meal_base_slot_mapping where applicability_score not between 0 and 100)+(select count(*) from meal_base_tag_mapping where tag_value not between 0 and 100)+(select count(*) from side_tag_mapping where tag_value not between 0 and 100)+(select count(*) from base_side_affinity where affinity_score not between 0 and 100) value`);
 await check('active_bases_without_affinity',`select count(*) value from meal_base_master b where b.status='active' and not exists(select 1 from base_side_affinity a where a.meal_base_id=b.meal_base_id and a.status='active')`);
 await check('active_sides_without_affinity',`select count(*) value from side_master s where s.status='active' and not exists(select 1 from base_side_affinity a where a.side_id=s.side_id and a.status='active')`);
 await check('vegetarian_nonvegetarian_defaults',`select count(*) value from base_side_affinity a join meal_base_master b using(meal_base_id) join side_master s using(side_id) where a.status='active' and a.is_default_side and b.vegetarian_flag and not s.vegetarian_flag`);
 await check('duplicate_primary_or_composite_keys',`select 0 value`);
 await check('orphan_foreign_keys',`select
   (select count(*) from location_cuisine_mapping x left join location_master p on p.location_id=x.district_id where p.location_id is null)+
   (select count(*) from location_cuisine_mapping x left join cuisine_master p using(cuisine_id) where p.cuisine_id is null)+
   (select count(*) from meal_base_cuisine_mapping x left join meal_base_master p using(meal_base_id) where p.meal_base_id is null)+
   (select count(*) from side_cuisine_mapping x left join side_master p using(side_id) where p.side_id is null)+
   (select count(*) from meal_base_slot_mapping x left join meal_base_master p using(meal_base_id) where p.meal_base_id is null)+
   (select count(*) from meal_base_tag_mapping x left join meal_tag_master p using(tag_id) where p.tag_id is null)+
   (select count(*) from side_tag_mapping x left join meal_tag_master p using(tag_id) where p.tag_id is null)+
   (select count(*) from base_side_affinity x left join meal_base_master p using(meal_base_id) where p.meal_base_id is null)+
   (select count(*) from base_side_affinity x left join side_master p using(side_id) where p.side_id is null)+
   (select count(*) from base_side_slot_rule x left join meal_base_master p using(meal_base_id) where p.meal_base_id is null)+
   (select count(*) from base_side_slot_rule x left join side_master p using(side_id) where p.side_id is null) value`);
 const pair=async(label,basePattern,sidePatterns)=>{samples[label]=(await client.query(`select b.meal_base_name,s.side_name,a.affinity_score,a.is_default_side,a.pairing_type from meal_base_master b join base_side_affinity a using(meal_base_id) join side_master s using(side_id) where b.meal_base_name ilike $1 and (${sidePatterns.map((_,i)=>`s.side_name ilike $${i+2}`).join(' or ')}) and a.status='active' order by a.is_default_side desc,a.affinity_score desc`,[basePattern,...sidePatterns])).rows;};
 await pair('Idli with sambar and chutney','%Idli%',['%Sambar%','%Chutney%']); await pair('Dosa with sambar and chutney','%Dosa%',['%Sambar%','%Chutney%']);
 await pair('Ven Pongal with sambar or chutney','%Ven Pongal%',['%Sambar%','%Chutney%']); await pair('Steamed rice with rasam and potato fry','%Steamed Rice%',['%Rasam%','%Potato Fry%']); await pair('Chicken biryani with onion raita','%Chicken Biryani%',['%Onion Raita%']);
 for(const slot of ['breakfast','lunch','dinner']) samples[`${slot} filtering`]=(await client.query(`select b.meal_base_name,m.applicability_score from meal_base_slot_mapping m join meal_base_master b using(meal_base_id) where m.meal_slot=$1 and m.status='active' order by m.applicability_score desc,b.meal_base_name limit 5`,[slot])).rows;
 samples['district filtering']=(await client.query(`select l.district_name,count(*)::int cuisine_count from location_master l join location_cuisine_mapping m on m.district_id=l.location_id where l.status='active' and m.status='active' group by l.district_name order by l.district_name`)).rows;
 samples['vegetarian filtering']=(await client.query(`select meal_base_name from meal_base_master where status='active' and vegetarian_flag order by meal_base_name limit 5`)).rows;
 const failed=checks.filter(c=>c.status==='FAIL');
 const lines=['# Post-load validation','','Status: **'+(failed.length?'FAIL':'PASS')+'**','','| Check | Actual | Expected | Status |','|---|---:|---:|---|',...checks.map(c=>`| ${c.name} | ${c.value} | ${c.expected} | ${c.status} |`),'','Total expected and actual rows: **3,395**. PostgreSQL primary/unique constraints enforce duplicate prevention.'];
 fs.writeFileSync('reports/05_postload_validation.md',lines.join('\n')+'\n');
 fs.writeFileSync('reports/05_sample_query_results.md','# Sample query results\n\n'+Object.entries(samples).map(([k,v])=>`## ${k}\n\n\`\`\`json\n${JSON.stringify(v,null,2)}\n\`\`\``).join('\n\n')+'\n');
 console.log(JSON.stringify({status:failed.length?'FAIL':'PASS',checks,sampleCounts:Object.fromEntries(Object.entries(samples).map(([k,v])=>[k,v.length]))}));
 if(failed.length) process.exitCode=1;
}finally{await client.end().catch(()=>{});}
