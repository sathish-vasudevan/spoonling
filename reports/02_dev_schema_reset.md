# DEV schema reset

- Project: `zaggwdmnoebtjediykhl`
- Migration: `202608050001_reset_and_create_meal_master_v1.sql`
- Removed: 35 explicitly listed application-owned public tables and their dependent public objects; `public.set_updated_at()`.
- Created: the 13 approved district-level meal-master tables, constraints, indexes, triggers and RLS policies.
- Excluded: `city_district_mapping`, `food_media_asset`, and all Supabase-managed schemas.
- Transaction: committed successfully.
- Imported rows: 3395.
