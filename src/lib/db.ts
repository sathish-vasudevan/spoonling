import "server-only";
import { Pool } from "pg";

declare global {
  // eslint-disable-next-line no-var
  var spoonlingPool: Pool | undefined;
}

function databasePassword() {
  const encoded = process.env.SUPABASE_DB_PASSWORD_BASE64;
  if (!encoded) throw new Error("Missing SUPABASE_DB_PASSWORD_BASE64");
  return Buffer.from(encoded, "base64").toString("utf8");
}

export const db =
  global.spoonlingPool ??
  new Pool({
    host: "db.zaggwdmnoebtjediykhl.supabase.co",
    port: 5432,
    database: "postgres",
    user: "postgres",
    password: databasePassword(),
    ssl: { rejectUnauthorized: false },
    max: 5,
    idleTimeoutMillis: 30_000,
  });

if (process.env.NODE_ENV !== "production") global.spoonlingPool = db;
