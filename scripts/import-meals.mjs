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
  if (/(biryani|rice|sadham|pulao)/.test(value)) return "Rice";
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
  fs.readFileSync(path.join(root, "Workspace", "meals_inventory.csv"), "utf8"),
  { columns: true, skip_empty_lines: true, trim: true },
);

const client = new Client({
  host: "db.zaggwdmnoebtjediykhl.supabase.co",
  port: 5432,
  database: "postgres",
  user: "postgres",
  password: environment.SUPABASE_DB_PASSWORD,
  ssl: { rejectUnauthorized: false },
});

const upsert = `
  insert into public.meals_inventory (
    id, base_component, side_components, base_carb_type, cooking_methods,
    cuisine_tag, diet_preference, mood_tile_distribution, context_mode,
    popularity_score, base_item_group, primary_mood
  )
  values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12)
  on conflict (id) do update set
    base_component = excluded.base_component,
    side_components = excluded.side_components,
    base_carb_type = excluded.base_carb_type,
    cooking_methods = excluded.cooking_methods,
    cuisine_tag = excluded.cuisine_tag,
    diet_preference = excluded.diet_preference,
    mood_tile_distribution = excluded.mood_tile_distribution,
    context_mode = excluded.context_mode,
    popularity_score = excluded.popularity_score,
    base_item_group = excluded.base_item_group,
    primary_mood = excluded.primary_mood
`;

await client.connect();
try {
  await client.query("begin");

  for (const record of records) {
    const mood = JSON.parse(record.mood_tile_distribution);
    await client.query(upsert, [
      record.id,
      record.base_component,
      parsePostgresArray(record.side_components),
      record.base_carb_type,
      parsePostgresArray(record.cooking_methods),
      record.cuisine_tag,
      record.diet_preference,
      JSON.stringify(mood),
      record.context_mode,
      Number(record.popularity_score),
      baseItemGroup(record.base_component),
      primaryMood(mood),
    ]);
  }

  await client.query("commit");

  const ids = records.map((record) => record.id);
  const verification = await client.query(
    `
      select
        count(*)::int as uploaded_count,
        count(*) filter (where diet_preference = 'Veg')::int as veg,
        count(*) filter (where diet_preference = 'Non-Veg')::int as non_veg,
        count(*) filter (where diet_preference = 'Egg')::int as egg
      from public.meals_inventory
      where id = any($1::uuid[])
    `,
    [ids],
  );

  console.log(
    JSON.stringify(
      {
        sourceRows: records.length,
        ...verification.rows[0],
      },
      null,
      2,
    ),
  );
} catch (error) {
  await client.query("rollback");
  throw error;
} finally {
  await client.end();
}
