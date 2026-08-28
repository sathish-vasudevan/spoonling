import assert from "node:assert/strict";
import test from "node:test";
import { diversifyMeals } from "./diversity.ts";
import { selectRecommendationBatch } from "./recommend-meals.ts";

type Candidate = { id:string; base_component:string; base_item_group:string; score:number };
const meal = (id:string,name:string,group:string,score:number):Candidate =>
  ({ id,base_component:name,base_item_group:group,score });

const varietyRanking = [
  meal("curd","Curd Rice","VARIETY_RICE",90),
  meal("tomato","Tomato Rice","VARIETY_RICE",88),
  meal("mint","Mint Rice","VARIETY_RICE",87),
  meal("dosa","Dosa","TIFFIN",84),
  meal("chapati","Chapati","FLATBREAD",80),
  meal("lemon","Lemon Rice","VARIETY_RICE",79),
  meal("pongal","Pongal","TIFFIN",78),
];

test("limits back-to-back variety rice while preserving survivor rank order",()=>{
  const result=diversifyMeals(varietyRanking,5);
  assert.deepEqual(result.meals.map(({id})=>id),["curd","tomato","dosa","chapati","pongal"]);
});

for(const actionType of ["REFRESHED","REJECTED"] as const){
  test(`${actionType} excludes the exact meal and makes another category immediate`,()=>{
    const result=selectRecommendationBatch(varietyRanking,4,{type:actionType,mealId:"curd"});
    assert.equal(result.meals[0]?.id,"dosa");
    assert.equal(result.meals.some(({id})=>id==="curd"),false);
    assert.equal(result.diagnostics.some((item)=>item.mealId==="tomato"&&item.reason==="suppressedBecauseRecentGroup"),true);
  });
}

test("relaxes temporary group suppression when no other category exists",()=>{
  const result=selectRecommendationBatch(varietyRanking.slice(0,3),2,{type:"REFRESHED",mealId:"curd"});
  assert.deepEqual(result.meals.map(({id})=>id),["tomato","mint"]);
  assert.equal(result.temporaryGroupSuppressionRelaxed,true);
});

test("temporary suppression ends with the next context",()=>{
  const suppressed=selectRecommendationBatch(varietyRanking,1,{type:"REFRESHED",mealId:"curd"});
  const normalNextCycle=selectRecommendationBatch(varietyRanking,1);
  assert.equal(suppressed.meals[0]?.id,"dosa");
  assert.equal(normalNextCycle.meals[0]?.id,"curd");
});

test("enforces two per group when sufficient alternatives exist",()=>{
  const candidates=[...varietyRanking.slice(0,3),meal("dosa","Dosa","TIFFIN",86),meal("chapati","Chapati","FLATBREAD",85),meal("soup","Soup","SOUP",84)];
  const result=diversifyMeals(candidates,5);
  assert.equal(result.meals.filter((item)=>item.base_item_group==="VARIETY_RICE").length,2);
  assert.equal(result.diversityLimitRelaxed,false);
});

test("continues exact duplicate ID and normalized-name prevention",()=>{
  const candidates=[meal("curd","Curd Rice","VARIETY_RICE",90),meal("curd","Curd Rice duplicate ID","VARIETY_RICE",89),meal("curd-2","  CURD RICE  ","VARIETY_RICE",88),meal("dosa","Dosa","TIFFIN",87)];
  const result=diversifyMeals(candidates,4);
  assert.deepEqual(result.meals.map(({id})=>id),["curd","dosa"]);
  assert.equal(result.diagnostics.filter((item)=>item.reason==="duplicateMeal").length,2);
});

test("expanded choice prefers three different base groups",()=>{
  const result=selectRecommendationBatch(varietyRanking,3,undefined,new Set(),"expanded");
  assert.deepEqual(result.meals.map(({id})=>id),["curd","dosa","chapati"]);
});

test("session exclusions prevent viewed meals from returning",()=>{
  const result=selectRecommendationBatch(varietyRanking,3,undefined,new Set(["curd","dosa"]),"expanded");
  assert.equal(result.meals.some(({id})=>id==="curd"||id==="dosa"),false);
});

test("single-card presentation can be backed by a navigable result queue",()=>{
  const result=selectRecommendationBatch(varietyRanking,10,undefined,new Set(),"single");
  assert.equal(result.meals.length,varietyRanking.length);
  assert.deepEqual(result.meals.slice(0,3).map(({id})=>id),["curd","tomato","dosa"]);
});
