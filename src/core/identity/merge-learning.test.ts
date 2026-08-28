import assert from "node:assert/strict";
import test from "node:test";
import { mergeBetaEvidence,mergePreferenceScore } from "./merge-learning.ts";

test("merges anonymous and canonical Beta learning without double-counting priors",()=>{
  const merged=mergeBetaEvidence(
    {alpha:5,beta:2,positiveCount:4,negativeCount:1,shownCount:5},
    {alpha:3,beta:4,positiveCount:2,negativeCount:3,shownCount:5},
  );
  assert.deepEqual(merged,{alpha:7,beta:5,positiveCount:6,negativeCount:4,shownCount:10});
});

test("moves one-sided evidence without changing its effective prior",()=>{
  assert.deepEqual(mergeBetaEvidence(
    {alpha:1,beta:1,positiveCount:0,negativeCount:0,shownCount:0},
    {alpha:2,beta:1,positiveCount:1,negativeCount:0,shownCount:1},
  ),{alpha:2,beta:1,positiveCount:1,negativeCount:0,shownCount:1});
});

test("weights cuisine preference by accumulated evidence",()=>{
  assert.equal(mergePreferenceScore(.8,8,.2,2),.68);
  assert.equal(mergePreferenceScore(.5,0,.5,0),.5);
});
