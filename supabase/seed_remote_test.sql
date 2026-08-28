with
location_row as (
  insert into public.locations_cuisine_mapping (
    id, country, state_province, locality_city, local_cuisines,
    adopted_cuisines, regionally_trending
  )
  values (
    '10000000-0000-4000-8000-000000000001',
    'India',
    'Tamil Nadu',
    'Chennai',
    array['Ambur', 'Kongu', 'Chettinad', 'South Indian'],
    array['Chinese', 'Burmese', 'North Indian'],
    'Infused Chicken'
  )
  on conflict (id) do update set
    country = excluded.country,
    state_province = excluded.state_province,
    locality_city = excluded.locality_city,
    local_cuisines = excluded.local_cuisines,
    adopted_cuisines = excluded.adopted_cuisines,
    regionally_trending = excluded.regionally_trending
  returning id
),
meal_row as (
  insert into public.meals_inventory (
    id, base_component, side_components, base_carb_type, cooking_methods,
    cuisine_tag, diet_preference, mood_tile_distribution, context_mode,
    popularity_score
  )
  values (
    '20000000-0000-4000-8000-000000000001',
    'Rice & Sambar',
    array['Potato Poriyal'],
    'Complex',
    array['Steamed', 'Stir-Fried'],
    'South Indian',
    'Veg',
    '{"clean": 25, "comfort": 70, "indulge": 5}'::jsonb,
    'In-Home',
    110
  )
  on conflict (id) do update set
    base_component = excluded.base_component,
    side_components = excluded.side_components,
    base_carb_type = excluded.base_carb_type,
    cooking_methods = excluded.cooking_methods,
    cuisine_tag = excluded.cuisine_tag,
    diet_preference = excluded.diet_preference,
    mood_tile_distribution = excluded.mood_tile_distribution,
    context_mode = excluded.context_mode,
    popularity_score = excluded.popularity_score
  returning id
),
session_row as (
  insert into public.anonymous_sessions (
    session_token, last_detected_city, saved_diet_pref
  )
  values (
    '30000000-0000-4000-8000-000000000001',
    'Chennai',
    'Veg'
  )
  on conflict (session_token) do update set
    last_detected_city = excluded.last_detected_city,
    saved_diet_pref = excluded.saved_diet_pref
  returning session_token
),
history_row as (
  insert into public.meal_history_log (
    id, session_token, meal_id, executed_side_components, logged_at
  )
  select
    -1,
    session_row.session_token,
    meal_row.id,
    array['Potato Poriyal'],
    now()
  from session_row cross join meal_row
  on conflict (id) do update set
    session_token = excluded.session_token,
    meal_id = excluded.meal_id,
    executed_side_components = excluded.executed_side_components,
    logged_at = excluded.logged_at
  returning id
)
select 'locations_cuisine_mapping' as table_name, count(*) as affected_rows
from location_row
union all
select 'meals_inventory', count(*) from meal_row
union all
select 'anonymous_sessions', count(*) from session_row
union all
select 'meal_history_log', count(*) from history_row;
