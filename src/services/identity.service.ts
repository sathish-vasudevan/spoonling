import "server-only";
import type { User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { db } from "@/src/lib/db";
import { authenticateBearer } from "@/src/lib/supabase/server";
import { readAuthTransition } from "./auth-transition.service";
import { linkOrMergeAuthenticatedProfile } from "@/src/repositories/identity/profile.repository";

function identityFromUser(user: User) {
  const metadata = user.user_metadata ?? {};
  const displayName = typeof metadata.name === "string" ? metadata.name
    : typeof metadata.full_name === "string" ? metadata.full_name : null;
  return { authUserId: user.id, displayName, email: user.email ?? null };
}

export async function linkAuthenticatedIdentity(request: Request) {
  const user = await authenticateBearer(request);
  if (!user) throw new Error("UNAUTHENTICATED");
  const cookieStore = await cookies();
  const transitionSession = readAuthTransition(cookieStore.get("spoonling_auth_transition")?.value);
  const currentSession = cookieStore.get("spoonling_session")?.value ?? null;
  const client = await db.connect();
  try {
    await client.query("begin isolation level serializable");
    const result = await linkOrMergeAuthenticatedProfile(client, identityFromUser(user), transitionSession ?? currentSession);
    await client.query("commit");
    console.info(JSON.stringify({ event: result.outcome === "MERGED" ? "ANONYMOUS_PROFILE_MERGED" :
      result.outcome === "LINKED" ? "ANONYMOUS_PROFILE_LINKED" : "AUTH_PROFILE_RESOLVED",
      profileId: result.profileId, authUserId: user.id }));
    return { ...result, user };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally { client.release(); }
}

export async function resolveCurrentProfile(request: Request): Promise<{ profileId: string; sessionToken: string | null; authenticated: boolean }> {
  const user = await authenticateBearer(request);
  if (user) {
    const linked = await linkAuthenticatedIdentity(request);
    return { profileId: linked.profileId, sessionToken: null, authenticated: true };
  }
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get("spoonling_session")?.value;
  if (!sessionToken) throw new Error("SESSION_REQUIRED");
  const { rows } = await db.query(
    `select profile_id from anonymous_sessions where session_token=$1 and is_active
     and (expires_at is null or expires_at>now())`, [sessionToken],
  );
  if (!rows[0]) throw new Error("SESSION_REQUIRED");
  return { profileId: rows[0].profile_id, sessionToken, authenticated: false };
}
