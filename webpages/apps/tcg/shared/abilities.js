export {manaCostParts} from './ability-costs.js';
import {discardCostText,manaCostParts} from './ability-costs.js';
import {effectText,durationText,statusText} from './effect-text.js';
export {effectText,durationText,statusText} from './effect-text.js';
import {conditionText,valueText} from './rules.js';
// Shared card vocabulary and data-driven ability descriptions. No DOM or card IDs.
const labels={activated:'Activated Effect','on-summon':'On Summon','on-play':'On Play','on-equip':'On Equip',channel:'Activated Effect',guard:'Passive Effect',aura:'Passive Effect',territory:'Passive Effect','while-resting':'While Resting',equipped:'Equipped Effect','governing-effect':'Passive Effect','retained-source':'On Defeat','int-check':'Condition',armory:'Equip',victory:'Objective'};
export const triggerLabel=value=>{const key=String(value||'activated').trim().toLowerCase().replace(/[\s_]+/g,'-');return labels[key]||key.split('-').map(word=>word.charAt(0).toUpperCase()+word.slice(1)).join(' ');};
export function ruleHeading(tag,text=''){
 const label=triggerLabel(tag);
 if(label==='Activated Effect')return '';
 if(label==='On Attack')return /\battacks?\b|\bafter declaring an attack\b|\bafter dealing damage\b/i.test(text)?'':'On attack, ';
 if(label==='While Resting')return /^(?:while|when)\b.{0,30}\bresting\b/i.test(text)?'':'While resting, ';
 return '<b class="box box1">'+label+'</b> ';
}
export const cardAbilities=definition=>definition.abilities||[];
export const attachmentAbility=ability=>(ability.effects||[]).some(effect=>effect.type==='attach');

export function abilityText(ability){
 if(ability.text)return ability.text.replace(/\{\{([^}]+)\}\}/g,(_,path)=>{const value=path.split('.').reduce((obj,key)=>obj&&Object.hasOwn(obj,key)?obj[key]:undefined,ability);return value&&typeof value==='object'?valueText(value):String(value??'');});
 const lines=[];
 if(ability.condition)lines.push('Requires '+conditionText(ability.condition)+'.');
 if(manaCostParts(ability.cost).length)lines.push('Pay '+manaCostParts(ability.cost).join(' + ')+' mana.');
 if(ability.discardCost)lines.push(discardCostText(ability)+'.');
 if(ability.exhaust)lines.push('Rest self instead of attacking.');
 for(const effect of ability.effects||[])lines.push(effectText(effect,ability.target));
 if((ability.limit||'turn')==='turn'&&ability.trigger==='activated')lines.push('Once per turn.');
 return lines.join(' ');
}

export function attackText(attack){
 const lines=['Deal ATK '+((attack.bonus||0)<0?'− '+Math.abs(attack.bonus):'+ '+(attack.bonus||0))+(attack.maxTargets>1?' to up to '+attack.maxTargets+' distinct recipients':'')+'.'];
 if(attack.condition)lines.unshift('Requires '+conditionText(attack.condition)+'.');
 if(attack.rest)lines.push('Then rest self.');
 if(attack.pierceDefense)lines.push('Ignore '+attack.pierceDefense+' DEF.');
 for(const effect of attack.onHit||[])lines.push(effect.type==='status'?'After dealing damage'+(effect.requiresInt?' with at least '+effect.requiresInt+' INT':'')+', '+statusText(effect):effect.type==='leader-heal'?'After dealing damage, restore '+valueText(effect.amount)+' HP to your leader.':'');
 if(attack.attackMana)lines.push('On attack, create '+manaCostParts(attack.attackMana).join(' + ')+' mana.');
 return lines.filter(Boolean).join(' ');
}
