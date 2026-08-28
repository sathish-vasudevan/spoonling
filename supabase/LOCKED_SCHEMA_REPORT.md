# Locked MVP schema report

## Creation order

Geography/cuisine → base/side masters → cuisine, affinity, slot and tag mappings → profile/session → recommendation/history/interaction → learning/popularity → model configuration → review/media/import → outbox/inbox → audit/consent/privacy.

## Reset scope

The reset migration removes only named `public` application tables/functions. It never drops `public`, never uses schema-level cascade, and does not touch `auth`, `storage`, `realtime`, `extensions`, `supabase_migrations`, or `vault`. Removed legacy structures include `meals_inventory`, `locations_cuisine_mapping`, `session_meal_learning`, `session_preference_flags`, the prior July normalized prototype, and explicitly postponed experimental tables when present.

## Rollback

This is a destructive development reset. Roll back by restoring the pre-migration database backup/export and reverting these five migrations. A down migration is intentionally not supplied because it could imply lossy reconstruction of legacy array data. Supabase Auth users and Storage content remain intact.

## Security

All 35 tables have RLS enabled and forced. Active/approved reference data is read-only to `anon`/`authenticated`. Authenticated users can read their linked profile records; only their profile and a new privacy request have direct client write paths. Anonymous session creation and all recommendation, event, learning, admin/import, model, audit and infrastructure writes require trusted server/service-role code.

No inventory, cuisine, base, side, affinity, district, or model rows are seeded.
