import {reactionElements,reactionName} from './element-reactions.js';
import {effectText} from './effect-text.js';
export function reactionDescriptions(name,definitions=[]){
 const key=String(name).replace(/[\[\]]/g,'').trim().toLowerCase(),kind=Object.keys(reactionElements).find(id=>id===key||reactionElements[id].toLowerCase()===key);
 const result=[],seen=new Set();
 function walk(obj,source){
  if(!obj||typeof obj!=='object')return;
  for(const a of obj.abilities||[])if(a.elementReaction&&(reactionName(a.elementReaction).toLowerCase()===key||kind&&a.elementReaction.kind===kind&&!a.elementReaction.name)){const text=source+': '+(a.elementReaction.description?.trim()?a.elementReaction.description.trim()+'\n':'')+a.effects.map(effect=>effectText(effect,a.target)).join(' ');if(!seen.has(text)){seen.add(text);result.push(text);}}
  for(const a of obj.abilities||[])for(const e of a.effects||[])if(e.type==='summon-minions')walk(e,e.name||'Construct');
 }
 for(const d of definitions)if(d)walk(d,d.name||'This Card');return result;
}
