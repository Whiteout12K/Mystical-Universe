// Positive authored amounts; the type defines whether the modifier helps or harms.
export const elementEffectTypes=['element-buff','element-weaken','element-resist','element-vulnerable'];
export const elementModifier=(effect)=>({
 kind:['element-resist','element-vulnerable'].includes(effect.type)?'element-defense':'element',
 affinity:effect.affinity,
 amount:effect.amount*(['element-weaken','element-vulnerable'].includes(effect.type)?-1:1),
});
export const elementTakenBonus=(card,affinity)=>(card.modifiers||[])
 .filter(m=>m.kind==='element-defense'&&m.affinity===affinity)
 .reduce((sum,m)=>sum-m.amount,0);
export const harmfulModifier=m=>!m.paidCost&&(m.kind==='stats'?Object.values(m.stats||{}).some(v=>v<0):
 ['element','element-defense'].includes(m.kind)&&m.amount<0);
export function elementModifierLabel(m){
 const name=m.kind==='element-defense'?(m.amount<0?'Vulnerable':'Resistance'):(m.amount<0?'Weakened':'Boost');
 return '['+m.affinity+' '+name+'] '+(m.amount<0&&m.kind==='element'||m.amount>0&&m.kind==='element-defense'?'−':'+')+Math.abs(m.amount);
}

export const modifierConditionNames=['element-boost','weakened','resistance','vulnerable','enlightened','grounded','regrowth','bastion'];
const effectKey=name=>String(name||'').trim().toLowerCase().replace(/[^a-z0-9]+/g,'-');
export function hasCardEffect(card,name){
 const key=effectKey(name);
 if((card?.statuses||[]).some(s=>effectKey(s.id)===key))return true;
 return (card?.modifiers||[]).some(m=>{
  if(m.label&&effectKey(m.label)===key)return true;
  if(m.kind==='element')return key===(m.amount<0?'weakened':'element-boost');
  if(m.kind==='element-defense')return key===(m.amount<0?'vulnerable':'resistance');
  return false;
 });
}
