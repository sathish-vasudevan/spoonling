begin;

-- DEV-only replacement of application-owned public objects. Managed schemas are untouched.
do $$
declare object_name text;
begin
  foreach object_name in array array[
    'admin_data_review_queue','anonymous_sessions','app_profile','audit_log','base_side_affinity',
    'base_side_slot_rule','city_district_mapping','consent_log','cuisine_master','data_import_batch',
    'data_import_record','district_base_side_popularity','district_cuisine_popularity','event_inbox',
    'event_outbox','food_media_asset','location_cuisine_mapping','location_master',
    'meal_base_cuisine_mapping','meal_base_master','meal_base_slot_mapping','meal_base_tag_mapping',
    'meal_history_log','meal_history_side','meal_interaction_log','meal_recommendation',
    'meal_recommendation_side','meal_tag_master','privacy_request','profile_cuisine_preference',
    'profile_meal_learning','recommendation_model_config','side_cuisine_mapping','side_master',
    'side_tag_mapping'
  ] loop
    execute format('drop table if exists public.%I cascade', object_name);
  end loop;
end $$;
drop function if exists public.set_updated_at() cascade;

create function public.set_updated_at() returns trigger language plpgsql security invoker set search_path = '' as $$
begin new.updated_at = now(); return new; end
$$;

create table public.location_master (
  location_id text primary key, district_code text not null unique, district_name text not null unique,
  state_code text not null, state_name text not null, country_code text not null,
  reference_latitude numeric(9,6) not null, reference_longitude numeric(9,6) not null,
  status text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (status in ('active','inactive','draft'))
);
create table public.cuisine_master (
  cuisine_id text primary key, cuisine_code text not null unique, cuisine_name text not null unique,
  parent_cuisine_id text references public.cuisine_master(cuisine_id), cuisine_scope text not null,
  description text, status text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (cuisine_scope in ('cross_regional','fusion','global','regional','subregional','tradition')),
  check (status in ('active','inactive','draft')), check (parent_cuisine_id is null or parent_cuisine_id <> cuisine_id)
);
create table public.meal_tag_master (
  tag_id text primary key, tag_code text not null unique, tag_name text not null unique, tag_category text not null,
  value_type text not null, description text, status text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (value_type in ('boolean','score')), check (status in ('active','inactive','draft'))
);
create table public.meal_base_master (
  meal_base_id text primary key, meal_base_code text not null unique, meal_base_name text not null unique,
  meal_base_type text not null, default_serving_unit text not null, vegetarian_flag boolean not null,
  description text, status text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (meal_base_type in ('biryani','bowl','bread','fried_rice','mixed_rice','noodles','north_indian_meal','parotta','pasta','rice','snack','tiffin')),
  check (default_serving_unit in ('bowl','piece','plate')), check (status in ('active','inactive','draft'))
);
create table public.side_master (
  side_id text primary key, side_code text not null unique, side_name text not null unique,
  side_role text not null, side_category text not null, vegetarian_flag boolean not null,
  description text, status text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (side_role in ('optional_add_on','primary_side','secondary_side')),
  check (status in ('active','inactive','draft'))
);
create table public.location_cuisine_mapping (
  district_id text not null references public.location_master(location_id),
  cuisine_id text not null references public.cuisine_master(cuisine_id), relevance_score numeric(5,2) not null,
  is_native boolean not null, is_available boolean not null, status text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (district_id,cuisine_id), check (relevance_score between 0 and 100), check (status in ('active','inactive','draft'))
);
create table public.meal_base_cuisine_mapping (
  meal_base_id text not null references public.meal_base_master(meal_base_id),
  cuisine_id text not null references public.cuisine_master(cuisine_id), is_primary boolean not null,
  relevance_score numeric(5,2) not null, status text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (meal_base_id,cuisine_id), check (relevance_score between 0 and 100), check (status in ('active','inactive','draft'))
);
create unique index meal_base_one_primary_cuisine on public.meal_base_cuisine_mapping(meal_base_id) where is_primary and status='active';
create table public.side_cuisine_mapping (
  side_id text not null references public.side_master(side_id), cuisine_id text not null references public.cuisine_master(cuisine_id),
  is_primary boolean not null, relevance_score numeric(5,2) not null, status text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (side_id,cuisine_id), check (relevance_score between 0 and 100), check (status in ('active','inactive','draft'))
);
create unique index side_one_primary_cuisine on public.side_cuisine_mapping(side_id) where is_primary and status='active';
create table public.meal_base_slot_mapping (
  meal_base_id text not null references public.meal_base_master(meal_base_id), meal_slot text not null,
  applicability_score numeric(5,2) not null, is_default_slot boolean not null, status text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (meal_base_id,meal_slot), check (meal_slot in ('breakfast','lunch','evening_snack','dinner')),
  check (applicability_score between 0 and 100), check (status in ('active','inactive','draft'))
);
create table public.meal_base_tag_mapping (
  meal_base_id text not null references public.meal_base_master(meal_base_id), tag_id text not null references public.meal_tag_master(tag_id),
  tag_value numeric(5,2) not null, confidence_level text not null, source_type text not null, status text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (meal_base_id,tag_id), check (tag_value between 0 and 100), check (confidence_level in ('low','medium','high')),
  check (status in ('active','inactive','draft'))
);
create table public.side_tag_mapping (
  side_id text not null references public.side_master(side_id), tag_id text not null references public.meal_tag_master(tag_id),
  tag_value numeric(5,2) not null, confidence_level text not null, source_type text not null, status text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (side_id,tag_id), check (tag_value between 0 and 100), check (confidence_level in ('low','medium','high')),
  check (status in ('active','inactive','draft'))
);
create table public.base_side_affinity (
  meal_base_id text not null references public.meal_base_master(meal_base_id), side_id text not null references public.side_master(side_id),
  affinity_score numeric(5,2) not null, pairing_type text not null, is_default_side boolean not null,
  editorial_reason text, status text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (meal_base_id,side_id), check (affinity_score between 0 and 100),
  check (pairing_type in ('common','complementary','modern','regional_variation','traditional')),
  check (status in ('active','inactive','draft'))
);
create table public.base_side_slot_rule (
  rule_id text primary key, meal_base_id text not null references public.meal_base_master(meal_base_id),
  side_id text not null references public.side_master(side_id), meal_slot text not null, context_mode text not null,
  allowed_flag boolean not null, score_adjustment numeric(6,2) not null, rule_priority integer not null,
  reason text, status text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (meal_slot in ('breakfast','lunch','evening_snack','dinner')), check (context_mode in ('home','outside','either')),
  check (status in ('active','inactive','draft')), unique (meal_base_id,side_id,meal_slot,context_mode)
);

create index location_cuisine_filter_idx on public.location_cuisine_mapping(district_id,status,relevance_score desc);
create index meal_base_slot_filter_idx on public.meal_base_slot_mapping(meal_slot,status,applicability_score desc);
create index affinity_rank_idx on public.base_side_affinity(meal_base_id,status,is_default_side desc,affinity_score desc);
create index slot_rule_lookup_idx on public.base_side_slot_rule(meal_base_id,side_id,meal_slot,context_mode,status);

do $$ declare t text; begin foreach t in array array[
  'location_master','cuisine_master','meal_tag_master','meal_base_master','side_master','location_cuisine_mapping',
  'meal_base_cuisine_mapping','side_cuisine_mapping','meal_base_slot_mapping','meal_base_tag_mapping',
  'side_tag_mapping','base_side_affinity','base_side_slot_rule'
] loop
  execute format('create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at()',t,t);
  execute format('alter table public.%I enable row level security',t);
  execute format('alter table public.%I force row level security',t);
  execute format('create policy %I_active_read on public.%I for select to anon, authenticated using (status = ''active'')',t,t);
end loop; end $$;

commit;
