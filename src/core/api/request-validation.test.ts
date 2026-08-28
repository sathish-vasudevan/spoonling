import assert from "node:assert/strict";
import test from "node:test";
import { parseInteractionInput, parseRecommendationInput, readJson } from "./request-validation.ts";

const id = "123e4567-e89b-42d3-a456-426614174000";
const valid = { type: "REJECTED", mealId: id, recommendationId: id, locationId: id, sides: ["Raita"] };

test("accepts a bounded interaction payload", () => {
  assert.deepEqual(parseInteractionInput(valid), valid);
});

for (const [name, input] of [
  ["unknown action", { ...valid, type: "DELETED" }],
  ["invalid meal ID", { ...valid, mealId: "meal" }],
  ["missing recommendation ownership key", { ...valid, recommendationId: undefined }],
  ["too many sides", { ...valid, sides: Array(11).fill("Side") }],
  ["oversized side", { ...valid, sides: ["x".repeat(151)] }],
] as const) {
  test(`rejects ${name}`, () => assert.equal(parseInteractionInput(input), null));
}

test("malformed JSON is returned as null", async () => {
  const request = new Request("http://localhost", { method: "POST", body: "{" });
  assert.equal(await readJson(request), null);
});

test("bounds recommendation filters and exclusions", () => {
  const recommendation = {
    sessionToken: id, locationId: id, cuisineIds: [id], diets: ["VEG"],
    mealSlot: "DINNER", kids: false, seniors: false, excludedMealIds: [id],
  };
  assert.deepEqual(parseRecommendationInput(recommendation), recommendation);
  assert.equal(parseRecommendationInput({ ...recommendation, cuisineIds: Array(51).fill(id) }), null);
  assert.equal(parseRecommendationInput({ ...recommendation, excludedMealIds: Array(101).fill(id) }), null);
  assert.equal(parseRecommendationInput({ ...recommendation, diets: [] }), null);
});
