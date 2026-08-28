# Supabase setup

The migration in `migrations/` implements the four tables from the `db` sheet
of `Workspace/Openr.xlsx`.

Apply it to the linked project with either:

```bash
supabase link --project-ref zaggwdmnoebtjediykhl
supabase db push
```

or paste the migration into the Supabase SQL editor and run it once.

For a hosted project, run `migrations/202607050001_create_spoonling_schema.sql`
in the SQL editor first, then run `seed.sql`. The seed is idempotent and adds
one linked test record to each table. Its final query verifies all four rows.

The browser client is exported from `src/lib/supabase/client.ts`. Install its
runtime dependency in the application scaffold:

```bash
npm install @supabase/supabase-js
```

Only the publishable key belongs in `NEXT_PUBLIC_*`. Never place a Supabase
service-role key in a browser-visible environment variable.

## Deliberate schema boundary

This migration mirrors the workbook's database sheet. It does not invent
columns for PPL state (`alpha`, `beta`, shown/rejected events, or rejected
base/mood sets). Those requirements conflict across workbook sheets and need a
separate decision before extending the schema.
