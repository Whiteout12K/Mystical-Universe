// Shared card vocabulary and data-driven ability descriptions. No DOM or card IDs.
const labels={activated:'Activated Effect','on-summon':'On Summon','on-play':'On Play','on-equip':'On Equip',channel:'Activated Effect',guard:'Passive Effect',aura:'Passive Effect',territory:'Passive Effect','while-resting':'While Resting',equipped:'Equipped Effect','governing-effect':'Passive Effect','retained-source':'On Defeat','int-check':'Condition',armory:'Equip',victory:'Objective'};
export const triggerLabel=value=>{const key=String(value||'activated').trim().toLowerCase().replace(/[\s_]+/g,'-');return labels[key]||key.split('-').map(word=>word.charAt(0).toUpperCase()+word.slice(1)).join(' ');};
export const cardAbilities=definition=>definition.abilities||[];
export const attachmentAbility=ability=>(ability.effects||[]).some(effect=>effect.type==='attach');
export const manaCostParts=cost=>Object.entries(cost||{}).filter(([,amount])=>amount>0).map(([color,amount])=>amount+' ['+color.charAt(0).toUpperCase()+color.slice(1)+']');
const targetNames={self:'self',ally:'the chosen ally','self-and-ally':'self and one chosen ally','all-allies':'all allied characters',leader:'your leader'};
export function abilityText(ability){
 if(ability.text)return ability.text;
 const target=targetNames[ability.target||'self']||'the chosen character',lines=[];
 if(ability.exhaust)lines.push('Rest self instead of attacking.');
 for(const effect of ability.effects||[]){
  if(effect.type==='mana')lines.push('Create '+Object.entries(effect.amounts||{}).map(([color,value])=>value+' ['+color.charAt(0).toUpperCase()+color.slice(1)+']').join(' + ')+' mana.');
  if(effect.type==='buff')lines.push('Give '+target+' '+Object.entries(effect.stats||{}).map(([stat,value])=>'+'+value+' '+stat.toUpperCase()).join(' and ')+' until the end of the turn.');
  if(effect.type==='heal')lines.push('Restore '+effect.amount+' HP to '+target+'.');
  if(effect.type==='draw')lines.push('Draw '+effect.amount+' card'+(effect.amount===1?'':'s')+'.');
  if(effect.type==='attach')lines.push('Attach one '+(effect.cardTypes||[]).map(type=>type.charAt(0).toUpperCase()+type.slice(1)).join(' or ')+' from hand to self for free.');
 }
 return lines.join(' ');
}
