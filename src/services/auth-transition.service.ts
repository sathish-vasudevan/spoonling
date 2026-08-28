import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const MAX_AGE_SECONDS = 10 * 60;

function secret(): string {
  const configured = process.env.IDENTITY_LINK_SECRET;
  if (configured) return configured;
  if (process.env.NODE_ENV !== "production" && process.env.SUPABASE_DB_PASSWORD_BASE64) {
    return process.env.SUPABASE_DB_PASSWORD_BASE64;
  }
  throw new Error("Missing IDENTITY_LINK_SECRET");
}

function signature(value: string): string {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

export function createAuthTransition(sessionToken: string, now = Date.now()): string {
  const payload = `${sessionToken}.${Math.floor(now / 1000) + MAX_AGE_SECONDS}`;
  return `${payload}.${signature(payload)}`;
}

export function readAuthTransition(value: string | undefined, now = Date.now()): string | null {
  if (!value) return null;
  const [sessionToken, expires, supplied] = value.split(".");
  if (!sessionToken || !expires || !supplied || Number(expires) < Math.floor(now / 1000)) return null;
  const payload = `${sessionToken}.${expires}`;
  const expected = signature(payload);
  const suppliedBuffer = Buffer.from(supplied);
  const expectedBuffer = Buffer.from(expected);
  if (suppliedBuffer.length !== expectedBuffer.length || !timingSafeEqual(suppliedBuffer, expectedBuffer)) return null;
  return sessionToken;
}

export const AUTH_TRANSITION_MAX_AGE = MAX_AGE_SECONDS;
