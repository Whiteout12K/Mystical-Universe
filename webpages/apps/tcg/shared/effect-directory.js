import {statusCodex,statusIdFromName} from './status-codex.js';
import {glossaryEntry,extraEffectNames} from './effect-glossary.js';
import {reactionName,reactionSource} from './element-reactions.js';
import {elementEffectTypes,elementModifier,elementModifierLabel} from './element-effects.js';
import {effectText} from './effect-text.js';
import {elements} from './elements.js';

const key=name=>String(name).replace(/[\[\]]/g,'').trim().toLowerCase();
// Index explicit mechanics and printed references together. Wording is never
// interpreted as behavior: unresolved brackets stay visibly marked as wording only.
export function effectDirectory(cards){
 const entries=new Map();
 function entry(name,kind='wording',description=''){
  const id=statusIdFromName(name),status=statusCodex[id],nameKey=key(status?.name||name);
  if(!entries.has(nameKey))entries.set(nameKey,{name:status?.name||name,id,kind:status?'status':kind,description:status?.description||description,uses:[],reactions:[]});
  const result=entries.get(nameKey);if(result.kind==='wording'&&kind!=='wording'){result.kind=kind;result.description=description;}return result;
 }
 for(const d of Object.values(statusCodex))entry(d.name);
 for(const name of extraEffectNames){const d=glossaryEntry(name);entry(name,'modifier',d?.description||'');}
 const addUse=(item,ref)=>{if(!item.uses.some(r=>r.cardId===ref.cardId&&r.abilityId===ref.abilityId))item.uses.push(ref);};
 for(const [cardId,c]of Object.entries(cards||{})){
  function walk(value,abilityId=null){
   if(!value||typeof value!=='object')return;
   if(Array.isArray(value)){for(const v of value)walk(v,abilityId);return;}
   if(value.trigger&&value.id)abilityId??=value.id;
   const ref={cardId,cardName:c.name,abilityId};
   for(const id of [value.status,...Array.isArray(value.statuses)?value.statuses:[]])if(statusCodex[id])addUse(entry(statusCodex[id].name),ref);
   if(value.elementReaction){const r=value.elementReaction,item=entry(reactionName(r),'reaction',r.description||'');item.reactions.push({...ref,description:r.description||'',ability:value});addUse(item,ref);}
   if(value.type==='status'&&statusCodex[value.id])addUse(entry(statusCodex[value.id].name),ref);
   if(value.label){const item=entry(value.label,'modifier',effectText(value));item.template??=value;addUse(item,ref);}
   if(elementEffectTypes.includes(value.type))for(const [,name]of elementModifierLabel(elementModifier(value)).matchAll(/\[([^\]]+)\]/g)){if(elements.includes(key(name)))continue;const item=entry(name,'modifier',glossaryEntry(name)?.description||effectText(value));item.template??=value;addUse(item,ref);}
   for(const v of Object.values(value))walk(v,abilityId);
  }
  walk(c.game);
  for(const link of c.game?.reactionLinks||[]){
   const source=reactionSource(cards,link);
   if(source)addUse(entry(reactionName(source.elementReaction),'reaction',source.elementReaction.description||''),{cardId,cardName:c.name,abilityId:link.id});
  }
  for(const p of c.additional||[])for(const [,name]of (p.text||'').matchAll(/\[([^\]]+)\]/g)){
   if(elements.includes(key(name)))continue;
   const ref={cardId,cardName:c.name,abilityId:[p.abilityId,...p.abilityIds||[]].find(id=>typeof id==='string'&&!id.startsWith('@'))||null};addUse(entry(name),ref);
  }
 }
 return [...entries.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
