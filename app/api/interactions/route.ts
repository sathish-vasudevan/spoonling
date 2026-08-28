import { NextResponse } from "next/server";
import { db } from "@/src/lib/db";
import { parseInteractionInput, readJson } from "@/src/core/api/request-validation";
import { resolveCurrentProfile } from "@/src/services/identity.service";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const action = parseInteractionInput(await readJson(request));
  if (!action) return NextResponse.json({ error: "Invalid interaction" }, { status: 400 });

  let identity: Awaited<ReturnType<typeof resolveCurrentProfile>>;
  try {
    identity = await resolveCurrentProfile(request);
  } catch {
    return NextResponse.json({ error: "Valid identity required" }, { status: 401 });
  }

  const client = await db.connect();
  try {
    await client.query("begin");
    await client.query(`select pg_advisory_xact_lock(hashtext($1))`, [action.recommendationId]);
    const owned = await client.query(
      `select recommendation_id from meal_recommendation
       where recommendation_id=$1 and profile_id=$2 and base_id=$3 and location_id=$4 for update`,
      [action.recommendationId, identity.profileId, action.mealId, action.locationId],
    );
    if (!owned.rows[0]) {
      await client.query("rollback");
      return NextResponse.json({ error: "Recommendation not found" }, { status: 404 });
    }

    if (action.type !== "SIDE_CHANGED") {
      const duplicate = await client.query(
        `select interaction_id from meal_interaction_log
         where profile_id=$1 and recommendation_id=$2 and event_type=$3 limit 1`,
        [identity.profileId, action.recommendationId, action.type],
      );
      if (duplicate.rows[0]) {
        await client.query("commit");
        return NextResponse.json({ recorded: false, duplicate: true });
      }
    }

    await client.query(
      `insert into meal_interaction_log(
         profile_id,session_token,recommendation_id,base_id,location_id,event_type,event_value
       ) values($1,$2,$3,$4,$5,$6,$7)`,
      [identity.profileId, identity.sessionToken, action.recommendationId, action.mealId,
        action.locationId, action.type, JSON.stringify({ sides: action.sides })],
    );

    if (action.type === "ACCEPTED" || action.type === "REJECTED") {
      const positive = action.type === "ACCEPTED";
      await client.query(
        `update meal_recommendation set status=$2 where recommendation_id=$1 and profile_id=$3`,
        [action.recommendationId, action.type, identity.profileId],
      );
      await client.query(
        `insert into profile_meal_learning(
           profile_id,base_id,learning_scope,alpha,beta,positive_count,negative_count,shown_count,
           last_event_at,last_positive_at,last_negative_at,model_version
         ) values($1,$2,'BASE',$3,$4,$5,$6,1,now(),$7,$8,'ppl-v2')
         on conflict (profile_id,base_id,learning_scope,(coalesce(side_id,'00000000-0000-0000-0000-000000000000'::uuid)))
         do update set alpha=profile_meal_learning.alpha+$5,beta=profile_meal_learning.beta+$6,
           positive_count=profile_meal_learning.positive_count+$5,
           negative_count=profile_meal_learning.negative_count+$6,
           shown_count=profile_meal_learning.shown_count+1,last_event_at=now(),
           last_positive_at=case when $5=1 then now() else profile_meal_learning.last_positive_at end,
           last_negative_at=case when $6=1 then now() else profile_meal_learning.last_negative_at end,
           model_version='ppl-v2',updated_at=now()`,
        [identity.profileId, action.mealId, positive ? 2 : 1, positive ? 1 : 2,
          positive ? 1 : 0, positive ? 0 : 1, positive ? new Date() : null,
          positive ? null : new Date()],
      );
    }
    await client.query("commit");
    return NextResponse.json({ recorded: true });
  } catch (error) {
    await client.query("rollback");
    console.error(error);
    return NextResponse.json({ error: "Unable to record interaction" }, { status: 500 });
  } finally {
    client.release();
  }
}
