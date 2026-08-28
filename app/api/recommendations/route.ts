import { NextResponse } from "next/server";
import { db } from "@/src/lib/db";
import { rankMeals, type LearningState, type MealArm } from "@/src/core/ppl";
import { selectRecommendationBatch } from "@/src/core/recommendation/recommend-meals";
import { parseRecommendationInput, readJson } from "@/src/core/api/request-validation";
import { resolveCurrentProfile } from "@/src/services/identity.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function moodFromTags(tags: string[]): "Clean" | "Comfort" | "Indulge" {
  if (tags.includes("LIGHT_MEAL") || tags.includes("CLEAN_EATING")) return "Clean";
  if (tags.includes("COMFORT_FOOD")) return "Comfort";
  return "Indulge";
}

export async function POST(request: Request) {
  const body = parseRecommendationInput(await readJson(request));
  if (!body) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  let identity: Awaited<ReturnType<typeof resolveCurrentProfile>>;
  try {
    identity = await resolveCurrentProfile(request);
  } catch {
    return NextResponse.json({ error: "Valid identity required" }, { status: 401 });
  }

  const client = await db.connect();
  try {
    await client.query("begin");
    const profileId = identity.profileId;

    if (identity.sessionToken) await client.query(
      `update anonymous_sessions set location_id=$2,last_active_at=now(),saved_diet_type=$3
       where session_token=$1`,
      [identity.sessionToken, body.locationId, body.diets.length === 1 ? body.diets[0] : null],
    );

    const candidateResult = await client.query(`
      select base.base_id as id,base.base_name as base_component,
        base.base_category as base_item_group,base.diet_type,
        base.base_popularity_score,base.oil_level,base.child_friendly,base.senior_friendly,
        cuisine.cuisine_name as cuisine_tag,slot.slot_relevance_score,
        location_cuisine.base_relevance_score as location_relevance,
        coalesce(array_agg(distinct tag.tag_code) filter(where tag.tag_code is not null),'{}') as tags,
        coalesce((select array_agg(side.side_name order by affinity.display_order,affinity.affinity_score desc)
          from base_side_affinity affinity join side_master side on side.side_id=affinity.side_id
          where affinity.base_id=base.base_id and affinity.is_active and affinity.quality_status='APPROVED'
            and side.is_active and side.quality_status='APPROVED'
            and side.diet_type=any($3::text[]) and (affinity.context_mode='HOME' or affinity.context_mode='BOTH')
        ),'{}') as side_components
      from meal_base_master base
      join cuisine_master cuisine on cuisine.cuisine_id=base.cuisine_id and cuisine.is_active
      join location_cuisine_mapping location_cuisine on location_cuisine.location_id=$1
        and location_cuisine.cuisine_id=base.cuisine_id and location_cuisine.is_active
      join meal_base_slot_mapping slot on slot.base_id=base.base_id
        and slot.meal_slot in($2,'ANYTIME') and slot.is_active and slot.quality_status='APPROVED'
      left join meal_base_tag_mapping tag_map on tag_map.base_id=base.base_id
        and tag_map.is_active and tag_map.quality_status='APPROVED'
      left join meal_tag_master tag on tag.tag_id=tag_map.tag_id and tag.is_active
      where base.is_active and base.quality_status='APPROVED' and base.diet_type=any($3::text[])
        and (cardinality($4::uuid[])=0 or base.cuisine_id=any($4::uuid[]) or exists(
          select 1 from meal_base_cuisine_mapping extra where extra.base_id=base.base_id
            and extra.cuisine_id=any($4::uuid[]) and extra.is_active and extra.quality_status='APPROVED'))
        and (not $5 or coalesce(base.child_friendly,false))
        and (not $6 or coalesce(base.senior_friendly,false))
      group by base.base_id,cuisine.cuisine_name,slot.slot_relevance_score,location_cuisine.base_relevance_score
      order by base.base_popularity_score desc limit 100
    `, [body.locationId, body.mealSlot, body.diets, body.cuisineIds, body.kids, body.seniors]);

    const learningResult = await client.query(
      `select base_id as meal_id,alpha,beta,last_event_at as last_shown_at
       from profile_meal_learning where profile_id=$1 and learning_scope='BASE' and side_id is null and is_active`,
      [profileId],
    );
    const trendResult = await client.query(
      `select cuisine.cuisine_name from district_cuisine_popularity trend
       join cuisine_master cuisine on cuisine.cuisine_id=trend.cuisine_id
       where trend.district_location_id=$1 and trend.is_active and trend.trend_score>0
       order by trend.trend_score desc limit 5`,
      [body.locationId],
    );

    const candidates: MealArm[] = candidateResult.rows.map((row) => ({
      id: row.id,
      base_component: row.base_component,
      side_components: row.side_components,
      base_item_group: row.base_item_group,
      base_carb_type: "Unknown",
      cooking_methods: row.tags,
      cuisine_tag: row.cuisine_tag,
      diet_preference: row.diet_type,
      primary_mood: moodFromTags(row.tags),
      meal_slots: [body.mealSlot],
      child_friendly: Boolean(row.child_friendly),
      senior_friendly: Boolean(row.senior_friendly),
      popularity_score: Number(row.base_popularity_score) * .55 +
        Number(row.slot_relevance_score) * .3 + Number(row.location_relevance) * .15,
    }));
    const ranked = rankMeals(candidates, learningResult.rows as LearningState[], {
      trends: trendResult.rows.map((row) => row.cuisine_name),
      rejectedBases: new Set(),
      rejectedMoods: new Set(),
      oilAverse: false,
      acceptedMealIds: new Set(),
    });
    const selectionMode = body.selectionMode ?? "single";
    const selection = selectRecommendationBatch(
      ranked,
      selectionMode === "expanded" ? 3 : 10,
      undefined,
      new Set(body.excludedMealIds ?? []),
      selectionMode,
    );
    const selectedMeals = selection.meals;
    if (process.env.NODE_ENV !== "production" && selection.diagnostics.length > 0) {
      console.debug("Recommendation diversity decisions", selection.diagnostics);
    }

    const meals = [];
    for (const [index, meal] of selectedMeals.entries()) {
      const saved = await client.query(
        `insert into meal_recommendation(profile_id,session_token,base_id,location_id,diet_type,
          meal_slot,context_mode,kid_included,senior_included,selected_cuisine_ids,model_version,
          ranking_strategy,recommendation_score,score_breakdown,shown_rank,status)
         values($1,$2,$3,$4,$5,$6,'HOME',$7,$8,$9,'ppl-v2','HYBRID',$10,$11,$12,'SHOWN')
         returning recommendation_id`,
        [profileId, identity.sessionToken, meal.id, body.locationId,
          body.diets.length === 1 ? body.diets[0] : null, body.mealSlot, body.kids, body.seniors,
          body.cuisineIds, meal.score, JSON.stringify(meal.score_breakdown), index + 1],
      );
      meals.push({ ...meal, recommendation_id: saved.rows[0].recommendation_id });
    }
    await client.query("commit");
    return NextResponse.json({ meals });
  } catch (error) {
    await client.query("rollback");
    console.error(error);
    return NextResponse.json({ error: "Unable to calculate recommendations" }, { status: 500 });
  } finally {
    client.release();
  }
}
