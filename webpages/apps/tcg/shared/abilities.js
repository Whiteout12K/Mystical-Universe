import {reactionTriggerText} from './element-reactions.js';
import {cardCondition} from './condition-display.js';
import {additionalCostText} from './additional-costs.js';
import {advancedAttackText,subElements} from './advanced-elements.js';
import {nameCase} from './name-case.js';
export {manaCostParts} from './ability-costs.js';
import {discardCostText,manaCostParts} from './ability-costs.js';
import {effectText,durationText,statusText} from './effect-text.js';
import {removalText} from './status-removal.js';
import {triggerFilterText} from './trigger-filters.js';
export {effectText,durationText,statusText} from './effect-text.js';
import {conditionText,valueText} from './rules.js';
// Shared card vocabulary and data-driven ability descriptions. No DOM or card IDs.
const labels={'while-active':'While Active','on-element-hit':'Reaction','on-element-reaction':'Element Reaction',activated:'Activated Effect','on-summon':'On Summon','on-play':'On Play','on-equip':'On Equip',channel:'Activated Effect',guard:'Passive Effect',aura:'Passive Effect',territory:'Passive Effect','while-resting':'While Resting',equipped:'Equipped Effect','governing-effect':'Passive Effect','retained-source':'On Defeat','int-check':'Condition',armory:'Equip',victory:'Objective'};
export const triggerLabel=value=>{const key=String(value||'activated').trim().toLowerCase().replace(/[\s_]+/g,'-');return labels[key]||key.split('-').map(word=>word.charAt(0).toUpperCase()+word.slice(1)).join(' ');};
export function ruleHeading(tag,text=''){
 if(['onelementhit','subelementreaction'].includes(String(tag).replace(/[\s-]/g,'').toLowerCase()))return '';
 const label=triggerLabel(tag);
 if(label==='Activated Effect')return '';
 if(label==='On Attack')return /\battacks?\b|\bafter declaring an attack\b|\bafter dealing damage\b/i.test(text)?'':'On attack, ';
 if(label==='While Resting')return /^(?:while|when)\b.{0,30}\bresting\b/i.test(text)?'':'While resting, ';
 return '<b class="box box1">'+label+'</b> ';
}
// Compact paragraphs keep the same trigger wording without a badge for every sentence.
export function inlineRuleHeading(tag,text=''){
 const label=triggerLabel(tag);
 if(['Attach','Passive Effect','Equipped Effect','Activated Effect','Objective'].includes(label))return '';
 const heading=ruleHeading(tag,text);
 if(!heading.startsWith('<b'))return heading;
 const lower=label.toLowerCase();
 if(text.toLowerCase().startsWith(lower)||/^when\b/i.test(text))return '';
 return (label==='Turn Start'?'At turn start':label==='Turn End'?'At turn end':label)+': ';
}
export const cardAbilities=definition=>definition.abilities||[];
export const attachmentAbility=ability=>(ability.effects||[]).some(effect=>effect.type==='attach');

export function abilityText(ability,{compactStatuses=false}={}){
 if(ability.text&&!ability.elementReaction){const authored=ability.text.replace(/\{\{([^}]+)\}\}/g,(_,path)=>{const value=path.split('.').reduce((obj,key)=>obj&&Object.hasOwn(obj,key)?obj[key]:undefined,ability);return value&&typeof value==='object'?valueText(value):String(value??'');});const cost=additionalCostText(ability);return cost&&!authored.includes(cost)?cost+'. '+authored:authored;}
 const lines=[];if(ability.elementReaction)lines.push(reactionTriggerText(ability.elementReaction,ability.triggerScope));const filter=triggerFilterText(ability);if(filter)lines.push(filter);
 // "When one of your cards is defeated": an On Defeat ability that listens to allies, not just itself.
 if(ability.trigger==='on-defeat'&&ability.triggerScope==='ally')lines.push('When one of your cards is defeated:');
 const requirement=cardCondition(ability);if(requirement)lines.push('Requires '+conditionText(requirement)+'.');
 if(ability.resting==='only')lines.push('Only while resting.');else if(ability.resting==='never')lines.push('Not while resting.');
 if(manaCostParts(ability.cost).length)lines.push('Pay '+manaCostParts(ability.cost).join(' + ')+'.');
 if(ability.additionalCosts?.length)lines.push(additionalCostText(ability)+'.');
 if(ability.discardCost)lines.push(discardCostText(ability)+'.');
 if(ability.exhaust)lines.push('Rest self.');
 const plural=['all-allies','all-enemies','all-locations','all-enemy-locations','all-field','self-and-ally'].includes(ability.target);
 for(const [index,effect]of (ability.effects||[]).entries()){
  const target=effect.target||ability.target||'self';
  const recipient=ability.elementReaction?{enemy:'the damaged opponent','self-or-ally':'the ally that hit','all-enemies':'every enemy character'}[target]||'':index>0&&!effect.target&&!ability.effects[index-1]?.target&&target!=='self'?(plural?'them':'it'):'';
  lines.push(effectText(effect,ability.target,recipient,{compactStatuses}));
 }
 if((ability.limit||'turn')==='turn'&&ability.trigger==='activated')lines.push('Once per turn.');
 if(ability.elementReaction&&(ability.limit||'turn')==='turn')lines.push('Once per turn.');
 if(ability.elementReaction&&ability.limit==='summon')lines.push('Once per summon.');
 const text=lines.join(' ');return ability.elementReaction?text.replace(/, (Apply|Give|Pay|Rest|Restore|Deal|Draw|Create|Remove|Ready)\b/g,(_,word)=>', '+word.toLowerCase()):text;
}

// The element an attack deals: its sub-element, its own element, else the card's (fallback).
export function attackElementTag(attack,fallbackAffinity=''){const sub=attack?.subElement&&subElements[attack.subElement],affinity=attack?.affinity||fallbackAffinity;return sub?'['+sub.name+'] ':affinity?'['+nameCase(affinity)+'] ':'';}
export function attackText(attack,fallbackAffinity='',{printsRest=false,compactStatuses=false}={}){
 const element=attackElementTag(attack,fallbackAffinity);
 const base=attack.damageFormula?element+valueText(attack.damageFormula):attack.scaling?element+'escalating damage, starting at '+attack.scaling.start+' and gaining '+attack.scaling.step+' per use (max '+attack.scaling.max+')':element+'ATK';
 const chosenByDefender=!attack.pattern||['single','cleave'].includes(attack.pattern);
 const reach=attack.targeted?' to an enemy you choose':chosenByDefender&&attack.maxTargets>1?' to up to '+attack.maxTargets+' cards':'';
 const lines=[attack.fixedDamage?'Deal '+Math.max(0,attack.bonus||0)+' '+element+'damage'+reach+'.':'Deal '+base+' '+((attack.bonus||0)<0?'− '+Math.abs(attack.bonus):'+ '+(attack.bonus||0))+reach+'.'];
 if(attack.damageFormula||attack.scaling)lines[0]=lines[0].replace(/ \+ 0(?=\.| to)/,'');
 lines[0]=lines[0].replace(/^Deal (\[[^\]]+\] )?ATK \+ 0(?=\.| to)/,'Deal $1ATK');
 if(manaCostParts(attack.attackCost).length)lines.unshift('Pay '+manaCostParts(attack.attackCost).join(' + ')+':');
 if(attack.pattern&&attack.pattern!=='single')lines.push(({'enemy-characters':'Hit all enemy characters.','enemy-board':'Hit the entire enemy field.','entire-board':'Hit both fields.','random-enemies':'Randomly hit up to '+(attack.maxTargets||2)+' enemy characters.'})[attack.pattern]||'');
 if(attack.crit)lines.push('[Crit].');
 if(attack.ignoreDefense)lines.push('Ignore DEF.');
 if(attack.condition)lines.unshift('Requires '+conditionText(attack.condition)+'.');
 if(attack.rest&&printsRest)lines.push('Then rest this location.');
 if(attack.pierceDefense)lines.push('Ignore '+attack.pierceDefense+' DEF.');
 for(const effect of attack.onHit||[])lines.push(effect.type==='status'?'On hit'+(effect.requiresInt?' with '+effect.requiresInt+'+ INT':'')+', '+statusText(effect,'',{compact:compactStatuses}).replace(/^A/,'a'):effect.type==='leader-heal'?'On hit, restore '+valueText(effect.amount)+' HP to your leader.':effect.type==='remove-status'?'On hit, '+removalText(effect,'the target').replace(/^R/,'r'):'');
 if(attack.attackMana)lines.push('On attack, create '+manaCostParts(attack.attackMana).join(' + ')+' mana.');
 lines.push(advancedAttackText(attack,{compact:compactStatuses}));return lines.filter(Boolean).join(' ').replace(/^(Pay [^:]+:) Deal/,'$1 deal');
}

// Keep one activation sequence together while leaving decimals intact.
export function abilitySequenceText(ability,options){return abilityText(ability,options).trim().replace(/\.(?=\s+[A-Z]|$)/g,';').replace(/;\s*$/,'').replace(/;\s+/g,'; ')+'.';}
