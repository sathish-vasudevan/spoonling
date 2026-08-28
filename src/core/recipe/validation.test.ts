import assert from "node:assert/strict";
import test from "node:test";
import { parseGeneratedRecipe, parseRecipeRequest } from "./validation.ts";

test("accepts a selected meal with cuisine, sides, and safe defaults", () => {
  assert.deepEqual(parseRecipeRequest({
    meal: "Ven Pongal",
    sides: ["Coconut Chutney", "Sambar"],
    servings: 3,
    cuisine: "Tamil Nadu",
  }), {
    meal: "Ven Pongal",
    sides: ["Coconut Chutney", "Sambar"],
    servings: 3,
    cuisine: "Tamil Nadu",
    spicePreference: undefined,
    childFriendly: false,
    seniorFriendly: false,
  });
});

test("accepts a meal without sides and applies the serving default", () => {
  const request = parseRecipeRequest({ meal: "Curd Rice" });
  assert.equal(request?.servings, 3);
  assert.deepEqual(request?.sides, []);
});

test("rejects a request without a meal name", () => {
  assert.equal(parseRecipeRequest({ sides: [] }), null);
  assert.equal(parseRecipeRequest({ meal: "   " }), null);
});

test("validates a long structured recipe with more than ten steps", () => {
  const recipe = parseGeneratedRecipe({
    title: "Tamil Nadu Style Ven Pongal",
    servings: 3,
    prepTime: "10 min",
    cookTime: "25 min",
    ingredients: Array.from({ length: 20 }, (_, index) => ({
      item: `Ingredient ${index + 1}`,
      quantity: "1 measure",
    })),
    steps: Array.from({ length: 12 }, (_, index) => ({
      step: index + 1,
      instruction: `Complete cooking action ${index + 1}.`,
    })),
    tips: ["Serve warm."],
  });
  assert.equal(recipe?.ingredients.length, 20);
  assert.equal(recipe?.steps.length, 12);
});

test("rejects malformed provider output", () => {
  assert.equal(parseGeneratedRecipe({ title: "Incomplete" }), null);
});
