import fs from "node:fs";
import path from "node:path";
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
const files = fs.readdirSync(path.join("supabase", "migrations"))
  .filter((file) => /^20260802000[1-5]_.*\.sql$/.test(file)).sort();
const unwrapped = (sql) => sql.replace(/^\s*begin;\s*/i, "").replace(/\s*commit;\s*$/i, "");
try {
  await client.connect();
  await client.query("begin");
  for (const file of files) {
    const version = file.slice(0, 12);
    const name = file.slice(13, -4);
    const sql = unwrapped(fs.readFileSync(path.join("supabase", "migrations", file), "utf8"));
    const exists = await client.query("select 1 from supabase_migrations.schema_migrations where version=$1", [version]);
    if (exists.rowCount) { console.log(`skip ${file}`); continue; }
    await client.query(sql);
    await client.query("insert into supabase_migrations.schema_migrations(version,name,statements) values($1,$2,$3)", [version, name, [sql]]);
    console.log(`applied ${file}`);
  }
  await client.query("commit");
} catch (error) {
  await client.query("rollback").catch(() => {});
  throw error;
} finally {
  await client.end().catch(() => {});
}
