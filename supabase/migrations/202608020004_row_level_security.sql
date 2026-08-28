begin;
do $$ declare t text; begin foreach t in array array[
'location_master','city_district_mapping','cuisine_master','location_cuisine_mapping','meal_base_master','side_master','side_cuisine_mapping',
'meal_base_cuisine_mapping','base_side_affinity','base_side_slot_rule','meal_base_slot_mapping','meal_tag_master','meal_base_tag_mapping','side_tag_mapping',
'app_profile','anonymous_sessions','meal_recommendation','meal_recommendation_side','meal_history_log','meal_history_side','meal_interaction_log',
'profile_meal_learning','profile_cuisine_preference','district_cuisine_popularity','district_base_side_popularity','recommendation_model_config',
'admin_data_review_queue','food_media_asset','data_import_batch','data_import_record','event_outbox','event_inbox','audit_log','consent_log','privacy_request'] loop
execute format('alter table public.%I enable row level security',t); execute format('alter table public.%I force row level security',t);
end loop; end $$;

create policy reference_location_read on public.location_master for select to anon,authenticated using(is_active);
create policy reference_city_read on public.city_district_mapping for select to anon,authenticated using(is_active and exists(select 1 from public.location_master l where l.location_id=district_location_id and l.is_active));
create policy reference_cuisine_read on public.cuisine_master for select to anon,authenticated using(is_active);
create policy reference_location_cuisine_read on public.location_cuisine_mapping for select to anon,authenticated using(is_active);
create policy reference_base_read on public.meal_base_master for select to anon,authenticated using(is_active and quality_status='APPROVED');
create policy reference_side_read on public.side_master for select to anon,authenticated using(is_active and quality_status='APPROVED');
create policy reference_side_cuisine_read on public.side_cuisine_mapping for select to anon,authenticated using(is_active);
create policy reference_base_cuisine_read on public.meal_base_cuisine_mapping for select to anon,authenticated using(is_active and quality_status='APPROVED');
create policy reference_affinity_read on public.base_side_affinity for select to anon,authenticated using(is_active and quality_status='APPROVED');
create policy reference_slot_rule_read on public.base_side_slot_rule for select to anon,authenticated using(is_active);
create policy reference_base_slot_read on public.meal_base_slot_mapping for select to anon,authenticated using(is_active and quality_status='APPROVED');
create policy reference_tag_read on public.meal_tag_master for select to anon,authenticated using(is_active);
create policy reference_base_tag_read on public.meal_base_tag_mapping for select to anon,authenticated using(is_active and quality_status='APPROVED');
create policy reference_side_tag_read on public.side_tag_mapping for select to anon,authenticated using(is_active and quality_status='APPROVED');
create policy reference_media_read on public.food_media_asset for select to anon,authenticated using(is_active and quality_status='APPROVED');

create policy profile_own_read on public.app_profile for select to authenticated using(auth_user_id=auth.uid());
create policy profile_own_update on public.app_profile for update to authenticated using(auth_user_id=auth.uid()) with check(auth_user_id=auth.uid());
create policy session_own_read on public.anonymous_sessions for select to authenticated using(exists(select 1 from public.app_profile p where p.profile_id=anonymous_sessions.profile_id and p.auth_user_id=auth.uid()));
create policy recommendation_own_read on public.meal_recommendation for select to authenticated using(exists(select 1 from public.app_profile p where p.profile_id=meal_recommendation.profile_id and p.auth_user_id=auth.uid()));
create policy recommendation_side_own_read on public.meal_recommendation_side for select to authenticated using(exists(select 1 from public.meal_recommendation r join public.app_profile p on p.profile_id=r.profile_id where r.recommendation_id=meal_recommendation_side.recommendation_id and p.auth_user_id=auth.uid()));
create policy history_own_read on public.meal_history_log for select to authenticated using(exists(select 1 from public.app_profile p where p.profile_id=meal_history_log.profile_id and p.auth_user_id=auth.uid()));
create policy history_side_own_read on public.meal_history_side for select to authenticated using(exists(select 1 from public.meal_history_log h join public.app_profile p on p.profile_id=h.profile_id where h.history_id=meal_history_side.history_id and p.auth_user_id=auth.uid()));
create policy interaction_own_read on public.meal_interaction_log for select to authenticated using(exists(select 1 from public.app_profile p where p.profile_id=meal_interaction_log.profile_id and p.auth_user_id=auth.uid()));
create policy consent_own_read on public.consent_log for select to authenticated using(profile_id in(select profile_id from public.app_profile where auth_user_id=auth.uid()));
create policy privacy_own_read on public.privacy_request for select to authenticated using(profile_id in(select profile_id from public.app_profile where auth_user_id=auth.uid()));
create policy privacy_own_insert on public.privacy_request for insert to authenticated with check(profile_id in(select profile_id from public.app_profile where auth_user_id=auth.uid()));

-- Anonymous creation and all business writes are intentionally server/service-role operations.
comment on table public.anonymous_sessions is 'Anonymous flows require trusted server-side service-role logic; no anon write policy is granted.';
comment on table public.profile_meal_learning is 'Service-role maintained; direct public writes are denied by RLS.';
comment on table public.event_outbox is 'Service-role maintained; direct public writes are denied by RLS.';
commit;
