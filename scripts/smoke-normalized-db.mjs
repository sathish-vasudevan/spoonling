import fs from "node:fs";
import pg from "pg";

for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const match = line.match(/^([^#=]+)=(.*)$/);
  if (match) process.env[match[1].trim()] ??= match[2].trim();
}
const client = new pg.Client({
  host: "db.zaggwdmnoebtjediykhl.supabase.co", port: 5432, database: "postgres", user: "postgres",
  password: Buffer.from(process.env.SUPABASE_DB_PASSWORD_BASE64 ?? "", "base64").toString("utf8"),
  ssl: { rejectUnauthorized: false },
});
await client.connect();
try {
  const locations = await client.query(`
    select city.mapping_id as id,city.city_name as city,location.location_id as "locationId",
      location.country_code as country,location.state_name as state,location.district_name as district,
      coalesce((select jsonb_agg(jsonb_build_object('id',cuisine.cuisine_id,'name',cuisine.cuisine_name,
        'relationship',mapping.relationship_type,'featured',mapping.is_featured)
        order by mapping.is_featured desc,mapping.base_relevance_score desc,cuisine.cuisine_name)
        from location_cuisine_mapping mapping join cuisine_master cuisine
          on cuisine.cuisine_id=mapping.cuisine_id and cuisine.is_active
        where mapping.location_id=location.location_id and mapping.is_active),'[]'::jsonb) cuisines
    from city_district_mapping city join location_master location
      on location.location_id=city.district_location_id and location.is_active
    where city.is_active order by city.city_name`);
  console.log(JSON.stringify({ locations: locations.rowCount, first: locations.rows[0] }));
} finally {
  await client.end();
}
