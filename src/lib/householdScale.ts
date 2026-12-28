// Household-size scale recommendation. Recommendation only — never auto-applied.
// Approved scale set (Brandon, 2026-12-28): ½, 1, 1½, 2, 3, 4 — no 2.5.
export const SCALE_SET=[0.5,1,1.5,2,3,4] as const;
export function householdScale(household:number,servings:number):number|null{
  if(!household||!servings||household===servings)return null;
  const raw=household/servings;
  let best:number=SCALE_SET[0];
  for(const s of SCALE_SET){if(Math.abs(s-raw)<=Math.abs(best-raw))best=s;}
  return best===1?null:best;
}
export function scaleLabel(scale:number):string{
  return scale===0.5?'½':scale===1.5?'1½':String(scale);
}
export function householdNote(household:number,servings:number):string|null{
  const s=householdScale(household,servings);
  if(!s)return null;
  return s<1
    ?`For ${household}, try ${scaleLabel(s)} recipe — leftovers for tomorrow`
    :`For ${household}, try ${scaleLabel(s)}×`;
}
