# Pre-load validation

Status: **PASS**

The approved `meal_master_seed_v1` package validator completed with zero errors across all 13 CSV files. The following blocking checks passed:

- UTF-8 readable and structurally valid CSV files
- Exact headers for the replacement schema
- Required fields populated and valid datatypes/booleans/status values
- Stable primary keys and composite keys unique
- All scores and tag values within 0–100; permitted slot/context vocabularies only
- All foreign-key references resolve inside the package
- Every `rule_id` is unique and affinities have no duplicate base-side relationship
- Geography contains only Chennai, Tiruvallur, Kancheepuram, and Chengalpattu districts
- No locality, city-zone, pincode, city-district mapping, or food-media data exists
- Vegetarian bases have no non-vegetarian default sides
- Every active base and side participates in at least one affinity

Expected load total: **3,395 rows**.

Source evidence: `docs/validation_report.csv`, `docs/quality_corrections.csv`, and a fresh execution of `scripts/validate_package.py`.
