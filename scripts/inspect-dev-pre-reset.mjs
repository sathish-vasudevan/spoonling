import fs from "node:fs";
import pg from "pg";

for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const match = line.match(/^([^#=]+)=(.*)$/);
  if (match) process.env[match[1].trim()] ??= match[2].trim();
}

const projectRef = "zaggwdmnoebtjediykhl";
const password = Buffer.from(process.env.SUPABASE_DB_PASSWORD_BASE64 ?? "", "base64").toString("utf8");
if (!password) throw new Error("Missing SUPABASE_DB_PASSWORD_BASE64");
const client = new pg.Client({
  host: `db.${projectRef}.supabase.co`, port: 5432, database: "postgres", user: "postgres", password,
  ssl: { rejectUnauthorized: false },
});

const result = { projectRef, inspectedAt: new Date().toISOString() };
try {
  await client.connect();
  result.database = (await client.query("select current_database() database, current_user db_user, version() server_version")).rows[0];
  result.tables = (await client.query(`
    select c.relname name, coalesce(s.n_live_tup,0)::bigint estimated_rows,
      pg_total_relation_size(c.oid)::bigint total_bytes
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    left join pg_stat_user_tables s on s.relid=c.oid
    where n.nspname='public' and c.relkind in ('r','p') order by c.relname`)).rows;
  for (const table of result.tables) {
    const ident = table.name.replaceAll('"','""');
    table.actual_rows = Number((await client.query(`select count(*)::bigint count from public."${ident}"`)).rows[0].count);
  }
  result.views = (await client.query(`select viewname name, definition from pg_views where schemaname='public' order by viewname`)).rows;
  result.functions = (await client.query(`select p.oid::regprocedure::text signature, pg_get_functiondef(p.oid) definition from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' order by 1`)).rows;
  result.triggers = (await client.query(`select event_object_table table_name, trigger_name name, action_timing timing, event_manipulation event, action_statement statement from information_schema.triggers where trigger_schema='public' order by 1,2,event`)).rows;
  result.sequences = (await client.query(`select sequencename name from pg_sequences where schemaname='public' order by sequencename`)).rows;
  result.enumTypes = (await client.query(`select t.typname name, array_agg(e.enumlabel order by e.enumsortorder) values from pg_type t join pg_namespace n on n.oid=t.typnamespace join pg_enum e on e.enumtypid=t.oid where n.nspname='public' group by t.typname order by t.typname`)).rows;
  result.indexes = (await client.query(`select tablename table_name, indexname name, indexdef definition from pg_indexes where schemaname='public' order by tablename,indexname`)).rows;
  result.foreignKeys = (await client.query(`select con.conname name, con.conrelid::regclass::text table_name, pg_get_constraintdef(con.oid) definition from pg_constraint con join pg_namespace n on n.oid=con.connamespace where n.nspname='public' and con.contype='f' order by 2,1`)).rows;
  result.policies = (await client.query(`select tablename table_name, policyname name, roles, cmd, qual, with_check from pg_policies where schemaname='public' order by tablename,policyname`)).rows;
  result.migrations = (await client.query(`select version,name from supabase_migrations.schema_migrations order by version`)).rows;
  result.authUserCount = Number((await client.query("select count(*)::bigint count from auth.users")).rows[0].count);
  fs.mkdirSync("reports", { recursive: true });
  fs.writeFileSync("reports/01_current_dev_inventory.json", JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify(result, null, 2));
} finally {
  await client.end().catch(() => {});
}
