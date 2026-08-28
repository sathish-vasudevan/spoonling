export const SIDE_SCORING_VERSION = "mvp-side-v1";
export const SIDE_SCORING_WEIGHTS = { affinity:.35, roleDiversity:.20, tasteBalance:.15, textureContrast:.10, heatBalance:.10, profilePreference:.05, cuisineLocation:.05 } as const;
export type SideCandidate = { sideId:string; affinity:number; role:string; taste:string; texture:string; heat:number; richness:number; profilePreference:number; cuisineLocation:number };
export function rankAdditionalSides(candidates:SideCandidate[],selected:SideCandidate[],maximumSideCount:number) {
  if (selected.length>=maximumSideCount) return [];
  const ids=new Set(selected.map(x=>x.sideId)); const roles=new Set(selected.map(x=>x.role)); const tastes=new Set(selected.map(x=>x.taste)); const textures=new Set(selected.map(x=>x.texture));
  const avg=(key:"heat"|"richness")=>selected.length?selected.reduce((n,x)=>n+x[key],0)/selected.length:2.5;
  return candidates.filter(x=>!ids.has(x.sideId)).map(x=>{
    const role=roles.has(x.role)?20:100, taste=tastes.has(x.taste)?35:100, texture=textures.has(x.texture)?35:100;
    const heat=Math.max(0,100-Math.abs((avg("heat")+x.heat)/2-2.5)*30); const richness=Math.max(0,100-Math.abs((avg("richness")+x.richness)/2-2.5)*20);
    const score=x.affinity*.35+role*.20+taste*.15+texture*.10+((heat+richness)/2)*.10+x.profilePreference*.05+x.cuisineLocation*.05;
    return {...x,score};
  }).sort((a,b)=>b.score-a.score);
}
