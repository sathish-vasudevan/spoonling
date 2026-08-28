begin;

create extension if not exists pgcrypto;

create table public.location_master (
  location_id uuid primary key default gen_random_uuid(), country_code varchar(2) not null,
  state_name varchar(100) not null, city_name varchar(100) not null, area_name varchar(100),
  is_active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (country_code = upper(country_code) and length(country_code) = 2),
  check (btrim(state_name) <> '' and btrim(city_name) <> '' and (area_name is null or btrim(area_name) <> ''))
);
create unique index uq_location_master on public.location_master(country_code, lower(state_name), lower(city_name), coalesce(lower(area_name), ''));
create index location_master_city_idx on public.location_master(lower(city_name));
create index location_master_city_area_idx on public.location_master(lower(city_name), lower(area_name));
create index location_master_active_idx on public.location_master(is_active) where is_active;

create table public.cuisine_master (
  cuisine_id uuid primary key default gen_random_uuid(), cuisine_name varchar(100) not null,
  cuisine_group varchar(100), origin_country varchar(100), origin_state varchar(100),
  cuisine_scope varchar(30) not null default 'REGIONAL', is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (btrim(cuisine_name) <> ''), check (cuisine_scope in ('LOCAL','REGIONAL','NATIONAL','GLOBAL','FUSION'))
);
create unique index uq_cuisine_master_name on public.cuisine_master(lower(cuisine_name));

create table public.location_cuisine_mapping (
  mapping_id uuid primary key default gen_random_uuid(), location_id uuid not null references public.location_master,
  cuisine_id uuid not null references public.cuisine_master, relationship_type varchar(30) not null default 'AVAILABLE',
  base_relevance_score smallint not null default 50, is_featured boolean not null default false,
  is_active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(location_id,cuisine_id), check (relationship_type in ('NATIVE','REGIONAL','POPULAR','AVAILABLE')),
  check (base_relevance_score between 0 and 100)
);
create index location_cuisine_location_idx on public.location_cuisine_mapping(location_id, is_active, base_relevance_score desc);
create index location_cuisine_cuisine_idx on public.location_cuisine_mapping(cuisine_id);

create table public.meal_base_master (
  base_id uuid primary key default gen_random_uuid(), base_name varchar(150) not null,
  cuisine_id uuid not null references public.cuisine_master, base_category varchar(40) not null,
  diet_type varchar(20) not null, context_mode varchar(20) not null default 'BOTH',
  base_popularity_score smallint not null default 50, side_requirement varchar(20) not null default 'OPTIONAL',
  minimum_side_count smallint not null default 0, maximum_side_count smallint not null default 2,
  is_active boolean not null default true, source_type varchar(20) not null default 'MANUAL',
  quality_status varchar(20) not null default 'APPROVED', created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (base_category in ('TIFFIN','RICE_MEAL','BREAD','BIRYANI','NOODLES','SNACK','SOUP','DESSERT','BEVERAGE','OTHER')),
  check (diet_type in ('VEG','NON_VEG','EGG','VEGAN')), check (context_mode in ('HOME','OUTSIDE','BOTH')),
  check (base_popularity_score between 0 and 100), check (side_requirement in ('REQUIRED','OPTIONAL','NOT_APPLICABLE')),
  check (minimum_side_count >= 0 and maximum_side_count >= minimum_side_count),
  check ((side_requirement <> 'NOT_APPLICABLE' or minimum_side_count = 0) and (side_requirement <> 'REQUIRED' or minimum_side_count >= 1)),
  check (source_type in ('MANUAL','AI','IMPORT','USER_SUGGESTED')), check (quality_status in ('DRAFT','PENDING','APPROVED','REJECTED'))
);
create unique index uq_meal_base_name_cuisine on public.meal_base_master(cuisine_id,lower(base_name));
create index meal_base_recommendation_idx on public.meal_base_master(cuisine_id,diet_type,context_mode) where is_active and quality_status='APPROVED';

create table public.side_master (
  side_id uuid primary key default gen_random_uuid(), side_name varchar(150) not null,
  cuisine_id uuid references public.cuisine_master, side_category varchar(40) not null, diet_type varchar(20) not null,
  context_mode varchar(20) not null default 'BOTH', taste_profile varchar(30) not null,
  heat_level smallint not null default 0, richness_level smallint not null default 0,
  texture_profile varchar(30) not null, side_role varchar(30) not null,
  side_popularity_score smallint not null default 50, is_active boolean not null default true,
  source_type varchar(20) not null default 'MANUAL', quality_status varchar(20) not null default 'APPROVED',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (side_category in ('CURRY','GRAVY','CHUTNEY','CONDIMENT','FRY','PORIYAL','RAITA','KOOTU','CRUNCH','ADD_ON','SALAD','OTHER')),
  check (diet_type in ('VEG','NON_VEG','EGG','VEGAN')), check (context_mode in ('HOME','OUTSIDE','BOTH')),
  check (taste_profile in ('MILD','SPICY','SOUR','SWEET','SAVOURY','TANGY','BITTER','CREAMY','MIXED')),
  check (heat_level between 0 and 5 and richness_level between 0 and 5),
  check (texture_profile in ('LIQUID','SEMI_LIQUID','CREAMY','DRY','CRISPY','SOFT','CHUNKY')),
  check (side_role in ('PRIMARY_GRAVY','COOLING','NEUTRALIZER','CONTRAST','CRUNCH','CONDIMENT','PROTEIN','VEGETABLE')),
  check (side_popularity_score between 0 and 100), check (source_type in ('MANUAL','AI','IMPORT','USER_SUGGESTED')),
  check (quality_status in ('DRAFT','PENDING','APPROVED','REJECTED'))
);
create unique index uq_side_name_cuisine on public.side_master(lower(side_name),coalesce(cuisine_id,'00000000-0000-0000-0000-000000000000'::uuid));
create index side_recommendation_idx on public.side_master(cuisine_id,diet_type,context_mode) where is_active and quality_status='APPROVED';

create table public.base_side_affinity (
  affinity_id uuid primary key default gen_random_uuid(), base_id uuid not null references public.meal_base_master,
  side_id uuid not null references public.side_master, applicable_cuisine_id uuid references public.cuisine_master,
  affinity_score smallint not null, is_active boolean not null default true,
  source_type varchar(20) not null default 'MANUAL', quality_status varchar(20) not null default 'APPROVED',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (affinity_score between 1 and 100), check (source_type in ('MANUAL','AI','IMPORT','USER_SUGGESTED')),
  check (quality_status in ('DRAFT','PENDING','APPROVED','REJECTED'))
);
create unique index uq_base_side_affinity on public.base_side_affinity(base_id,side_id,coalesce(applicable_cuisine_id,'00000000-0000-0000-0000-000000000000'::uuid));
create index base_side_affinity_base_idx on public.base_side_affinity(base_id) where is_active and quality_status='APPROVED';

create table public.user_profile (
  profile_id uuid primary key default gen_random_uuid(), auth_user_id uuid unique references auth.users(id) on delete set null,
  profile_type varchar(20) not null default 'ANONYMOUS', created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (profile_type in ('ANONYMOUS','REGISTERED')),
  check ((profile_type='ANONYMOUS' and auth_user_id is null) or (profile_type='REGISTERED' and auth_user_id is not null))
);

-- A random browser nonce is hashed server-side. The digest, never the nonce, is persisted.
alter table public.anonymous_sessions rename to anonymous_sessions_legacy;
create table public.anonymous_sessions (
  session_id uuid primary key default gen_random_uuid(), profile_id uuid not null references public.user_profile,
  location_id uuid references public.location_master, diet_type varchar(20), context_mode varchar(20), meal_slot varchar(20),
  ownership_token_hash text not null, created_at timestamptz not null default now(), last_active_at timestamptz not null default now(), expires_at timestamptz,
  check (diet_type is null or diet_type in ('VEG','NON_VEG','EGG','VEGAN','NO_PREFERENCE')),
  check (context_mode is null or context_mode in ('HOME','OUTSIDE','BOTH')),
  check (meal_slot is null or meal_slot in ('BREAKFAST','LUNCH','DINNER','SNACK'))
);
create index anonymous_sessions_profile_idx on public.anonymous_sessions(profile_id);
create index anonymous_sessions_active_idx on public.anonymous_sessions(last_active_at desc);

create table public.session_cuisine_selection (
  session_cuisine_id uuid primary key default gen_random_uuid(), session_id uuid not null references public.anonymous_sessions on delete cascade,
  cuisine_id uuid not null references public.cuisine_master, selection_order smallint, selected_at timestamptz not null default now(),
  unique(session_id,cuisine_id), check (selection_order is null or selection_order > 0)
);

create table public.recommendation_attempt_log (
  attempt_id bigint generated by default as identity primary key, recommendation_request_id uuid not null,
  session_id uuid not null references public.anonymous_sessions, attempt_number smallint not null,
  location_id uuid references public.location_master, cuisine_id uuid references public.cuisine_master,
  base_id uuid not null references public.meal_base_master, outcome varchar(20), recommendation_score numeric(8,2),
  rejection_reason varchar(50), meal_slot varchar(20), context_mode varchar(20), event_context jsonb,
  shown_at timestamptz not null default now(), actioned_at timestamptz,
  unique(recommendation_request_id,attempt_number), check (attempt_number > 0),
  check (outcome is null or outcome in ('REFRESHED','ACCEPTED','REJECTED','SAVED','ABANDONED')),
  check (rejection_reason is null or rejection_reason in ('NOT_IN_MOOD','DISLIKE_BASE','DISLIKE_SIDE','TOO_HEAVY','TOO_LIGHT','WRONG_CUISINE','ALREADY_ATE_RECENTLY','OTHER')),
  check (meal_slot is null or meal_slot in ('BREAKFAST','LUNCH','DINNER','SNACK')),
  check (context_mode is null or context_mode in ('HOME','OUTSIDE','BOTH')),
  check ((outcome is null and actioned_at is null) or (outcome is not null and actioned_at is not null))
);
create index attempt_session_shown_idx on public.recommendation_attempt_log(session_id,shown_at desc);
create index attempt_request_idx on public.recommendation_attempt_log(recommendation_request_id,attempt_number);
create index attempt_base_idx on public.recommendation_attempt_log(base_id);
create index attempt_cuisine_idx on public.recommendation_attempt_log(cuisine_id);
create index attempt_outcome_idx on public.recommendation_attempt_log(outcome,shown_at desc);
create index attempt_location_idx on public.recommendation_attempt_log(location_id,shown_at desc);

create table public.recommendation_attempt_side (
  attempt_side_id bigint generated by default as identity primary key, attempt_id bigint not null references public.recommendation_attempt_log on delete cascade,
  side_id uuid not null references public.side_master, side_order smallint, selection_source varchar(20) not null,
  side_outcome varchar(20) not null default 'KEPT', created_at timestamptz not null default now(),
  unique(attempt_id,side_id), check (side_order is null or side_order > 0),
  check (selection_source in ('RECOMMENDED','USER_ADDED')), check (side_outcome in ('KEPT','REMOVED','REPLACED'))
);

create table public.user_cuisine_preference (
  preference_id uuid primary key default gen_random_uuid(), profile_id uuid not null references public.user_profile on delete cascade,
  cuisine_id uuid not null references public.cuisine_master, selection_count integer not null default 0, shown_count integer not null default 0,
  accepted_count integer not null default 0, rejected_count integer not null default 0, refresh_count integer not null default 0,
  last_selected_at timestamptz, last_accepted_at timestamptz, preference_score numeric(8,2) not null default 50,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(profile_id,cuisine_id),
  check (selection_count>=0 and shown_count>=0 and accepted_count>=0 and rejected_count>=0 and refresh_count>=0),
  check (preference_score between 0 and 100)
);

create or replace function public.set_updated_at() returns trigger language plpgsql security invoker set search_path='' as $$
begin new.updated_at=now(); return new; end; $$;
do $$ declare t text; begin foreach t in array array['location_master','cuisine_master','location_cuisine_mapping','meal_base_master','side_master','base_side_affinity','user_profile','user_cuisine_preference'] loop
  execute format('create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at()',t,t);
end loop; end $$;

commit;
