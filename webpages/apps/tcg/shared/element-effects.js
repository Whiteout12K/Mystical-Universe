import {elements} from './elements.js';
import {nameCase} from './name-case.js';
// Positive authored amounts; the type defines whether the modifier helps or harms.
export const elementEffectTypes=['element-buff','element-weaken','element-vulnerable','element-resistance'];
export const elementModifier=(effect)=>({
 kind:effect.type==='element-resistance'?'element-resistance':effect.type==='element-vulnerable'?'element-defense':'element',
 affinity:effect.affinity,
 amount:effect.amount*(['element-weaken','element-vulnerable'].includes(effect.type)?-1:1),
});
export const elementTakenBonus=(card,affinity)=>(card.modifiers||[])
 .filter(m=>m.kind==='element-defense'&&m.affinity===affinity&&m.amount<0)
 .reduce((sum,m)=>sum-m.amount,0);
export const elementResistance=(card,affinity)=>(card.modifiers||[]).filter(m=>m.kind==='element-resistance'&&m.affinity===affinity).reduce((sum,m)=>sum+Math.max(0,m.amount),0);
export const harmfulModifier=m=>!m.paidCost&&(m.kind==='stats'?Object.values(m.stats||{}).some(v=>v<0):
 ['element','element-defense'].includes(m.kind)&&m.amount<0);
export function elementModifierLabel(m){
 if(m.kind==='element-resistance')return '[Element Resistance] ['+nameCase(m.affinity)+'] −'+m.amount;
 const name=m.kind==='element-defense'?'Vulnerable':(m.amount<0?'Weakened':'Boost');
 return '['+nameCase(m.affinity)+' '+name+'] '+(m.amount<0&&m.kind==='element'||m.amount>0&&m.kind==='element-defense'?'−':'+')+Math.abs(m.amount);
}

export const modifierConditionNames=['element-resistance','element-boost','weakened','vulnerable','enlightened','grounded','regrowth','bastion'];
const effectKey=name=>String(name||'').trim().toLowerCase().replace(/[^a-z0-9]+/g,'-');
export function hasCardEffect(card,name){
 const key=effectKey(name);
 if((card?.statuses||[]).some(s=>effectKey(s.id)===key))return true;
 return (card?.modifiers||[]).some(m=>{
  if(m.kind==='element-resistance')return key==='element-resistance';
  if(m.label&&effectKey(m.label)===key)return true;
  if(m.kind==='element')return key===(m.amount<0?'weakened':'element-boost');
  if(m.kind==='element-defense')return m.amount<0&&key==='vulnerable';
  return false;
 });
}

// Generated field labels use the same explanations as their underlying actions.
export function elementEffectInfo(name){
 const match=String(name).trim().match(/^(\w+) (Boost|Weakened|Vulnerable)$/i);
 if(!match||!elements.includes(match[1].toLowerCase()))return null;
 const affinity=match[1].toLowerCase(),kind=match[2].toLowerCase(),type={boost:'element-buff',weakened:'element-weaken',vulnerable:'element-vulnerable'}[kind];
 return {name:nameCase(affinity)+' '+nameCase(kind),description:kind==='boost'?'Deal X more ['+nameCase(affinity)+'] attack damage.':kind==='weakened'?'Deal X less ['+nameCase(affinity)+'] attack damage.':'Take X more damage from ['+nameCase(affinity)+'] attacks.',type,affinity};
}
