"""Local Streamlit dashboard for auditing Spoonling golden seed data."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import pandas as pd
import streamlit as st


ROOT = Path(__file__).resolve().parents[1]
LOCATIONS_CSV = ROOT / "supabase" / "seeds" / "locations_cuisine_mapping.csv"
MEALS_CSV = ROOT / "supabase" / "seeds" / "meals_inventory.csv"
VALID_DEMOGRAPHICS = {"Child", "Senior", "Adult"}


def parse_pg_array(value: Any) -> list[str]:
    """Parse CSV-escaped PostgreSQL text arrays without evaluating input."""
    if value is None or (not isinstance(value, (list, tuple)) and pd.isna(value)):
        return []
    if isinstance(value, (list, tuple)):
        return [str(item).strip() for item in value if str(item).strip()]

    text = str(value).strip()
    if not text or text.upper() == "NULL" or text == "{}":
        return []
    if text.startswith("{") and text.endswith("}"):
        text = text[1:-1]

    # PostgreSQL arrays are CSV-like: quoted values may contain commas, and
    # embedded quotes/backslashes use PostgreSQL escaping conventions.
    items = re.findall(r'"((?:[^"\\]|\\.|"")*)"|([^,]+)', text)
    parsed: list[str] = []
    for quoted, unquoted in items:
        item = quoted if quoted != "" else unquoted
        item = item.replace('""', '"').replace(r'\"', '"').replace(r"\\", "\\").strip()
        if item and item.upper() != "NULL":
            parsed.append(item)
    return parsed


def parse_mood_json(value: Any) -> tuple[dict[str, float], bool]:
    if isinstance(value, dict):
        payload = value
    else:
        try:
            payload = json.loads(str(value))
        except (TypeError, ValueError, json.JSONDecodeError):
            return {}, False
    if not isinstance(payload, dict) or not payload:
        return {}, False
    try:
        scores = {str(key): float(score) for key, score in payload.items()}
    except (TypeError, ValueError):
        return {}, False
    return scores, abs(sum(scores.values()) - 100.0) < 1e-9


@st.cache_data(show_spinner=False)
def load_data() -> tuple[pd.DataFrame, pd.DataFrame]:
    locations = pd.read_csv(LOCATIONS_CSV, dtype=str, keep_default_na=False)
    meals = pd.read_csv(MEALS_CSV, dtype=str, keep_default_na=False)

    for column in ("local_cuisines", "adopted_cuisines", "regionally_trending"):
        locations[f"{column}_list"] = locations[column].map(parse_pg_array)
    meals["target_demographics_list"] = meals["target_demographics"].map(parse_pg_array)
    meals["side_components_list"] = meals["side_components"].map(parse_pg_array)
    mood_results = meals["mood_tile_distribution"].map(parse_mood_json)
    meals["mood_distribution_dict"] = mood_results.map(lambda result: result[0])
    meals["mood_total_valid"] = mood_results.map(lambda result: result[1])
    return locations, meals


def safe_percentage(numerator: int, denominator: int) -> float:
    return 100.0 * numerator / denominator if denominator else 0.0


def render_cuisine(cuisine: str, cuisine_meals: pd.DataFrame, key_prefix: str) -> None:
    diet = cuisine_meals["diet_preference"].str.strip().str.casefold()
    demographics = cuisine_meals["target_demographics_list"]
    child_safe = demographics.map(lambda tags: "Child" in tags)
    senior_safe = demographics.map(lambda tags: "Senior" in tags)
    adult_only = demographics.map(lambda tags: set(tags) == {"Adult"})

    left, right = st.columns(2)
    with left:
        st.markdown("**Diet breakdown**")
        st.write(f"🥬 Veg: **{int(diet.eq('veg').sum())}**")
        st.write(f"🍗 Non-Veg: **{int(diet.isin(['non-veg', 'non veg', 'nonveg']).sum())}**")
        st.write(f"🥚 Egg: **{int(diet.isin(['egg', 'eggetarian']).sum())}**")
    with right:
        st.markdown("**Demographic breakdown**")
        st.write(f"🧒 Child-Safe: **{int(child_safe.sum())}**")
        st.write(f"👴 Senior-Safe: **{int(senior_safe.sum())}**")
        st.write(f"🧑 Adult-Only: **{int(adult_only.sum())}**")

    query = st.text_input(
        "Search dishes",
        key=f"search_{key_prefix}",
        placeholder="Search base dish, sides, diet, carb, demographic, or mood…",
    ).strip()
    diet_options = sorted(value for value in cuisine_meals["diet_preference"].unique() if value)
    selected_diets = st.multiselect(
        "Filter by diet", diet_options, key=f"diet_{key_prefix}", placeholder="All diets"
    )

    table = cuisine_meals.copy()
    if selected_diets:
        table = table[table["diet_preference"].isin(selected_diets)]
    display_columns = [
        "base_component",
        "side_components",
        "diet_preference",
        "target_demographics",
        "base_carb_type",
        "mood_tile_distribution",
    ]
    display = table[display_columns].copy()
    display["side_components"] = table["side_components_list"].map(lambda values: ", ".join(values))
    display["target_demographics"] = table["target_demographics_list"].map(
        lambda values: ", ".join(values)
    )
    display["mood_tile_distribution"] = table["mood_distribution_dict"].map(
        lambda values: ", ".join(f"{key}: {score:g}" for key, score in values.items())
    )
    if query:
        matches = display.fillna("").astype(str).apply(
            lambda column: column.str.contains(query, case=False, regex=False)
        )
        display = display[matches.any(axis=1)]
    st.dataframe(display, hide_index=True, width="stretch")
    st.caption(f"Showing {len(display):,} of {len(cuisine_meals):,} dishes")


def render_visual_dashboard(locations: pd.DataFrame, meals: pd.DataFrame) -> None:
    st.subheader("Golden Data Inspection")
    st.caption("Visual audit of the current Supabase seed data")
    all_states = sorted(value for value in locations["state_province"].unique() if value)
    default_states = ["Tamil Nadu"] if "Tamil Nadu" in all_states else all_states[:1]
    selected_states = st.sidebar.multiselect(
        "State / Region", all_states, default=default_states, help="Choose one or more regions to inspect."
    )
    include_adopted = st.sidebar.checkbox("Include adopted cuisines", value=False)
    st.sidebar.caption(f"Source: {LOCATIONS_CSV.relative_to(ROOT)}")
    st.sidebar.caption(f"Source: {MEALS_CSV.relative_to(ROOT)}")

    selected_locations = locations[locations["state_province"].isin(selected_states)]
    cuisine_column = "all_cuisines_list"
    selected_locations = selected_locations.copy()
    selected_locations[cuisine_column] = selected_locations.apply(
        lambda row: list(
            dict.fromkeys(
                row["local_cuisines_list"]
                + (row["adopted_cuisines_list"] if include_adopted else [])
            )
        ),
        axis=1,
    )
    mapped_cuisines = {c for values in selected_locations[cuisine_column] for c in values}
    region_meals = meals[meals["cuisine_tag"].isin(mapped_cuisines)]
    demographic_safe = meals["target_demographics_list"].map(
        lambda tags: bool({"Child", "Senior"}.intersection(tags))
    )

    kpi1, kpi2, kpi3, kpi4 = st.columns(4)
    kpi1.metric("Total Cities Mapped", f"{locations['locality_city'].nunique():,}")
    kpi2.metric("Total Unique Cuisines Available", f"{meals['cuisine_tag'].nunique():,}")
    kpi3.metric("Total Master Dishes/Meals", f"{len(meals):,}")
    kpi4.metric("Demographic Safety", f"{safe_percentage(int(demographic_safe.sum()), len(meals)):.1f}%")

    st.divider()
    st.header("Location → Cuisine → Meal hierarchy")
    if not selected_states:
        st.info("Select at least one State / Region in the sidebar.")
    elif selected_locations.empty:
        st.warning("No mapped cities were found for the selected region.")
    else:
        for row_index, row in selected_locations.sort_values("locality_city").iterrows():
            city = row["locality_city"]
            cuisines = row[cuisine_column]
            city_meals = region_meals[region_meals["cuisine_tag"].isin(cuisines)]
            city_label = f"🏙️ {city} ({len(cuisines):,} Local Cuisines, {len(city_meals):,} Dishes)"
            with st.expander(city_label):
                if not cuisines:
                    st.warning("No cuisines are mapped to this city.")
                for cuisine_index, cuisine in enumerate(cuisines):
                    cuisine_meals = meals[meals["cuisine_tag"].eq(cuisine)]
                    # A bordered container supplies a stable nested tree node;
                    # Streamlit does not permit st.expander inside st.expander.
                    with st.container(border=True):
                        st.subheader(f"📌 {cuisine} ({len(cuisine_meals):,} Dishes)")
                        render_cuisine(cuisine, cuisine_meals, f"{row_index}_{cuisine_index}")

    st.divider()
    st.header("Automated Audit Check")
    all_mapped_cuisines = {
        cuisine
        for column in ("local_cuisines_list", "adopted_cuisines_list")
        for values in locations[column]
        for cuisine in values
    }
    meal_cuisines = set(meals["cuisine_tag"].dropna())
    orphaned = sorted(all_mapped_cuisines - meal_cuisines)
    invalid_demographic_mask = meals["target_demographics_list"].map(
        lambda tags: not tags or bool(set(tags) - VALID_DEMOGRAPHICS)
    )
    invalid_demographics = meals[invalid_demographic_mask]
    invalid_moods = meals[~meals["mood_total_valid"]]

    issue_count = len(orphaned) + len(invalid_demographics) + len(invalid_moods)
    if issue_count == 0:
        st.success("All automated checks passed. No orphaned cuisines or invalid meal tags were found.")
    else:
        st.error(f"Audit found {issue_count:,} issue(s). Review these before approving the upload.")

    with st.expander(f"Orphaned Cuisines — {len(orphaned):,}", expanded=bool(orphaned)):
        if orphaned:
            st.dataframe(pd.DataFrame({"cuisine_tag": orphaned}), hide_index=True, width="stretch")
        else:
            st.success("Every mapped cuisine has at least one linked dish.")
    with st.expander(
        f"Invalid or Missing Target Demographics — {len(invalid_demographics):,}",
        expanded=not invalid_demographics.empty,
    ):
        if invalid_demographics.empty:
            st.success("Every dish has one or more valid demographic tags.")
        else:
            st.dataframe(
                invalid_demographics[["id", "base_component", "cuisine_tag", "target_demographics"]],
                hide_index=True,
                width="stretch",
            )
    with st.expander(
        f"Mood Distributions Not Totalling 100 — {len(invalid_moods):,}",
        expanded=not invalid_moods.empty,
    ):
        if invalid_moods.empty:
            st.success("Every mood distribution is valid and totals 100.")
        else:
            st.dataframe(
                invalid_moods[["id", "base_component", "cuisine_tag", "mood_tile_distribution"]],
                hide_index=True,
                width="stretch",
            )


def main() -> None:
    st.set_page_config(page_title="Spoonling Golden Data Audit", page_icon="🥄", layout="wide")
    st.title("🥄 Spoonling Golden Data Inspection")

    try:
        locations, meals = load_data()
    except FileNotFoundError as exc:
        st.error(f"Required seed file was not found: {exc.filename}")
        st.stop()
    except Exception as exc:
        st.exception(exc)
        st.stop()

    render_visual_dashboard(locations, meals)


if __name__ == "__main__":
    main()
