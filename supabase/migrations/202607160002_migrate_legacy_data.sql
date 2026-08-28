begin;

-- Preserve legacy records in-place. This migration only copies values that can
-- be mapped deterministically; legacy tables remain available for reconciliation.
insert into public.location_master(country_code,state_name,city_name)
select case lower(btrim(country)) when 'india' then 'IN' else upper(left(btrim(country),2)) end,
       btrim(state_province), btrim(locality_city)
from public.locations_cuisine_mapping
on conflict do nothing;

with names as (
  select unnest(local_cuisines) name from public.locations_cuisine_mapping
  union select unnest(coalesce(adopted_cuisines,array[]::text[])) from public.locations_cuisine_mapping
  union select unnest(coalesce(regionally_trending,array[]::text[])) from public.locations_cuisine_mapping
  union select cuisine_tag from public.meals_inventory
)
insert into public.cuisine_master(cuisine_name,cuisine_scope)
select distinct btrim(name), 'REGIONAL' from names where btrim(name)<>''
on conflict do nothing;

insert into public.location_cuisine_mapping(location_id,cuisine_id,relationship_type,base_relevance_score)
select lm.location_id, cm.cuisine_id, source.relationship_type, source.score
from public.locations_cuisine_mapping old
join public.location_master lm on lower(lm.city_name)=lower(old.locality_city) and lower(lm.state_name)=lower(old.state_province)
cross join lateral (
  select unnest(old.local_cuisines) name, 'NATIVE'::varchar relationship_type, 80::smallint score
  union all select unnest(coalesce(old.adopted_cuisines,array[]::text[])), 'POPULAR', 65
) source
join public.cuisine_master cm on lower(cm.cuisine_name)=lower(btrim(source.name))
on conflict(location_id,cuisine_id) do update set
  relationship_type=case when excluded.relationship_type='NATIVE' then 'NATIVE' else public.location_cuisine_mapping.relationship_type end,
  base_relevance_score=greatest(public.location_cuisine_mapping.base_relevance_score,excluded.base_relevance_score);

insert into public.meal_base_master(base_name,cuisine_id,base_category,diet_type,context_mode,base_popularity_score,side_requirement,minimum_side_count,maximum_side_count,source_type)
select distinct on (lower(btrim(m.base_component)),cm.cuisine_id)
  btrim(m.base_component), cm.cuisine_id,
  case when lower(m.base_component) like '%biryani%' then 'BIRYANI'
       when lower(m.base_component) like '%rice%' then 'RICE_MEAL'
       when lower(m.base_component) like '%dosa%' or lower(m.base_component) like '%idli%' or lower(m.base_component) like '%idly%' then 'TIFFIN'
       when lower(m.base_component) like '%roti%' or lower(m.base_component) like '%chapati%' or lower(m.base_component) like '%parotta%' then 'BREAD'
       when lower(m.base_component) like '%noodle%' then 'NOODLES' else 'OTHER' end,
  case m.diet_preference when 'Veg' then 'VEG' when 'Non-Veg' then 'NON_VEG' when 'Egg' then 'EGG' end,
  case m.context_mode when 'In-Home' then 'HOME' when 'Out-Home' then 'OUTSIDE' end,
  least(100,greatest(0,round(m.popularity_score)::int))::smallint,
  case when cardinality(m.side_components)>0 then 'OPTIONAL' else 'NOT_APPLICABLE' end,
  0, greatest(2,cardinality(m.side_components))::smallint, 'IMPORT'
from public.meals_inventory m join public.cuisine_master cm on lower(cm.cuisine_name)=lower(btrim(m.cuisine_tag))
where btrim(m.base_component)<>''
on conflict do nothing;

-- Side attributes cannot be inferred safely from names. Import distinct sides
-- as PENDING/OTHER defaults; only reviewed rows may enter automatic affinity.
insert into public.side_master(side_name,cuisine_id,side_category,diet_type,context_mode,taste_profile,texture_profile,side_role,source_type,quality_status)
select distinct btrim(side_name),cm.cuisine_id,'OTHER',
  case m.diet_preference when 'Veg' then 'VEG' when 'Non-Veg' then 'NON_VEG' when 'Egg' then 'EGG' end,
  case m.context_mode when 'In-Home' then 'HOME' when 'Out-Home' then 'OUTSIDE' end,
  'MIXED','SOFT','CONTRAST','IMPORT','PENDING'
from public.meals_inventory m
join public.cuisine_master cm on lower(cm.cuisine_name)=lower(btrim(m.cuisine_tag))
cross join lateral unnest(m.side_components) side_name
where btrim(side_name)<>'' on conflict do nothing;

-- No affinity rows are created from unreviewed legacy string arrays.
-- Existing sessions are copied with a new ownership digest and must be claimed
-- through the server migration flow before they can be used by a browser.
insert into public.user_profile(profile_id) select session_token from public.anonymous_sessions_legacy on conflict do nothing;
insert into public.anonymous_sessions(session_id,profile_id,diet_type,ownership_token_hash,created_at)
select session_token,session_token,
  case saved_diet_pref when 'Veg' then 'VEG' when 'Non-Veg' then 'NON_VEG' when 'Egg' then 'EGG' else null end,
  encode(digest(session_token::text,'sha256'),'hex'),created_at
from public.anonymous_sessions_legacy on conflict do nothing;

commit;
