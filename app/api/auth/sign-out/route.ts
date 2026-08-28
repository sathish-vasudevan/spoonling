import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { authenticateBearer } from "@/src/lib/supabase/server";
import { db } from "@/src/lib/db";

export async function POST(request: Request) {
  const user = await authenticateBearer(request);
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get("spoonling_session")?.value;
  if (sessionToken) {
    await db.query(`update anonymous_sessions set is_active=false,last_active_at=now() where session_token=$1`, [sessionToken]);
  }
  cookieStore.delete("spoonling_session");
  cookieStore.delete("spoonling_auth_transition");
  console.info(JSON.stringify({ event: "AUTH_LOGOUT", authUserId: user.id }));
  return NextResponse.json({ signedOut: true });
}
