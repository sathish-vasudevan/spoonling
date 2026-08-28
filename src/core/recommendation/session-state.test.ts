import assert from "node:assert/strict";
import test from "node:test";
import { rejectCurrentMeal, restorePreviousMeal } from "./session-state.ts";

const a = { id: "a", name: "A" };
const b = { id: "b", name: "B" };
const c = { id: "c", name: "C" };

test("reject then back restores the previous choice without duplicating it", () => {
  const rejected = rejectCurrentMeal({ meals: [a, b, c], history: [] });
  assert.equal(rejected.rejected, a);
  assert.deepEqual(rejected.meals, [b, c]);
  const restored = restorePreviousMeal(rejected);
  assert.deepEqual(restored, { meals: [a, b, c], history: [] });
});

test("multiple rejects restore in last-in-first-out order", () => {
  const first = rejectCurrentMeal({ meals: [a, b, c], history: [] });
  const second = rejectCurrentMeal(first);
  assert.deepEqual(restorePreviousMeal(second).meals, [b, c]);
});
