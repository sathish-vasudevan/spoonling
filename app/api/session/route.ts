import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/src/lib/db";

export const runtime = "nodejs";

export async function POST() {
  const cookieStore = await cookies();
  const existing = cookieStore.get("spoonling_session")?.value;
  if (existing) {
    const { rows } = await db.query(
      `update anonymous_sessions set last_active_at=now()
       where session_token=$1 and is_active and (expires_at is null or expires_at>now())
       returning session_token`,
      [existing],
    );
    if (rows[0]) return NextResponse.json({ sessionId: rows[0].session_token });
  }

  const client = await db.connect();
  try {
    await client.query("begin");
    const profile = await client.query(
      `insert into app_profile(is_anonymous) values(true) returning profile_id`,
    );
    const session = await client.query(
      `insert into anonymous_sessions(profile_id,expires_at)
       values($1,now()+interval '365 days') returning session_token`,
      [profile.rows[0].profile_id],
    );
    await client.query("commit");
    const sessionId = session.rows[0].session_token;
    console.info(JSON.stringify({
      event: "ANONYMOUS_PROFILE_CREATED",
      profileId: profile.rows[0].profile_id,
    }));
    cookieStore.set("spoonling_session", sessionId, {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    return NextResponse.json({ sessionId });
  } catch (error) {
    await client.query("rollback");
    console.error(error);
    return NextResponse.json({ error: "Unable to create session" }, { status: 500 });
  } finally {
    client.release();
  }
}
