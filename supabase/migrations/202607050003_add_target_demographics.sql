begin;

alter table public.meals_inventory
  add column target_demographics text[] not null
  default array['Adult']::text[];

alter table public.meals_inventory
  add constraint meals_inventory_target_demographics_not_empty
  check (cardinality(target_demographics) > 0);

create index meals_inventory_target_demographics_idx
  on public.meals_inventory using gin (target_demographics);

commit;
