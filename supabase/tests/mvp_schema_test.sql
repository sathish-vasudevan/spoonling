begin;
do $$ declare c uuid; l uuid; b uuid; s uuid; p uuid; sess uuid; a bigint; begin
insert into cuisine_master(cuisine_name) values('Case Test') returning cuisine_id into c;
begin insert into cuisine_master(cuisine_name) values('case test'); raise exception 'case unique failed'; exception when unique_violation then null; end;
insert into location_master(country_code,state_name,city_name) values('IN','Tamil Nadu','Test City') returning location_id into l;
begin insert into location_master(country_code,state_name,city_name) values('IN','tamil nadu','test city'); raise exception 'location unique failed'; exception when unique_violation then null; end;
begin insert into meal_base_master(base_name,cuisine_id,base_category,diet_type,side_requirement,minimum_side_count) values('Bad',c,'OTHER','VEG','REQUIRED',0); raise exception 'required side check failed'; exception when check_violation then null; end;
insert into meal_base_master(base_name,cuisine_id,base_category,diet_type) values('Base',c,'OTHER','VEG') returning base_id into b;
insert into side_master(side_name,cuisine_id,side_category,diet_type,taste_profile,texture_profile,side_role) values('Side',c,'OTHER','VEG','MILD','SOFT','CONTRAST') returning side_id into s;
insert into base_side_affinity(base_id,side_id,affinity_score) values(b,s,80);
begin insert into base_side_affinity(base_id,side_id,affinity_score) values(b,s,90); raise exception 'null affinity unique failed'; exception when unique_violation then null; end;
insert into user_profile values(default,default,default,default,default) returning profile_id into p;
insert into anonymous_sessions(profile_id,ownership_token_hash) values(p,'test') returning session_id into sess;
insert into recommendation_attempt_log(recommendation_request_id,session_id,attempt_number,base_id) values(gen_random_uuid(),sess,1,b) returning attempt_id into a;
insert into recommendation_attempt_side(attempt_id,side_id,selection_source) values(a,s,'RECOMMENDED');
begin insert into recommendation_attempt_side(attempt_id,side_id,selection_source) values(a,s,'USER_ADDED'); raise exception 'attempt side unique failed'; exception when unique_violation then null; end;
end $$;
rollback;
