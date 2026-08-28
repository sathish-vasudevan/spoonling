import fs from "node:fs";
import path from "node:path";
import process from "node:process";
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

const environment = readEnvironment(path.join(root, ".env.local"));
const password = environment.SUPABASE_DB_PASSWORD;

if (!password) {
  throw new Error("Missing SUPABASE_DB_PASSWORD in .env.local");
}

const sourcePath = path.join(
  root,
  "Workspace",
  "locations_cuisine_mapping.csv",
);

const records = parse(fs.readFileSync(sourcePath, "utf8"), {
  columns: true,
  skip_empty_lines: true,
  trim: true,
});

// The database schema intentionally treats locality_city as globally unique.
// If the CSV repeats a city, its last occurrence is authoritative.
const recordsByCity = new Map(
  records.map((record) => [record.locality_city, record]),
);

const client = new Client({
  host: "db.zaggwdmnoebtjediykhl.supabase.co",
  port: 5432,
  database: "postgres",
  user: "postgres",
  password,
  ssl: { rejectUnauthorized: false },
});

const upsertLocation = `
  insert into public.locations_cuisine_mapping (
    country,
    state_province,
    locality_city,
    local_cuisines,
    adopted_cuisines,
    regionally_trending,
    updated_at
  )
  values ($1, $2, $3, $4, $5, $6, $7)
  on conflict (locality_city) do update set
    country = excluded.country,
    state_province = excluded.state_province,
    local_cuisines = excluded.local_cuisines,
    adopted_cuisines = excluded.adopted_cuisines,
    regionally_trending = excluded.regionally_trending,
    updated_at = excluded.updated_at
`;

await client.connect();

try {
  await client.query("begin");

  for (const record of recordsByCity.values()) {
    await client.query(upsertLocation, [
      record.country,
      record.state_province,
      record.locality_city,
      JSON.parse(record.local_cuisines),
      JSON.parse(record.adopted_cuisines),
      JSON.parse(record.regionally_trending),
      record.updated_at,
    ]);
  }

  await client.query("commit");

  const importedCities = [...recordsByCity.keys()];
  const verification = await client.query(
    `
      select count(*)::int as uploaded_count
      from public.locations_cuisine_mapping
      where locality_city = any($1::text[])
    `,
    [importedCities],
  );

  const hyderabad = await client.query(
    `
      select country, state_province, locality_city
      from public.locations_cuisine_mapping
      where locality_city = 'Hyderabad'
    `,
  );

  console.log(
    JSON.stringify(
      {
        sourceRows: records.length,
        uniqueCities: recordsByCity.size,
        uploadedCount: verification.rows[0].uploaded_count,
        duplicateResolution: hyderabad.rows[0],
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
