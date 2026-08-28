select 'locations' entity,count(*) total,count(*) filter(where is_active) active from location_master
union all select 'cuisines',count(*),count(*) filter(where is_active) from cuisine_master
union all select 'bases',count(*),count(*) filter(where is_active and quality_status='APPROVED') from meal_base_master
union all select 'sides',count(*),count(*) filter(where is_active and quality_status='APPROVED') from side_master;
select count(*) legacy_locations,(select count(*) from location_master) normalized_locations from locations_cuisine_mapping;
select count(*) legacy_meals,(select count(*) from meal_base_master) normalized_bases from meals_inventory;
select side_name from side_master where quality_status='PENDING' order by side_name;
select b.base_name,s.side_name from base_side_affinity a join meal_base_master b using(base_id) join side_master s using(side_id) where a.quality_status<>'APPROVED';
