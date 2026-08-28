import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "csv-parse/sync";
import pg from "pg";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function readEnvironment(filePath) {
  const values = {};
  for (const rawLine of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator > 0) values[line.slice(0, separator)] = line.slice(separator + 1);
  }
  return values;
}

function pgArray(value) {
  if (!value || value === "{}") return [];
  return JSON.parse(`[${value.slice(1, -1)}]`);
}

function primaryMood(distribution) {
  return Object.entries(distribution)
    .reduce((best, current) => current[1] > best[1] ? current : best)[0]
    .replace(/^./, (character) => character.toUpperCase());
}

function baseItemGroup(component) {
  const value = component.toLocaleLowerCase();
  if (/(biryani|rice|sadham|pulao|khichdi|arroz)/.test(value)) return "Rice";
  if (/(roti|chapati|parotta|naan|bread|sandwich|pav|bagel)/.test(value)) return "Roti";
  if (/(noodle|chow mein|lo mein|yakisoba|phở|saimin|udon|lamen)/.test(value)) return "Noodles";
  if (/(dosa|idli|appam|puttu|pongal)/.test(value)) return "Tiffin";
  if (/(vada|bajji|pakora|snack|coxinha|pastel)/.test(value)) return "Snack";
  if (/(curry|kuzhambu|varuval|kootu|korma|stew|gumbo)/.test(value)) return "Curry";
  return "Other";
}

function loadCsv(name) {
  return parse(
    fs.readFileSync(path.join(root, "supabase", "seeds", name), "utf8"),
    { columns: true, skip_empty_lines: true, trim: true },
  );
}

async function bulkInsert(client, table, columns, rows, batchSize = 250) {
  for (let start = 0; start < rows.length; start += batchSize) {
    const batch = rows.slice(start, start + batchSize);
    const values = batch.flat();
    const tuples = batch.map((row, rowIndex) => {
      const offset = rowIndex * columns.length;
      return `(${row.map((_, columnIndex) => `$${offset + columnIndex + 1}`).join(",")})`;
    });
    await client.query(
      `insert into ${table} (${columns.join(",")}) values ${tuples.join(",")}`,
      values,
    );
  }
}

const environment = readEnvironment(path.join(root, ".env.local"));
if (!environment.SUPABASE_DB_PASSWORD) {
  throw new Error("Missing SUPABASE_DB_PASSWORD in .env.local");
}

const locations = loadCsv("locations_cuisine_mapping.csv");
const meals = loadCsv("meals_inventory.csv");
const allowedDemographics = new Set(["Adult", "Child", "Senior"]);

const locationRows = locations.map((record) => [
  record.country,
  record.state_province,
  record.locality_city,
  pgArray(record.local_cuisines),
  pgArray(record.adopted_cuisines),
  pgArray(record.regionally_trending),
]);

const mealRows = meals.map((record) => {
  const demographics = pgArray(record.target_demographics);
  const mood = JSON.parse(record.mood_tile_distribution);
  if (demographics.length === 0 || demographics.some((item) => !allowedDemographics.has(item))) {
    throw new Error(`Invalid demographics for ${record.id}`);
  }
  if (Object.values(mood).reduce((sum, value) => sum + Number(value), 0) !== 100) {
    throw new Error(`Mood weights do not total 100 for ${record.id}`);
  }
  return [
    record.id,
    record.base_component,
    pgArray(record.side_components),
    record.base_carb_type,
    pgArray(record.cooking_methods),
    record.cuisine_tag,
    record.diet_preference,
    demographics,
    JSON.stringify(mood),
    record.context_mode,
    Number(record.popularity_score),
    baseItemGroup(record.base_component),
    primaryMood(mood),
    demographics.includes("Child"),
    demographics.includes("Senior"),
  ];
});

const client = new Client({
  host: "db.zaggwdmnoebtjediykhl.supabase.co",
  port: 5432,
  database: "postgres",
  user: "postgres",
  password: environment.SUPABASE_DB_PASSWORD,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 20000,
});

await client.connect();
try {
  await client.query("begin");
  await client.query("select pg_advisory_xact_lock(739117204)");

  await client.query("delete from public.meal_history_log");
  await client.query("delete from public.meal_interaction_log");
  await client.query("delete from public.session_meal_learning");
  await client.query("delete from public.meals_inventory");
  await client.query("delete from public.locations_cuisine_mapping");

  await bulkInsert(
    client,
    "public.locations_cuisine_mapping",
    ["country", "state_province", "locality_city", "local_cuisines", "adopted_cuisines", "regionally_trending"],
    locationRows,
  );
  await bulkInsert(
    client,
    "public.meals_inventory",
    [
      "id", "base_component", "side_components", "base_carb_type", "cooking_methods",
      "cuisine_tag", "diet_preference", "target_demographics", "mood_tile_distribution",
      "context_mode", "popularity_score", "base_item_group", "primary_mood",
      "child_friendly", "senior_friendly",
    ],
    mealRows,
  );

  const verification = await client.query(`
    select
      (select count(*)::int from public.locations_cuisine_mapping) as locations,
      (select count(*)::int from public.meals_inventory) as meals,
      (select count(distinct cuisine_tag)::int from public.meals_inventory) as cuisines,
      (select count(*)::int from public.locations_cuisine_mapping
        where cardinality(regionally_trending) = 1) as single_trend_locations,
      (select count(*)::int from public.meals_inventory
        where child_friendly) as child_friendly,
      (select count(*)::int from public.meals_inventory
        where senior_friendly) as senior_friendly
  `);
  const result = verification.rows[0];
  if (result.locations !== locations.length || result.meals !== meals.length ||
      result.single_trend_locations !== locations.length) {
    throw new Error(`Remote verification failed: ${JSON.stringify(result)}`);
  }

  await client.query("commit");
  console.log(JSON.stringify({ committed: true, ...result }, null, 2));
} catch (error) {
  await client.query("rollback");
  throw error;
} finally {
  await client.end();
}
