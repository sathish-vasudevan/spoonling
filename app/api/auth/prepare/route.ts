import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/src/lib/db";
import { AUTH_TRANSITION_MAX_AGE, createAuthTransition } from "@/src/services/auth-transition.service";

export async function POST() {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get("spoonling_session")?.value;
  if (!sessionToken) return NextResponse.json({ error: "Anonymous session required" }, { status: 401 });
  const { rows } = await db.query(
    `select profile_id from anonymous_sessions where session_token=$1 and is_active
     and (expires_at is null or expires_at>now())`, [sessionToken],
  );
  if (!rows[0]) return NextResponse.json({ error: "Anonymous session expired" }, { status: 401 });
  cookieStore.set("spoonling_auth_transition", createAuthTransition(sessionToken), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
    path: "/", maxAge: AUTH_TRANSITION_MAX_AGE,
  });
  return NextResponse.json({ prepared: true });
}
