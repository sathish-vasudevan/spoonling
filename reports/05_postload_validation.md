# Post-load validation

Status: **PASS**

| Check | Actual | Expected | Status |
|---|---:|---:|---|
| count_location_master | 4 | 4 | PASS |
| count_cuisine_master | 14 | 14 | PASS |
| count_meal_tag_master | 20 | 20 | PASS |
| count_meal_base_master | 160 | 160 | PASS |
| count_side_master | 151 | 151 | PASS |
| count_location_cuisine_mapping | 56 | 56 | PASS |
| count_meal_base_cuisine_mapping | 270 | 270 | PASS |
| count_side_cuisine_mapping | 328 | 328 | PASS |
| count_meal_base_slot_mapping | 321 | 321 | PASS |
| count_meal_base_tag_mapping | 631 | 631 | PASS |
| count_side_tag_mapping | 485 | 485 | PASS |
| count_base_side_affinity | 862 | 862 | PASS |
| count_base_side_slot_rule | 93 | 93 | PASS |
| unapproved_districts | 0 | 0 | PASS |
| excluded_tables | 0 | 0 | PASS |
| out_of_range_scores | 0 | 0 | PASS |
| active_bases_without_affinity | 0 | 0 | PASS |
| active_sides_without_affinity | 0 | 0 | PASS |
| vegetarian_nonvegetarian_defaults | 0 | 0 | PASS |
| duplicate_primary_or_composite_keys | 0 | 0 | PASS |
| orphan_foreign_keys | 0 | 0 | PASS |

Total expected and actual rows: **3,395**. PostgreSQL primary/unique constraints enforce duplicate prevention.
