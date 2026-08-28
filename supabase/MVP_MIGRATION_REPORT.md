# MVP migration report

## 1. Current-schema assessment

The legacy schema has `locations_cuisine_mapping` with cuisine arrays, `meals_inventory` with side arrays, browser-created `anonymous_sessions`, and separate history/PPL event tables. Public clients can insert arbitrary session/history rows. There are no Edge Functions, views, or checked-in generated database types. Existing migrations, seeds, import scripts, the direct-Postgres recommendation route, and browser Supabase queries were inspected.

## 2. Final migration plan

`202607160001` adds the normalized MVP model and renames (but does not delete) the legacy session table. `202607160002` copies deterministic location, cuisine, base, and session data. Legacy sides enter `PENDING`; no automatic affinity is inferred. `202607160003` adds ownership-checked RPCs and RLS. Apply in order in a staging branch, run verification, review pending sides, then cut application reads over.

## 3-6. Schema, data, RLS, and RPCs

The three versioned files contain constraints, indexes, the single `set_updated_at` function, data normalization, RLS, and eight requested service functions. Anonymous ownership uses a 256-bit token in an HttpOnly same-site cookie; only `session_id` is in localStorage. Raw sensitive tables have no anonymous policies. Registered access is tied to `auth.uid()`. Administrative recalculation and merge-plan functions are revoked from clients. A merge is deliberately only planned, never automatically executed.

## 7-9. Types, application, and seeds

`src/lib/database.types.ts` captures the new controlled values and principal rows. `/api/session` creates server-owned sessions; the browser now stores only `session_id`. `src/core/side-scoring.ts` centralizes versioned tunable weights and evaluates the complete selected-side set. The seed template intentionally contains no unreviewed affinities.

The existing recommendation route still targets legacy inventory during the staged dual-read period. It must be switched only after pending side attributes and affinities are reviewed and verification passes; doing so earlier would silently remove most recommendations.

## 10-11. Tests and verification

`tests/mvp_schema_test.sql` covers critical uniqueness and constraint cases transactionally. `verification/mvp_verification.sql` reconciles legacy/new counts and exposes pending review queues. Application-side scoring is deterministic and keeps missing affinities out of automatic candidates without constraining manual side search.

## 12. Rollback strategy

Before applying, take a Supabase backup. These migrations do not drop legacy data. For pre-cutover rollback, point application reads back to legacy tables, drop only the new tables in reverse foreign-key order, rename `anonymous_sessions_legacy` to `anonymous_sessions`, and restore its original policies. Do not run that cleanup after new attempts exist without exporting them first.

## 13. Final status and data quality

Structural implementation is complete in source, but no migration was pushed to production. Review queues are intentional: imported sides have unknown taste/texture/role, so they are `PENDING`, and affinities await manual approval. Run the verification SQL against a staging clone to obtain authoritative duplicate, unmapped, missing-reference, and row-reconciliation counts before production deployment.

### Known conflict handled safely

The specification requires secure anonymous ownership while also allowing only `session_id` in localStorage. A session UUID alone cannot authenticate ownership. The implementation therefore keeps the ownership secret in an HttpOnly cookie and the session ID in localStorage. The database stores only the token hash.
