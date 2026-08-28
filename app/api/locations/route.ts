import { NextResponse } from "next/server";
import { db } from "@/src/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { rows } = await db.query(`
      select
        city.mapping_id as id,
        city.city_name as city,
        location.location_id as "locationId",
        location.country_code as country,
        location.state_name as state,
        location.district_name as district,
        coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', cuisine.cuisine_id,
            'name', cuisine.cuisine_name,
            'relationship', mapping.relationship_type,
            'featured', mapping.is_featured
          ) order by mapping.is_featured desc, mapping.base_relevance_score desc, cuisine.cuisine_name)
          from location_cuisine_mapping mapping
          join cuisine_master cuisine on cuisine.cuisine_id = mapping.cuisine_id
            and cuisine.is_active
          where mapping.location_id = location.location_id and mapping.is_active
        ), '[]'::jsonb) as cuisines
      from city_district_mapping city
      join location_master location
        on location.location_id = city.district_location_id and location.is_active
      where city.is_active
      order by city.city_name
    `);
    return NextResponse.json({ locations: rows });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Unable to load locations" }, { status: 500 });
  }
}
