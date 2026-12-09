import {automaticTriggers,targetOptions} from './rules.js';
import {effectDefinitions} from './effects.js';
// Only declarative data is accepted; custom wording never executes as code.
// Additional effects on a named effect are free automatic abilities of the affected card.
export function statusAbilityError(list){
 if(!Array.isArray(list)||list.length>6)throw Error('Use at most six additional effects per named effect.');
 const ids=new Set();
 for(const a of list){
  if(!a||typeof a!=='object'||typeof a.id!=='string'||!/^[a-z0-9-]{1,64}$/.test(a.id)||ids.has(a.id))throw Error('Each additional effect needs a unique simple ID.');ids.add(a.id);
  if(!automaticTriggers.includes(a.trigger)||a.trigger==='on-element-hit')throw Error('Additional effects need an automatic trigger, such as turn start or when attacked.');
  if(a.triggerScope!==undefined&&!['self','ally','opponent','any'].includes(a.triggerScope))throw Error('Choose who can set the additional effect off.');
  if(a.target!==undefined&&!targetOptions.includes(a.target))throw Error('Choose a supported target for the additional effect.');
  if(a.limit!==undefined&&!['turn','none'].includes(a.limit))throw Error('Additional effects run every time or once per turn.');
  if(a.cost||a.discardCost||a.additionalCosts||a.exhaust)throw Error('Additional effects of a named effect cannot have costs.');
  if(!Array.isArray(a.effects)||!a.effects.length||a.effects.some(e=>!e||!Object.hasOwn(effectDefinitions,e.type)))throw Error('Each additional effect needs at least one supported action.');
 }
}
export function validateEffectCustomization(db,builtins={}){
 const names=new Map(Object.entries(builtins).map(([id,d])=>[d.name.toLowerCase(),id]));
 for(const [id,d]of Object.entries(db.statusDefinitions||{})){
  if(['constructor','prototype','__proto__'].includes(id)||!/^[a-z][a-z0-9-]{0,63}$/.test(id)||!d||typeof d!=='object')throw Error('Use a simple, unique effect ID.');
  if(typeof d.name!=='string'||!d.name.trim()||d.name.length>64||/[<>\[\]]/.test(d.name))throw Error('Effect names need 1–64 plain characters without brackets.');
  const name=d.name.trim().toLowerCase();if(names.has(name)&&names.get(name)!==id)throw Error('That effect name is already used.');names.set(name,id);
  if(typeof d.description!=='string'||!d.description.trim()||d.description.length>2000)throw Error('Add an effect description (up to 2000 characters).');
  if(!['buff','debuff'].includes(d.kind))throw Error('Choose Buff or Debuff.');
  if(d.stats&&Object.entries(d.stats).some(([stat,n])=>!['atk','def','int','hp'].includes(stat)||!Number.isInteger(n)||Math.abs(n)>99||stat==='hp'&&n<0))throw Error('Use whole stat changes from −99 to 99; maximum HP cannot be negative.');
  if(d.abilities!==undefined)statusAbilityError(d.abilities);
  if(!Object.hasOwn(builtins,id)&&!Object.values(d.stats||{}).some(n=>n)&&!d.abilities?.length)throw Error('A new named effect needs a stat change or an additional effect.');
 }
 for(const [name,text]of Object.entries(db.effectDescriptions||{}))if(!name.trim()||typeof text!=='string'||!text.trim()||text.length>2000)throw Error('Effect explanations need 1–2000 characters.');
}
