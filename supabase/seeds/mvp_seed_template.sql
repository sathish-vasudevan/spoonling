-- Review attributes before changing quality_status to APPROVED or adding affinities.
insert into public.cuisine_master(cuisine_name,cuisine_group,cuisine_scope) values
  ('South Indian','Indian','REGIONAL'),('Chettinad','South Indian','LOCAL'),('Indo-Chinese','Asian Fusion','FUSION') on conflict do nothing;
-- location_master, meal_base_master, side_master and base_side_affinity rows should
-- use cuisine/location IDs resolved by name in a controlled seed transaction.
