import { NextRequest, NextResponse } from "next/server";
import { db } from "@/src/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const validDiets = new Set(["VEG", "NON_VEG", "EGG", "VEGAN"]);
const validSlots = new Set(["BREAKFAST", "LUNCH", "DINNER", "EVENING_SNACK"]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const locationId = request.nextUrl.searchParams.get("locationId") ?? "";
  const mealSlot = request.nextUrl.searchParams.get("mealSlot") ?? "";
  const diets = request.nextUrl.searchParams.getAll("diet");
  const kids = request.nextUrl.searchParams.get("kids") === "true";
  const seniors = request.nextUrl.searchParams.get("seniors") === "true";
  if (!uuid.test(locationId) || !validSlots.has(mealSlot) ||
      diets.length === 0 || !diets.every((diet) => validDiets.has(diet))) {
    return NextResponse.json({ error: "Invalid cuisine availability request" }, { status: 400 });
  }

  try {
    const { rows } = await db.query(`
      select cuisine.cuisine_id as id,cuisine.cuisine_name as name,count(distinct base.base_id)::int as "mealCount"
      from location_cuisine_mapping location_mapping
      join cuisine_master cuisine on cuisine.cuisine_id=location_mapping.cuisine_id and cuisine.is_active
      join meal_base_cuisine_mapping base_cuisine on base_cuisine.cuisine_id=cuisine.cuisine_id
        and base_cuisine.is_active and base_cuisine.quality_status='APPROVED'
      join meal_base_master base on base.base_id=base_cuisine.base_id
        and base.is_active and base.quality_status='APPROVED'
      join location_cuisine_mapping primary_location on primary_location.location_id=location_mapping.location_id
        and primary_location.cuisine_id=base.cuisine_id and primary_location.is_active
      join meal_base_slot_mapping slot on slot.base_id=base.base_id
        and slot.meal_slot in($2,'ANYTIME') and slot.is_active and slot.quality_status='APPROVED'
      where location_mapping.location_id=$1 and location_mapping.is_active
        and base.diet_type=any($3::text[])
        and (not $4 or coalesce(base.child_friendly,false))
        and (not $5 or coalesce(base.senior_friendly,false))
      group by cuisine.cuisine_id,cuisine.cuisine_name,location_mapping.is_featured,location_mapping.base_relevance_score
      having count(distinct base.base_id)>0
      order by location_mapping.is_featured desc,location_mapping.base_relevance_score desc,cuisine.cuisine_name
    `, [locationId, mealSlot, diets, kids, seniors]);
    return NextResponse.json({ cuisines: rows });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Unable to load available cuisines" }, { status: 500 });
  }
}
