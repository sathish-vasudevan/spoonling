import assert from "node:assert/strict";
import test from "node:test";
import { rankMeals, type MealArm } from "./ppl.ts";

const candidate: MealArm = {
  id: "meal-1", base_component: "Dosa", side_components: [], base_item_group: "TIFFIN",
  base_carb_type: "Rice", cooking_methods: [], cuisine_tag: "Tamil", diet_preference: "VEG",
  primary_mood: "Comfort", meal_slots: ["DINNER"], child_friendly: true,
  senior_friendly: true, popularity_score: 80,
};

test("ranking is reproducible with injected randomness", () => {
  const context = {
    trends: [], rejectedBases: new Set<string>(), rejectedMoods: new Set<string>(),
    oilAverse: false, acceptedMealIds: new Set<string>(), random: () => 0.5,
    now: new Date("2026-01-01T00:00:00Z"),
  };
  const learning = [{ meal_id: "meal-1", alpha: 2, beta: 3, last_shown_at: null }];
  assert.deepEqual(rankMeals([candidate], learning, context), rankMeals([candidate], learning, context));
});

test("unseen meals retain deterministic inventory score", () => {
  const [ranked] = rankMeals([candidate], [], {
    trends: [], rejectedBases: new Set(), rejectedMoods: new Set(), oilAverse: false,
    acceptedMealIds: new Set(), random: () => { throw new Error("random should not be called"); },
  });
  assert.equal(ranked.score, 0.8);
});
