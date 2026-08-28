select lower(cuisine_name),count(*) from cuisine_master group by 1 having count(*)>1;
select cuisine_id,lower(base_name),count(*) from meal_base_master group by 1,2 having count(*)>1;
select coalesce(cuisine_id,'00000000-0000-0000-0000-000000000000'),lower(side_name),count(*) from side_master group by 1,2 having count(*)>1;
select m.id,m.base_component,m.cuisine_tag from meals_inventory m left join cuisine_master c on lower(c.cuisine_name)=lower(btrim(m.cuisine_tag)) where c.cuisine_id is null;
select side_name,'ATTRIBUTES_REQUIRE_REVIEW' issue from side_master where source_type='IMPORT' and quality_status='PENDING';
select b.base_name,s.side_name from meal_base_master b cross join side_master s where false; -- template for reviewed affinity import queue
