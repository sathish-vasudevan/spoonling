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
    if (separator === -1) continue;
    values[line.slice(0, separator)] = line.slice(separator + 1);
  }
  return values;
}

function parsePostgresArray(value) {
  if (!value || value === "{}") return [];
  return JSON.parse(`[${value.slice(1, -1)}]`);
}

function primaryMood(distribution) {
  return Object.entries(distribution).reduce((best, current) =>
    Number(current[1]) > Number(best[1]) ? current : best,
  )[0].replace(/^./, (character) => character.toUpperCase());
}

function baseItemGroup(component) {
  const value = component.toLocaleLowerCase();
  if (/(biryani|rice|sadham|pulao|khichdi)/.test(value)) return "Rice";
  if (/(roti|chapati|parotta|naan)/.test(value)) return "Roti";
  if (/(noodle|chow mein)/.test(value)) return "Noodles";
  if (/(dosa|idli|appam|puttu|pongal)/.test(value)) return "Tiffin";
  if (/(vada|bajji|pakora|snack)/.test(value)) return "Snack";
  if (/(curry|kuzhambu|varuval|kootu)/.test(value)) return "Curry";
  return "Other";
}

const environment = readEnvironment(path.join(root, ".env.local"));
if (!environment.SUPABASE_DB_PASSWORD) {
  throw new Error("Missing SUPABASE_DB_PASSWORD in .env.local");
}

const records = parse(
  fs.readFileSync(
    path.join(root, "Workspace", "meals_inventory_v2.csv"),
    "utf8",
  ),
  { columns: true, skip_empty_lines: true, trim: true },
);

const allowedDemographics = new Set(["Adult", "Child", "Senior"]);
for (const record of records) {
  const demographics = parsePostgresArray(record.target_demographics);
  if (
    demographics.length === 0 ||
    demographics.some((value) => !allowedDemographics.has(value))
  ) {
    throw new Error(`Invalid target_demographics for meal ${record.id}`);
  }
}

const client = new Client({
  host: "db.zaggwdmnoebtjediykhl.supabase.co",
  port: 5432,
  database: "postgres",
  user: "postgres",
  password: environment.SUPABASE_DB_PASSWORD,
  ssl: { rejectUnauthorized: false },
});

const insertMeal = `
  insert into public.meals_inventory (
    id, base_component, side_components, base_carb_type, cooking_methods,
    cuisine_tag, diet_preference, target_demographics,
    mood_tile_distribution, context_mode, popularity_score,
    base_item_group, primary_mood, child_friendly, senior_friendly
  )
  values (
    $1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13,
    $14, $15
  )
`;

await client.connect();
try {
  await client.query("begin");

  // The v2 file is authoritative. Dependent rows currently contain test data
  // and must be removed before replacing inventory IDs.
  await client.query("delete from public.meal_history_log");
  await client.query("delete from public.meal_interaction_log");
  await client.query("delete from public.session_meal_learning");
  await client.query("delete from public.meals_inventory");

  for (const record of records) {
    const demographics = parsePostgresArray(record.target_demographics);
    const mood = JSON.parse(record.mood_tile_distribution);

    await client.query(insertMeal, [
      record.id,
      record.base_component,
      parsePostgresArray(record.side_components),
      record.base_carb_type,
      parsePostgresArray(record.cooking_methods),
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
    ]);
  }

  const verification = await client.query(`
    select
      count(*)::int as total,
      count(*) filter (
        where 'Adult' = any(target_demographics)
      )::int as adult,
      count(*) filter (
        where 'Child' = any(target_demographics)
      )::int as child,
      count(*) filter (
        where 'Senior' = any(target_demographics)
      )::int as senior,
      count(*) filter (where child_friendly)::int as child_friendly,
      count(*) filter (where senior_friendly)::int as senior_friendly
    from public.meals_inventory
  `);

  if (verification.rows[0].total !== records.length) {
    throw new Error("Remote row count does not match the v2 source");
  }

  await client.query("commit");
  console.log(JSON.stringify(verification.rows[0], null, 2));
} catch (error) {
  await client.query("rollback");
  throw error;
} finally {
  await client.end();
}
