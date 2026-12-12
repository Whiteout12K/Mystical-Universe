import {automaticTriggers,targetOptions} from './rules.js';
import {effectDefinitions,passiveEffectTypes,whileActiveEffectTypes} from './effects.js';
import {migrateStatusDefinition} from './status-codex.js';
import {triggerFilterError} from './trigger-filters.js';
// Only declarative data is accepted; custom wording never executes as code.
// Additional effects on a named effect are free automatic abilities of the affected card.
import {elements} from './elements.js';
const whole=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
// Settings of the always-on actions; ids must name existing effects.
function passiveError(e,known){
 const ok=id=>!known||known.includes(id);
 if(e.type==='prevent-actions'&&(!Array.isArray(e.actions)||!e.actions.length||e.actions.some(x=>!['attack','block','abilities','triggers','rest'].includes(x))))return 'Choose what the effect prevents: attacking, blocking or abilities.';
 if(e.type==='attack-damage-taken'&&(!whole(e.amount,-99,99)||e.affinity&&!elements.includes(e.affinity)||e.minStacks!==undefined&&!whole(e.minStacks,0,99)))return 'Attack damage changes need a whole amount, an element (or any) and a stack requirement.';
 if(['attack-applies','transform'].includes(e.type)&&(!ok(e.id)||e.affinity&&!elements.includes(e.affinity)||!whole(e.turns??1,1,20)))return 'Choose an existing effect, an element and 1–20 turns.';
 if(e.type==='grow'&&(!whole(e.amount,1,99)||!whole(e.max,1,99)))return 'Growth needs a whole amount and maximum.';
 if(e.type==='keep-effects'&&(!Array.isArray(e.ids)||e.ids.some(id=>!ok(id))))return 'Choose existing effects to keep active.';
 if(e.type==='element-buff'&&(!elements.includes(e.affinity)||!whole(e.amount,0,99)))return 'An element bonus needs an element and a whole amount.';
 return '';
}
// Only declarative data is accepted; custom wording never executes as code.
// A named effect's abilities are free abilities of the affected card; 'while-active'
// ones hold always-on actions.
export function statusAbilityError(list,known=null){
 if(!Array.isArray(list)||list.length>12)throw Error('Use at most twelve abilities per named effect.');
 const ids=new Set();
 for(const a of list){
  if(!a||typeof a!=='object'||typeof a.id!=='string'||!/^[a-z0-9-]{1,64}$/.test(a.id)||ids.has(a.id))throw Error('Each additional effect needs a unique simple ID.');ids.add(a.id);
  const passive=a.trigger==='while-active';
  if(!passive&&(!automaticTriggers.includes(a.trigger)||a.trigger==='on-element-hit'))throw Error('Additional effects need an automatic trigger, such as turn start or when attacked.');
  if(a.triggerScope!==undefined&&!['self','ally','opponent','any'].includes(a.triggerScope))throw Error('Choose who can set the additional effect off.');
  if(a.target!==undefined&&!targetOptions.includes(a.target))throw Error('Choose a supported target for the additional effect.');
  if(a.onApply!==undefined&&(typeof a.onApply!=='boolean'||passive))throw Error('Only automatic effect abilities can also run when applied.');
  if(a.resting!==undefined&&!['only','never'].includes(a.resting))throw Error('Choose whether the affected card must be resting.');
  if(a.limit!==undefined&&!['turn','none'].includes(a.limit))throw Error('Additional effects run every time or once per turn.');
  if(a.cost||a.discardCost||a.additionalCosts||a.exhaust)throw Error('Additional effects of a named effect cannot have costs.');
  const filterError=triggerFilterError(a);if(filterError)throw Error(filterError);
  if(!Array.isArray(a.effects)||!a.effects.length||a.effects.some(e=>!e||!Object.hasOwn(effectDefinitions,e.type)))throw Error('Each additional effect needs at least one supported action.');
  for(const e of a.effects){
   if(passive&&!whileActiveEffectTypes.includes(e.type))throw Error('“While this effect is active” can only use always-on actions (prevent actions, attack damage, element bonus…).');
   if(!passive&&passiveEffectTypes.includes(e.type))throw Error('['+effectDefinitions[e.type].label+'] only works “While this effect is active”.');
   const error=passiveError(e,known);if(error)throw Error(error);
  }
 }
}
// Basic settings: strength and duration.
export function statusRulesError(rules){
 if(!rules||typeof rules!=='object'||Array.isArray(rules))throw Error('Effect settings must be a list of settings.');
 for(const key of Object.keys(rules))if(!['duration','expires','noStacks','defaultAmount','maxStacks'].includes(key))throw Error('Unknown effect setting: '+key+'.');
 for(const key of ['maxStacks','defaultAmount'])if(rules[key]!==undefined&&!whole(rules[key],0,99))throw Error('Use whole numbers from 0 to 99 for effect amounts.');
 if(rules.noStacks!==undefined&&typeof rules.noStacks!=='boolean')throw Error('Choose whether the effect has a strength.');
 if(rules.expires!==undefined&&!['end','start'].includes(rules.expires))throw Error('Choose when the effect counts down.');
 if(rules.duration!==undefined&&rules.duration!=='permanent'&&!whole(rules.duration,1,20))throw Error('Duration must be 1–20 turns or permanent.');
}
export function validateEffectCustomization(db,builtins={}){
 const names=new Map(Object.entries(builtins).filter(([id])=>!db.statusDefinitions?.[id]?.removed).map(([id,d])=>[d.name.toLowerCase(),id]));
 const known=[...new Set([...Object.keys(builtins),...Object.keys(db.statusDefinitions||{})])].filter(id=>!db.statusDefinitions?.[id]?.removed);
 for(const [id,raw]of Object.entries(db.statusDefinitions||{})){
  if(['constructor','prototype','__proto__'].includes(id)||!/^[a-z][a-z0-9-]{0,63}$/.test(id)||!raw||typeof raw!=='object')throw Error('Use a simple, unique effect ID.');
  if(raw.removed!==undefined){if(raw.removed!==true||!Object.hasOwn(builtins,id)||Object.keys(raw).length>1)throw Error('Only built-in effects can be marked as removed.');continue;}
  const d={...(builtins[id]||{}),...migrateStatusDefinition(raw)};
  if(typeof d.name!=='string'||!d.name.trim()||d.name.length>64||/[<>\[\]]/.test(d.name))throw Error('Effect names need 1–64 plain characters without brackets.');
  const name=d.name.trim().toLowerCase();if(names.has(name)&&names.get(name)!==id)throw Error('That effect name is already used.');names.set(name,id);
  if(typeof d.description!=='string'||!d.description.trim()||d.description.length>2000)throw Error('Add an effect description (up to 2000 characters).');
  if(!['buff','debuff','neutral'].includes(d.kind))throw Error('Choose Buff, Debuff or Marker.');
  if(d.color!==undefined&&!/^#[0-9a-f]{6}$/i.test(d.color))throw Error('Choose a colour like #ff8800.');
  if(d.stats&&Object.entries(d.stats).some(([stat,n])=>!['atk','def','int','hp'].includes(stat)||!Number.isInteger(n)||Math.abs(n)>99||stat==='hp'&&n<0))throw Error('Use whole stat changes from −99 to 99; maximum HP cannot be negative.');
  if(d.rules!==undefined)statusRulesError(d.rules);
  if(d.abilities!==undefined)statusAbilityError(d.abilities,known);
 }
 for(const [name,text]of Object.entries(db.effectDescriptions||{}))if(!name.trim()||typeof text!=='string'||!text.trim()||text.length>2000)throw Error('Effect explanations need 1–2000 characters.');
}
