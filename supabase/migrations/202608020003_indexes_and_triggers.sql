begin;
create index location_master_state_district_idx on public.location_master(state_code,district_name);
create index city_district_mapping_city_idx on public.city_district_mapping(city_name);
create index location_cuisine_recommend_idx on public.location_cuisine_mapping(location_id,is_active,base_relevance_score desc);
create index meal_base_cuisine_status_idx on public.meal_base_master(cuisine_id,is_active,quality_status);
create index meal_base_diet_context_idx on public.meal_base_master(diet_type,context_mode,is_active);
create index side_category_diet_idx on public.side_master(side_category,diet_type,is_active);
create index affinity_recommend_idx on public.base_side_affinity(base_id,is_active,quality_status,affinity_score desc);
create index base_slot_recommend_idx on public.meal_base_slot_mapping(meal_slot,is_active,slot_relevance_score desc);
create index recommendation_profile_created_idx on public.meal_recommendation(profile_id,created_at desc);
create index recommendation_session_created_idx on public.meal_recommendation(session_token,created_at desc);
create index interaction_profile_created_idx on public.meal_interaction_log(profile_id,created_at desc);
create index interaction_recommendation_created_idx on public.meal_interaction_log(recommendation_id,created_at);
create index history_profile_logged_idx on public.meal_history_log(profile_id,logged_at desc);
create index profile_learning_base_idx on public.profile_meal_learning(profile_id,base_id);
create index profile_cuisine_score_idx on public.profile_cuisine_preference(profile_id,preference_score desc);
create index district_cuisine_score_idx on public.district_cuisine_popularity(district_location_id,popularity_score desc,trend_score desc);
create index district_pair_score_idx on public.district_base_side_popularity(district_location_id,base_id,popularity_score desc);
create index event_outbox_processing_idx on public.event_outbox(status,next_retry_at,created_at) where status in('PENDING','FAILED');
create index event_inbox_processing_idx on public.event_inbox(consumer_name,processing_status,received_at);
create index review_queue_status_idx on public.admin_data_review_queue(review_status,created_at);
create index audit_entity_created_idx on public.audit_log(entity_type,entity_id,created_at desc);

do $$ declare t text; begin foreach t in array array[
'location_master','city_district_mapping','cuisine_master','location_cuisine_mapping','meal_base_master','side_master',
'side_cuisine_mapping','meal_base_cuisine_mapping','base_side_affinity','base_side_slot_rule','meal_base_slot_mapping',
'meal_tag_master','meal_base_tag_mapping','side_tag_mapping','app_profile','profile_meal_learning',
'profile_cuisine_preference','district_cuisine_popularity','district_base_side_popularity','recommendation_model_config',
'admin_data_review_queue','food_media_asset','data_import_batch','data_import_record','event_inbox','privacy_request'] loop
execute format('create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at()',t,t);
end loop; end $$;
commit;
