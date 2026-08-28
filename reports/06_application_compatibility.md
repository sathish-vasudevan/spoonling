# Application compatibility

Status: **PASS for the active application**

## Updates

- `app/api/session/route.ts` now creates an application session token without writing to removed prototype session tables.
- `app/api/locations/route.ts` returns the four districts and their normalized cuisine mappings.
- `app/api/recommendations/route.ts` uses the new meal-base, side, affinity, slot, cuisine, location and tag tables. The response keeps the existing UI DTO aliases (`base_component`, `side_components`) while database identifiers use the approved names.
- `app/page.tsx` now loads districts/cuisines from the normalized locations endpoint.
- `src/lib/database.types.ts` was regenerated for the 13 approved tables and stable text business keys.

## Verification

- `npm.cmd run build`: PASS (compile, lint/type validation, static generation).
- District selection: PASS; Chengalpattu, Chennai, Kancheepuram and Tiruvallur returned.
- Cuisine selection: PASS; `Tamil Tiffin` produced 10 matching recommendations only.
- Meal-base and side recommendations: PASS; results contained composed bases and affinity-ranked side arrays.
- Slot filtering: PASS for breakfast, lunch and dinner.
- Vegetarian and non-vegetarian filtering: PASS.
- Child-friendly filtering: PASS (10 results in smoke case).
- Senior-friendly filtering: PASS (4 results in smoke case).
- Recommendation ranking: PASS; returned scores were descending.
- Existing feedback-shaped requests remain accepted, but persistent personalization/history is intentionally not implemented because those runtime tables are outside the approved 13-table scope.

## Remaining historical files

Legacy loaders and offline analysis files under `scripts/`, old migrations, backup seeds, and `src/core/ppl.ts` remain as repository history. They are not referenced by the active API or build and must not be executed against the rebuilt schema. Package scripts for those legacy import commands should be treated as retired until a separately approved staging/import model exists.
