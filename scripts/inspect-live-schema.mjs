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
try {
  await client.connect();
  const { rows } = await client.query("select tablename from pg_tables where schemaname = 'public' order by tablename");
  console.log(rows.map(({ tablename }) => tablename).join("\n"));
  const history = await client.query("select version, name from supabase_migrations.schema_migrations order by version");
  console.log("--- migrations ---");
  console.log(history.rows.map(({ version, name }) => `${version} ${name ?? ""}`).join("\n"));
  const columns = await client.query("select column_name, data_type, is_nullable from information_schema.columns where table_schema='supabase_migrations' and table_name='schema_migrations' order by ordinal_position");
  console.log("--- migration columns ---");
  console.log(columns.rows.map((row) => `${row.column_name} ${row.data_type} nullable=${row.is_nullable}`).join("\n"));
} finally {
  await client.end().catch(() => {});
}
