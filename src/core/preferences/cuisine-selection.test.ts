import assert from "node:assert/strict";
import test from "node:test";
import { availableSavedCuisineIds } from "./cuisine-selection.ts";

test("restores profile cuisines that remain available for current filters", () => {
  assert.deepEqual(availableSavedCuisineIds(["tamil", "kerala"], ["kerala", "tamil", "north"]), ["tamil", "kerala"]);
});

test("does not restore cuisines unavailable for the current location and diet", () => {
  assert.deepEqual(availableSavedCuisineIds(["tamil", "kerala"], ["tamil"]), ["tamil"]);
});
