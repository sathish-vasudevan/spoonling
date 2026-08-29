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

const connectionUrl = process.env.SUPABASE_DB_URL?.trim();
const legacyHost = "db.zaggwdmnoebtjediykhl.supabase.co";

function connectionConfig() {
  if (!connectionUrl) {
    return {
      method: "direct-postgres-legacy",
      hostname: legacyHost,
      envVar: "SUPABASE_DB_PASSWORD_BASE64",
      pool: {
        host: legacyHost,
        port: 5432,
        database: "postgres",
        user: "postgres",
        password: databasePassword(),
      },
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(connectionUrl);
  } catch {
    throw new Error("SUPABASE_DB_URL must be a valid Postgres connection URL");
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error("SUPABASE_DB_URL must use the postgres or postgresql protocol");
  }

  return {
    method: parsed.hostname.endsWith(".pooler.supabase.com")
      ? parsed.port === "6543" ? "supavisor-transaction-pooler" : "supavisor-session-pooler"
      : "postgres-connection-url",
    hostname: parsed.hostname,
    envVar: "SUPABASE_DB_URL",
    pool: { connectionString: connectionUrl },
  };
}

const config = connectionConfig();

console.info(JSON.stringify({
  event: "DATABASE_CONNECTION_CONFIG",
  method: config.method,
  hostname: config.hostname,
  environmentVariable: config.envVar,
  environmentPresent: {
    SUPABASE_DB_URL: Boolean(connectionUrl),
    SUPABASE_DB_PASSWORD_BASE64: Boolean(process.env.SUPABASE_DB_PASSWORD_BASE64),
    NEXT_PUBLIC_SUPABASE_URL: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
  },
}));

export const db =
  global.spoonlingPool ??
  new Pool({
    ...config.pool,
    ssl: { rejectUnauthorized: false },
    max: process.env.NODE_ENV === "production" ? 2 : 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

if (process.env.NODE_ENV !== "production") global.spoonlingPool = db;
