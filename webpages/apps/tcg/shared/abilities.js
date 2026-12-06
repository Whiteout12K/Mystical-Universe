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
export const manaCostParts=cost=>Object.entries(cost||{}).filter(([,amount])=>amount>0).map(([color,amount])=>amount+' ['+color.charAt(0).toUpperCase()+color.slice(1)+']');
export const durationText=value=>value==='permanent'?'permanently':typeof value==='object'?'for '+value.turns+' of your turns':value==='next-turn'?'until the start of your next turn':'until the end of the turn';
const targetNames={self:'self',ally:'the chosen ally','self-and-ally':'self and one chosen ally','all-allies':'all allied characters',leader:'your leader',district:'your district','self-or-ally':'the chosen allied character','enemy-character':'the chosen opposing character',enemy:'the chosen opposing card','all-enemies':'all opposing characters','all-locations':'all your locations','all-enemy-locations':'all opposing locations','all-field':'every card in play','event-target':'the triggering card or attack recipient'};
export function abilityText(ability){
 if(ability.text)return ability.text.replace(/\{\{([^}]+)\}\}/g,(_,path)=>{const value=path.split('.').reduce((obj,key)=>obj&&Object.hasOwn(obj,key)?obj[key]:undefined,ability);return value&&typeof value==='object'?valueText(value):String(value??'');});
 const lines=[];
 if(ability.condition)lines.push('Requires '+conditionText(ability.condition)+'.');
 if(manaCostParts(ability.cost).length)lines.push('Pay '+manaCostParts(ability.cost).join(' + ')+' mana.');
 if(ability.exhaust)lines.push('Rest self instead of attacking.');
 for(const effect of ability.effects||[]){
  const target=targetNames[effect.target||ability.target||'self']||'the chosen character';
  if(effect.type==='mana')lines.push('Create '+Object.entries(effect.amounts||{}).map(([color,value])=>valueText(value)+' ['+color.charAt(0).toUpperCase()+color.slice(1)+']').join(' + ')+' mana.');
  if(effect.type==='buff')lines.push('Give '+target+' '+Object.entries(effect.stats||{}).map(([stat,value])=>typeof value==='object'?'an increase to '+stat.toUpperCase()+' equal to '+valueText(value):(value<0?'−'+Math.abs(value):'+'+value)+' '+stat.toUpperCase()).join(' and ')+' '+durationText(effect.duration)+'.');
  if(effect.type==='heal')lines.push('Restore '+valueText(effect.amount)+' HP to '+target+'.');
  if(effect.type==='summon-minions')lines.push('Place the top '+valueText(effect.amount)+(effect.amount===1?' card':' cards')+' of your deck facedown as Minions with '+effect.hp+' HP, '+effect.def+' DEF and '+effect.atk+' ATK. Their original effects are inactive. Reveal and discard the underlying card when defeated.');
  if(effect.type==='ready')lines.push('Ready '+target+' to act again. This does not reset ability use limits or remove Frozen.');
  if(effect.type==='mill')lines.push('Put the top '+valueText(effect.amount)+' cards of '+(effect.owner==='self'?'your':'the opponent’s')+' deck into its discard pile.');
  if(effect.type==='mana-drain')lines.push('Remove up to '+manaCostParts(effect.amounts).join(' + ')+' mana from the opponent.');
  if(effect.type==='return-hand')lines.push('Return '+target+' to its owner’s hand. Leaders and districts cannot be returned. Attached skills are discarded and equipment returns to its owner’s armory.');
  if(effect.type==='shield-break')lines.push('Remove all Shield from '+target+'.');
  if(effect.type==='draw')lines.push('Draw '+valueText(effect.amount)+' card'+(effect.amount===1?'':'s')+'.');
  if(effect.type==='shield')lines.push('Give '+target+' a '+valueText(effect.amount)+' damage Shield '+durationText(effect.duration||'next-turn')+'.');
  if(effect.type==='element-buff')lines.push('Give '+target+' +'+valueText(effect.amount)+' ['+effect.affinity+'] damage '+durationText(effect.duration)+'.');
  if(effect.type==='damage')lines.push('Deal '+valueText(effect.amount)+' damage to '+target+' (ignores DEF).');
  if(effect.type==='cleanse')lines.push('Remove Burn, Frozen and Marked from '+target+'.');
  if(effect.type==='status')lines.push(statusText(effect)+' Apply to '+target+'.');
  if(effect.type==='search')lines.push('Search your deck for '+(effect.filter?.affiliation?effect.filter.affiliation+' ':'')+(effect.filter?.affinity?'['+effect.filter.affinity.charAt(0).toUpperCase()+effect.filter.affinity.slice(1)+'] ':'')+(effect.filter?.subtype||effect.filter?.type||'a card')+' and put it '+(effect.destination==='field'?'into play':'into your hand')+', then shuffle.');
  if(effect.type==='recover')lines.push('Return a '+(effect.filter?.type||'card')+' from your discard pile to your hand.');
  if(effect.type==='discard')lines.push('Discard '+valueText(effect.amount)+' card'+(effect.amount===1?'':'s')+' '+(effect.owner==='opponent'?'at random from the opponent’s hand':'of your choice from your hand')+'.');
  if(effect.type==='attach')lines.push('Attach one '+(effect.cardTypes||[]).map(type=>type.charAt(0).toUpperCase()+type.slice(1)).join(' or ')+' from hand to self for free.');
 }
 if((ability.limit||'turn')==='turn'&&ability.trigger==='activated')lines.push('Once per turn.');
 return lines.join(' ');
}

export function statusText(effect){
 if(effect.id==='charged')return '[Charged]: add '+valueText(effect.amount)+' stacks (max 5); stacks persist. At 5 stacks, the next [Water] attack deals +5 damage and clears them.';
 if(effect.id==='electrocute')return '[Electrocute]: deal '+valueText(effect.amount)+' damage at the start of each of the target’s next '+effect.turns+' turns. A [Water] hit converts it to [Frozen] for 1 turn.';
 if(effect.id==='burn')return '[Burn]: deal '+valueText(effect.amount)+' damage at the start of '+(effect.turns===1?'the target’s next turn':'each of the target’s next '+effect.turns+' turns')+'.';
 if(effect.id==='frozen')return '[Frozen]: the target cannot attack or activate abilities during its next turn.';
 if(effect.id==='marked')return '[Marked]: the target takes +'+valueText(effect.amount)+' attack damage until the end of its next turn.';
 return '';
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
