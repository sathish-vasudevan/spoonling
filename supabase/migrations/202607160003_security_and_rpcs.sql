begin;

create or replace function public.assert_session_owner(p_session_id uuid,p_token text) returns public.anonymous_sessions
language plpgsql security definer set search_path='public','pg_temp' as $$ declare s public.anonymous_sessions;
begin select * into s from public.anonymous_sessions where session_id=p_session_id and ownership_token_hash=encode(digest(p_token,'sha256'),'hex') and (expires_at is null or expires_at>now());
if not found then raise exception 'invalid session credentials' using errcode='28000'; end if; return s; end $$;

create or replace function public.create_anonymous_profile_and_session(p_ownership_token text,p_expires_at timestamptz default null)
returns table(session_id uuid,profile_id uuid) language plpgsql security definer set search_path='public','pg_temp' as $$
declare p uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); begin
if length(p_ownership_token)<32 then raise exception 'ownership token too short'; end if;
insert into user_profile(profile_id) values(p); insert into anonymous_sessions(session_id,profile_id,ownership_token_hash,expires_at) values(s,p,encode(digest(p_ownership_token,'sha256'),'hex'),p_expires_at);
return query select s,p; end $$;

create or replace function public.replace_session_cuisine_selections(p_session_id uuid,p_ownership_token text,p_cuisine_ids uuid[])
returns void language plpgsql security definer set search_path='public','pg_temp' as $$ begin
perform assert_session_owner(p_session_id,p_ownership_token);
if cardinality(p_cuisine_ids)<>cardinality(array(select distinct x from unnest(p_cuisine_ids)x)) then raise exception 'duplicate cuisine'; end if;
delete from session_cuisine_selection where session_id=p_session_id;
insert into session_cuisine_selection(session_id,cuisine_id,selection_order) select p_session_id,x,ord from unnest(p_cuisine_ids) with ordinality u(x,ord);
update anonymous_sessions set last_active_at=now() where session_id=p_session_id; end $$;

create or replace function public.create_recommendation_attempt(p_session_id uuid,p_ownership_token text,p_request_id uuid,p_base_id uuid,p_cuisine_id uuid,p_score numeric,p_context jsonb,p_side_ids uuid[] default array[]::uuid[])
returns bigint language plpgsql security definer set search_path='public','pg_temp' as $$ declare n smallint; aid bigint; begin
perform assert_session_owner(p_session_id,p_ownership_token);
perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
select coalesce(max(attempt_number),0)+1 into n from recommendation_attempt_log where recommendation_request_id=p_request_id;
insert into recommendation_attempt_log(recommendation_request_id,session_id,attempt_number,base_id,cuisine_id,recommendation_score,event_context)
values(p_request_id,p_session_id,n,p_base_id,p_cuisine_id,p_score,p_context) returning attempt_id into aid;
insert into recommendation_attempt_side(attempt_id,side_id,side_order,selection_source)
select aid,x,ord,'RECOMMENDED' from unnest(p_side_ids) with ordinality u(x,ord); return aid; end $$;

create or replace function public.recalculate_user_cuisine_preference(p_profile_id uuid,p_cuisine_id uuid) returns void
language plpgsql security definer set search_path='public','pg_temp' as $$ begin
insert into user_cuisine_preference(profile_id,cuisine_id,selection_count,shown_count,accepted_count,rejected_count,refresh_count,last_selected_at,last_accepted_at,preference_score)
select p_profile_id,p_cuisine_id,
 (select count(*) from session_cuisine_selection sc join anonymous_sessions s using(session_id) where s.profile_id=p_profile_id and sc.cuisine_id=p_cuisine_id),
 count(a.attempt_id),count(*) filter(where a.outcome='ACCEPTED'),count(*) filter(where a.outcome='REJECTED'),count(*) filter(where a.outcome='REFRESHED'),
 (select max(sc.selected_at) from session_cuisine_selection sc join anonymous_sessions s using(session_id) where s.profile_id=p_profile_id and sc.cuisine_id=p_cuisine_id),
 max(a.actioned_at) filter(where a.outcome='ACCEPTED'),
 least(100,greatest(0,50 + 8*count(*) filter(where a.outcome='ACCEPTED') - 6*count(*) filter(where a.outcome='REJECTED') - 2*count(*) filter(where a.outcome='REFRESHED')))::numeric
from anonymous_sessions s left join recommendation_attempt_log a on a.session_id=s.session_id and a.cuisine_id=p_cuisine_id where s.profile_id=p_profile_id
on conflict(profile_id,cuisine_id) do update set selection_count=excluded.selection_count,shown_count=excluded.shown_count,accepted_count=excluded.accepted_count,rejected_count=excluded.rejected_count,refresh_count=excluded.refresh_count,last_selected_at=excluded.last_selected_at,last_accepted_at=excluded.last_accepted_at,preference_score=excluded.preference_score;
end $$;

create or replace function public.update_recommendation_outcome(p_session_id uuid,p_ownership_token text,p_attempt_id bigint,p_outcome varchar,p_reason varchar default null)
returns void language plpgsql security definer set search_path='public','pg_temp' as $$ declare a recommendation_attempt_log; s anonymous_sessions; begin
s:=assert_session_owner(p_session_id,p_ownership_token); select * into a from recommendation_attempt_log where attempt_id=p_attempt_id and session_id=p_session_id for update;
if not found then raise exception 'attempt not found'; end if; if a.outcome is not null then
 if a.outcome=p_outcome and a.rejection_reason is not distinct from p_reason then return; else raise exception 'outcome already finalized'; end if; end if;
update recommendation_attempt_log set outcome=p_outcome,rejection_reason=p_reason,actioned_at=now() where attempt_id=p_attempt_id;
if a.cuisine_id is not null then perform recalculate_user_cuisine_preference(s.profile_id,a.cuisine_id); end if; end $$;

create or replace function public.update_attempt_sides(p_session_id uuid,p_ownership_token text,p_attempt_id bigint,p_sides jsonb) returns void
language plpgsql security definer set search_path='public','pg_temp' as $$ begin
perform assert_session_owner(p_session_id,p_ownership_token);
if not exists(select 1 from recommendation_attempt_log where attempt_id=p_attempt_id and session_id=p_session_id) then raise exception 'attempt not found'; end if;
insert into recommendation_attempt_side(attempt_id,side_id,side_order,selection_source,side_outcome)
select p_attempt_id,(x->>'side_id')::uuid,(x->>'side_order')::smallint,x->>'selection_source',coalesce(x->>'side_outcome','KEPT') from jsonb_array_elements(p_sides)x
on conflict(attempt_id,side_id) do update set side_order=excluded.side_order,selection_source=excluded.selection_source,side_outcome=excluded.side_outcome; end $$;

create or replace function public.recalculate_all_user_cuisine_preferences() returns void language plpgsql security definer set search_path='public','pg_temp' as $$
declare r record; begin for r in select p.profile_id,c.cuisine_id from user_profile p cross join cuisine_master c loop perform recalculate_user_cuisine_preference(r.profile_id,r.cuisine_id); end loop; end $$;

create or replace function public.upgrade_anonymous_profile_to_registered(p_session_id uuid,p_ownership_token text,p_auth_user_id uuid) returns uuid
language plpgsql security definer set search_path='public','pg_temp' as $$ declare s anonymous_sessions; begin s:=assert_session_owner(p_session_id,p_ownership_token);
if auth.uid() is distinct from p_auth_user_id then raise exception 'authenticated identity mismatch'; end if;
update user_profile set auth_user_id=p_auth_user_id,profile_type='REGISTERED' where profile_id=s.profile_id and profile_type='ANONYMOUS'; return s.profile_id; end $$;

create or replace function public.profile_merge_plan(p_source_profile_id uuid,p_target_profile_id uuid) returns jsonb language sql security definer set search_path='public','pg_temp' as $$
select jsonb_build_object('source_profile_id',p_source_profile_id,'target_profile_id',p_target_profile_id,'preference_rows',(select count(*) from user_cuisine_preference where profile_id=p_source_profile_id),'status','REVIEW_REQUIRED') $$;

do $$ declare t text; begin foreach t in array array['location_master','cuisine_master','location_cuisine_mapping','meal_base_master','side_master','base_side_affinity','user_profile','anonymous_sessions','session_cuisine_selection','recommendation_attempt_log','recommendation_attempt_side','user_cuisine_preference'] loop execute format('alter table public.%I enable row level security',t); end loop; end $$;
create policy active_locations_read on public.location_master for select to anon,authenticated using(is_active);
create policy active_cuisines_read on public.cuisine_master for select to anon,authenticated using(is_active);
create policy active_location_cuisine_read on public.location_cuisine_mapping for select to anon,authenticated using(is_active);
create policy approved_bases_read on public.meal_base_master for select to anon,authenticated using(is_active and quality_status='APPROVED');
create policy approved_sides_read on public.side_master for select to anon,authenticated using(is_active and quality_status='APPROVED');
create policy approved_affinities_read on public.base_side_affinity for select to anon,authenticated using(is_active and quality_status='APPROVED');
create policy registered_own_profile on public.user_profile for select to authenticated using(auth_user_id=auth.uid());
create policy registered_own_sessions on public.anonymous_sessions for select to authenticated using(profile_id in(select profile_id from user_profile where auth_user_id=auth.uid()));
create policy registered_own_preferences on public.user_cuisine_preference for select to authenticated using(profile_id in(select profile_id from user_profile where auth_user_id=auth.uid()));

revoke all on function public.assert_session_owner(uuid,text) from public,anon,authenticated;
revoke all on function public.recalculate_all_user_cuisine_preferences() from public,anon,authenticated;
revoke all on function public.profile_merge_plan(uuid,uuid) from public,anon,authenticated;
grant execute on function public.create_anonymous_profile_and_session(text,timestamptz) to anon,authenticated;
grant execute on function public.replace_session_cuisine_selections(uuid,text,uuid[]) to anon,authenticated;
grant execute on function public.create_recommendation_attempt(uuid,text,uuid,uuid,uuid,numeric,jsonb,uuid[]) to anon,authenticated;
grant execute on function public.update_recommendation_outcome(uuid,text,bigint,varchar,varchar) to anon,authenticated;
grant execute on function public.update_attempt_sides(uuid,text,bigint,jsonb) to anon,authenticated;
grant execute on function public.upgrade_anonymous_profile_to_registered(uuid,text,uuid) to authenticated;

commit;
