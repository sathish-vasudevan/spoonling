import { NextResponse } from "next/server";
import { db } from "@/src/lib/db";
import { resolveCurrentProfile } from "@/src/services/identity.service";
import { readJson, UUID_PATTERN } from "@/src/core/api/request-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { profileId, authenticated } = await resolveCurrentProfile(request);
    if (!authenticated) return NextResponse.json({ cuisineIds: [] });

    const preferenceResult = await db.query(
      `select cuisine_id,is_active
       from profile_cuisine_preference
       where profile_id=$1 and last_selected_at is not null
       order by last_selected_at desc, created_at asc`,
      [profileId],
    );
    if (preferenceResult.rows.length > 0) {
      return NextResponse.json({
        cuisineIds: preferenceResult.rows
          .filter((row) => row.is_active)
          .map((row) => row.cuisine_id),
      });
    }

    const { rows } = await db.query(
      `select selected_cuisine_ids
       from meal_recommendation
       where profile_id=$1 and cardinality(selected_cuisine_ids)>0
       order by created_at desc
       limit 1`,
      [profileId],
    );

    return NextResponse.json({ cuisineIds: rows[0]?.selected_cuisine_ids ?? [] });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Unable to load saved cuisines" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const body = await readJson(request);
  const cuisineIds = body && typeof body === "object" && "cuisineIds" in body
    ? (body as { cuisineIds?: unknown }).cuisineIds
    : undefined;
  if (!Array.isArray(cuisineIds) || cuisineIds.length > 50 ||
      !cuisineIds.every((id) => typeof id === "string" && UUID_PATTERN.test(id))) {
    return NextResponse.json({ error: "Invalid cuisine selection" }, { status: 400 });
  }

  try {
    const { profileId, authenticated } = await resolveCurrentProfile(request);
    if (!authenticated) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

    const uniqueCuisineIds = Array.from(new Set(cuisineIds));
    const client = await db.connect();
    try {
      await client.query("begin");
      await client.query(
        `update profile_cuisine_preference
         set is_active=false,updated_at=now()
         where profile_id=$1 and not (cuisine_id=any($2::uuid[]))`,
        [profileId, uniqueCuisineIds],
      );
      if (uniqueCuisineIds.length > 0) {
        await client.query(
          `insert into profile_cuisine_preference(
             profile_id,cuisine_id,selected_count,preference_score,last_selected_at,is_active
           )
           select $1,cuisine_id,1,.5,now(),true
           from cuisine_master
           where cuisine_id=any($2::uuid[]) and is_active
           on conflict(profile_id,cuisine_id) do update
           set is_active=true,last_selected_at=now(),updated_at=now()`,
          [profileId, uniqueCuisineIds],
        );
      }
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
    return NextResponse.json({ cuisineIds: uniqueCuisineIds });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Unable to save cuisines" }, { status: 500 });
  }
}
