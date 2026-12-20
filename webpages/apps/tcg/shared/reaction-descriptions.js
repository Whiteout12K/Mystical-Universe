import {hasReactionOutcome,reactionElements,reactionName} from './element-reactions.js';
import {effectText} from './effect-text.js';
import {abilityText} from './abilities.js';
export function reactionDescription(ability){
 const description=ability.elementReaction.description?.trim();
 const mechanics=abilityText(ability).replace(/^\[[^\]]+\]\s*/,'');
 return !hasReactionOutcome(ability)&&description?description:[description,mechanics].filter(Boolean).join('\n\n');
}
export function reactionDescriptions(name,definitions=[],{full=false}={}){
 const key=String(name).replace(/[\[\]]/g,'').trim().toLowerCase(),kind=Object.keys(reactionElements).find(id=>id===key||reactionElements[id].toLowerCase()===key);
 const result=[],seen=new Set();
 function walk(obj){
  if(!obj||typeof obj!=='object')return;
  for(const a of obj.abilities||[])if(a.elementReaction&&(reactionName(a.elementReaction).toLowerCase()===key||kind&&a.elementReaction.kind===kind&&!a.elementReaction.name)){const text=full?reactionDescription(a):a.elementReaction.description?.trim()||a.effects.map(effect=>effectText(effect,a.target)).join(' ');if(!seen.has(text)){seen.add(text);result.push(text);}}
  for(const a of obj.abilities||[])for(const e of a.effects||[])if(e.type==='summon-minions')walk(e);
 }
 for(const d of definitions)walk(d);return result;
}
