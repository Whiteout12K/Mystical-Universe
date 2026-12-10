// Optional filters on combat triggers: which element the damage or attack is,
// where damage came from (an attack or an effect) and a minimum amount.
import {nameCase} from './name-case.js';
import {statusCodex,statusIds} from './status-codex.js';
import {elementsColorlessLast} from './elements.js';
const effectName=id=>'['+nameCase(statusCodex[id]?.name||id)+']';
export const filterElements=elementsColorlessLast;
export const elementTriggers=['on-damage','on-attack','after-attack','on-incoming-attack'];
export const damageSources=[['','Any damage'],['attack','From attacks'],['effect','From effects (Burn, abilities…)']];
const el=a=>'['+nameCase(a)+']';
export function triggerFilterError(ability){
 if(ability.triggerElement!==undefined&&(!elementTriggers.includes(ability.trigger)||!filterElements.includes(ability.triggerElement)))return 'Choose an element for the trigger, or Any.';
 if(ability.damageSource!==undefined&&(ability.trigger!=='on-damage'||!['attack','effect'].includes(ability.damageSource)))return 'Choose where the damage comes from.';
 if(ability.triggerStatus!==undefined&&(ability.trigger!=='on-damage'||!statusIds.includes(ability.triggerStatus)))return 'Choose the effect the damaged card must have.';
 if(ability.minDamage!==undefined&&(ability.trigger!=='on-damage'||!Number.isInteger(ability.minDamage)||ability.minDamage<1||ability.minDamage>99))return 'Minimum damage must be 1–99.';
 return '';
}
// Does this event pass the ability's filters?
export function triggerFilterPasses(ability,trigger,event={}){
 if(ability.triggerElement&&elementTriggers.includes(trigger)&&(event.affinity||'colorless')!==ability.triggerElement)return false;
 if(trigger==='on-damage'){
  if(ability.damageSource==='attack'&&!event.attack)return false;
  if(ability.damageSource==='effect'&&event.attack)return false;
  if(ability.minDamage&&(event.amount||0)<ability.minDamage)return false;
  // Effects the card had when it was hit, so a hit that removes the effect still counts.
  if(ability.triggerStatus&&!(event.statuses||(event.card?.statuses||[]).map(s=>s.id)).includes(ability.triggerStatus))return false;
 }
 return true;
}
// Words for the editor sentence: “takes 3+ [Fire] damage from an attack”.
export function damagePhrase(ability){return 'takes '+(ability.minDamage?ability.minDamage+'+ ':'')+(ability.triggerElement?el(ability.triggerElement)+' ':'')+'damage'+(ability.damageSource==='attack'?' from an attack':ability.damageSource==='effect'?' from an effect':'')+(ability.triggerStatus?' while it has '+effectName(ability.triggerStatus):'');}
export const attackPhrase=ability=>ability.triggerElement?'a '+el(ability.triggerElement)+' attack':'an attack';
// Short prefix for printed card text, only when a filter is set.
export function triggerFilterText(ability){
 if(ability.trigger==='on-damage'&&(ability.triggerElement||ability.damageSource||ability.minDamage||ability.triggerStatus))return 'From '+(ability.minDamage?ability.minDamage+'+ ':'')+(ability.triggerElement?el(ability.triggerElement)+' ':'')+(ability.damageSource?ability.damageSource+' ':'')+'damage'+(ability.triggerStatus?' while it has '+effectName(ability.triggerStatus):'')+':';
 if(['on-attack','after-attack','on-incoming-attack'].includes(ability.trigger)&&ability.triggerElement)return 'With '+attackPhrase(ability)+':';
 return '';
}
