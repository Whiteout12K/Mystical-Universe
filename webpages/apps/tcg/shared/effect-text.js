import {codexStatusText} from './status-codex.js';
import {manaCostParts} from './ability-costs.js';
import {valueText} from './rules.js';
export const durationText=value=>value==='permanent'?'permanently':typeof value==='object'?'for '+value.turns+' of your turns':value==='next-turn'?'until the start of your next turn':'until the end of the turn';
const targetNames={character:'the chosen character on either side',self:'self',ally:'the chosen ally','self-and-ally':'self and one chosen ally','all-allies':'all allied characters',leader:'your leader',district:'your district','self-or-ally':'the chosen allied character','enemy-character':'the chosen opposing character',enemy:'the chosen opposing card','all-enemies':'all opposing characters','all-locations':'all your locations','all-enemy-locations':'all opposing locations','all-field':'every card in play','event-target':'the triggering card or attack recipient'};
export function effectText(effect,defaultTarget='self'){
 const lines=[];
  const target=targetNames[effect.target||defaultTarget||'self']||'the chosen character';
  if(effect.type==='mana')lines.push('Create '+Object.entries(effect.amounts||{}).map(([color,value])=>valueText(value)+' ['+color.charAt(0).toUpperCase()+color.slice(1)+']').join(' + ')+' mana.');
  if(effect.type==='buff')lines.push((effect.label?'['+effect.label+']: ':'')+'Give '+target+' '+Object.entries(effect.stats||{}).map(([stat,value])=>typeof value==='object'?'an increase to '+stat.toUpperCase()+' equal to '+valueText(value):(value<0?'−'+Math.abs(value):'+'+value)+' '+stat.toUpperCase()).join(' and ')+' '+durationText(effect.duration)+'.');
  if(effect.type==='heal')lines.push('Restore '+valueText(effect.amount)+' HP to '+target+'.');
  if(effect.type==='summon-minions')lines.push('Place the top '+valueText(effect.amount)+(effect.amount===1?' card':' cards')+' of your deck facedown as '+(effect.name?.trim()&&effect.name.trim()!=='Construct'?'“'+effect.name.trim()+'” construct'+(effect.amount===1?'':'s'):'Construct'+(effect.amount===1?'':'s'))+' with '+effect.hp+' HP, '+effect.def+' DEF and '+effect.atk+' ATK. Their original effects are inactive. Reveal and discard the underlying card when defeated.'+(effect.abilities?.length?' These constructs have '+effect.abilities.length+' added effect(s); inspect them to see each trigger and ability.':'')+(effect.attacks?.length?' These constructs have '+effect.attacks.length+' printed attack(s).':''));
  if(effect.type==='ready')lines.push('Ready '+target+' to act again. This does not reset ability use limits or remove Frozen.');
  if(effect.type==='mill')lines.push('Put the top '+valueText(effect.amount)+' cards of '+(effect.owner==='self'?'your':'the opponent’s')+' deck into its discard pile.');
  if(effect.type==='mana-drain')lines.push('Remove up to '+manaCostParts(effect.amounts).join(' + ')+' mana from the opponent.');
  if(effect.type==='return-hand')lines.push('Return '+target+' to its owner’s hand. Leaders and districts cannot be returned. Attached skills are discarded and equipment returns to its owner’s armory.');
  if(effect.type==='return-all-hand')lines.push('Return '+target+' and all its attached Skills and Equipment to their owner’s hand. Cannot target leaders or districts.');
  if(effect.type==='destroy')lines.push('Defeat '+target+'. Cannot target leaders or districts.');
  if(effect.type==='exile')lines.push('Exile '+target+' and its attachments for the rest of the match. Cannot target leaders or districts.');
  if(effect.type==='shield-break')lines.push('Remove all Shield from '+target+'.');
  if(effect.type==='draw')lines.push('Draw '+valueText(effect.amount)+' card'+(effect.amount===1?'':'s')+'.');
  if(effect.type==='shield')lines.push('Give '+target+' a '+valueText(effect.amount)+' damage Shield '+durationText(effect.duration||'next-turn')+'.');
  if(effect.type==='element-buff')lines.push('[Element Boost]: give '+target+' +'+valueText(effect.amount)+' ['+effect.affinity+'] attack damage '+durationText(effect.duration)+'.');
  if(effect.type==='element-weaken')lines.push('[Weakened]: '+target+' deals '+valueText(effect.amount)+' less ['+effect.affinity+'] attack damage '+durationText(effect.duration)+'.');
  if(effect.type==='element-resistance')lines.push('[Element Resistance]: '+target+' takes '+valueText(effect.amount)+' less ['+effect.affinity+'] damage '+durationText(effect.duration)+'.');
  if(effect.type==='element-vulnerable')lines.push('[Vulnerable]: '+target+' takes +'+valueText(effect.amount)+' ['+effect.affinity+'] attack damage '+durationText(effect.duration)+'.');
  if(effect.type==='reduce-damage')lines.push('Reduce the incoming attack by '+valueText(effect.amount)+' damage.');
  if(effect.type==='damage')lines.push('Deal '+valueText(effect.amount)+(effect.affinity?' ['+effect.affinity+']':'')+' damage to '+target+' (ignores DEF).');
  if(effect.type==='cleanse')lines.push('Remove harmful statuses and harmful stat or element modifiers from '+target+'.');
  if(effect.type==='status')lines.push(statusText(effect)+' Apply to '+target+'.');
  if(effect.type==='search')lines.push('Search your deck for '+(effect.filter?.affiliation?effect.filter.affiliation+' ':'')+(effect.filter?.affinity?'['+effect.filter.affinity.charAt(0).toUpperCase()+effect.filter.affinity.slice(1)+'] ':'')+(effect.filter?.subtype||effect.filter?.type||'a card')+' and put it '+(effect.destination==='field'?'into play':'into your hand')+', then shuffle.');
  if(effect.type==='recover')lines.push('Return a '+(effect.filter?.type||'card')+' from your discard pile to your hand.');
  if(effect.type==='discard')lines.push('Discard '+valueText(effect.amount)+' card'+(effect.amount===1?'':'s')+' '+(effect.owner==='opponent'?'at random from the opponent’s hand':'of your choice from your hand')+'.');
  if(effect.type==='attach')lines.push('Attach one '+(effect.cardTypes||[]).map(type=>type.charAt(0).toUpperCase()+type.slice(1)).join(' or ')+' from '+(effect.zone==='hand-or-armory'?'hand or armory':effect.zone==='armory'?'armory':'hand')+' to self for free.');
 return lines.join(' ');
}

export function statusText(effect){
 if(effect.id==='charged')return '[Charged]: add '+valueText(effect.amount)+' stacks (max 5); stacks persist. At 5 stacks, the next [Water] attack deals +5 damage and clears them.';
 if(effect.id==='electrocute')return '[Electrocute]: deal '+valueText(effect.amount)+' damage at the start of each of the target’s next '+effect.turns+' turns. A [Water] hit converts it to [Frozen] for 1 turn.';
 if(effect.id==='burn')return '[Burn]: deal '+valueText(effect.amount)+' damage at the start of '+(effect.turns===1?'the target’s next turn':'each of the target’s next '+effect.turns+' turns')+'.';
 if(effect.id==='frozen')return '[Frozen]: the target cannot attack or activate abilities during its next turn.';
 if(effect.id==='marked')return '[Marked]: the target takes +'+valueText(effect.amount)+' attack damage until the end of its next turn.';
 return codexStatusText(effect);
}
