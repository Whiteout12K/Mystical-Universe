import {statusCodex,statusRules,statusMaxStacks,statusDuration} from './status-codex.js';
import {nameCase} from './name-case.js';
import {removalText} from './status-removal.js';
import {manaCostParts} from './ability-costs.js';
import {valueText} from './rules.js';
// Printed wording stays compact so rules fit in the lower half of a card.
export const durationText=value=>value==='permanent'?'permanently':typeof value==='object'?'for '+value.turns+' turn'+(value.turns===1?'':'s'):value==='next-turn'?'until your next turn':'this turn';
export const targetNames={character:'any character',self:'self',ally:'another ally','self-and-ally':'self and one ally','all-allies':'all allies',leader:'your leader',district:'your district','self-or-ally':'an ally','enemy-character':'an enemy character',enemy:'an enemy card','all-enemies':'all enemy characters','all-locations':'your locations','all-enemy-locations':'enemy locations','all-field':'every card in play','event-target':'that card'};
// A repeated chosen recipient reads as “it/them” after the first effect.
export function effectText(effect,defaultTarget='self',repeated='',{compactStatuses=false}={}){
 const lines=[];
  const target=repeated||targetNames[effect.target||defaultTarget||'self']||'the chosen character';
  if(effect.type==='mana')lines.push('Create '+Object.entries(effect.amounts||{}).map(([color,value])=>valueText(value)+' ['+color.charAt(0).toUpperCase()+color.slice(1)+']').join(' + ')+'.');
  if(effect.type==='buff')lines.push(compactStatuses&&effect.label?'Apply ['+nameCase(effect.label)+'] to '+target+'.':(effect.label?'['+nameCase(effect.label)+']: ':'')+'Give '+target+' '+Object.entries(effect.stats||{}).map(([stat,value])=>typeof value==='object'?'an increase to '+stat.toUpperCase()+' equal to '+valueText(value):(value<0?'−'+Math.abs(value):'+'+value)+' '+stat.toUpperCase()).join(' and ')+' '+durationText(effect.duration)+'.');
  if(effect.type==='heal')lines.push('Heal '+target+' '+valueText(effect.amount)+' HP.');
  if(effect.type==='summon-minions')lines.push('Create '+valueText(effect.amount)+' facedown '+(effect.name?.trim()&&effect.name.trim()!=='Construct'?effect.name.trim()+' construct':'construct')+(effect.amount===1?'':'s')+' ('+effect.hp+' HP / '+effect.def+' DEF / '+effect.atk+' ATK) from your top deck card'+(effect.amount===1?'':'s')+'.'+(effect.abilities?.length||effect.attacks?.length?' Inspect '+(effect.amount===1?'it':'them')+' for '+[effect.abilities?.length?effect.abilities.length+' effect'+(effect.abilities.length===1?'':'s'):'',effect.attacks?.length?effect.attacks.length+' attack'+(effect.attacks.length===1?'':'s'):''].filter(Boolean).join(' and ')+'.':''));
  if(effect.type==='ready')lines.push('Ready '+target+'.');
  if(effect.type==='mill')lines.push('Mill the top '+valueText(effect.amount)+' card'+(effect.amount===1?'':'s')+' of '+(effect.owner==='self'?'your':'the opponent’s')+' deck.');
  if(effect.type==='mana-drain')lines.push('Drain up to '+manaCostParts(effect.amounts).join(' + ')+' enemy mana.');
  if(effect.type==='return-hand')lines.push('Return '+target+' to its owner’s hand (not leaders or districts).');
  if(effect.type==='return-all-hand')lines.push('Return '+target+' and its attachments to hand (not leaders or districts).');
  if(effect.type==='destroy')lines.push('Defeat '+target+' (not leaders or districts).');
  if(effect.type==='exile')lines.push('Exile '+target+' and its attachments (not leaders or districts).');
  if(effect.type==='shield-break')lines.push('Remove all Shield from '+target+'.');
  if(effect.type==='draw')lines.push('Draw '+valueText(effect.amount)+' card'+(effect.amount===1?'':'s')+'.');
  if(effect.type==='shield')lines.push('Give '+target+' '+valueText(effect.amount)+' Shield '+durationText(effect.duration||'next-turn')+'.');
  if(effect.type==='element-buff')lines.push(effect.duration===undefined?'Its ['+nameCase(effect.affinity)+'] attacks deal +'+valueText(effect.amount)+' damage.':compactStatuses?'Apply ['+nameCase(effect.affinity)+' Boost] to '+target+'.':'[Element Boost]: give '+target+' +'+valueText(effect.amount)+' ['+nameCase(effect.affinity)+'] attack damage '+durationText(effect.duration)+'.');
  const element=a=>a?'['+nameCase(a)+'] ':'',effectName=id=>'['+nameCase(statusCodex[id]?.name||id)+']',turnsText=n=>(n||1)+' turn'+((n||1)===1?'':'s');
  if(effect.type==='prevent-actions'){const words=(effect.actions||[]).map(a=>({attack:'attack',block:'block',abilities:'use abilities',triggers:'have its abilities trigger',rest:'rest'}[a]||a));lines.push(words.length?'It cannot '+(words.length<2?words[0]:words.slice(0,-1).join(', ')+' or '+words.at(-1))+'.':'It is not prevented from anything.');}
  if(effect.type==='attack-damage-taken'){const n=Number(effect.amount)||0;lines.push((effect.affinity?element(effect.affinity)+'attacks':'Attacks')+' against it deal '+(n<0?Math.abs(n)+' less':'+'+n)+' damage'+(effect.minStacks>1?' while it has '+effect.minStacks+' or more stacks':'')+(effect.removeAfter?', then this effect is removed':'')+'.');}
  if(effect.type==='ignore-defense')lines.push('Attacks against it ignore its DEF.');
  if(effect.type==='unequip')lines.push('Return all equipment on '+target+' to its owner’s armory.');
  if(effect.type==='win-game')lines.push('You win the game.');
  if(effect.type==='must-be-hit-first')lines.push('Incoming attacks must hit it before any other card.');
  if(effect.type==='prevent-damage')lines.push('It takes no damage.');
  if(effect.type==='prevent-destroy')lines.push('It cannot be destroyed.');
  if(effect.type==='prevent-targeting')lines.push('Opponents cannot choose it as a target; allies, blocking and untargeted area effects are unaffected.');
  if(effect.type==='prevent-return-hand')lines.push('Neither player can return it to hand.');
  if(effect.type==='crit-roll')lines.push('Its attacks roll a Crit die and add the result.');
  if(effect.type==='attack-applies')lines.push('Its '+element(effect.affinity)+'attacks apply '+effectName(effect.id)+' for '+turnsText(effect.turns)+'.');
  if(effect.type==='transform')lines.push('When '+(effect.affinity?'a '+element(effect.affinity).trim():'an')+' attack damages it, this becomes '+effectName(effect.id)+' for '+turnsText(effect.turns)+'.');
  if(effect.type==='stat-aura'){
   const who={'all-allies':'allies',ally:'other allies','all-locations':'your locations',leader:'your leader',self:'this card',district:'your district','all-field':'your cards'}[effect.target||defaultTarget||'self']||'allies',f=effect.filter||{};
   const traits=[...Object.entries(f.minStats||{}).map(([k,v])=>v+'+ '+k.toUpperCase()),...Object.entries(f.maxStats||{}).map(([k,v])=>'at most '+v+' '+k.toUpperCase())];
   const kind=(f.affinity?'['+nameCase(f.affinity)+'] ':'')+(f.construct?'construct ':'');
   const subject=(f.construct&&who==='allies'?'your '+(f.affinity?'['+nameCase(f.affinity)+'] ':'')+'constructs':kind&&who==='allies'?kind+'allies':who)+(traits.length?' with '+traits.join(' and '):'');
   const change=Object.entries(effect.stats||{}).filter(([,v])=>v).map(([k,v])=>(v<0?'−'+Math.abs(v):'+'+v)+' '+k.toUpperCase()).join(' and ');
   lines.push(subject.charAt(0).toUpperCase()+subject.slice(1)+' get '+(change||'no change')+'.');
  }
  if(effect.type==='grow')lines.push('Its strength grows by '+(effect.amount||1)+' each turn (max '+(effect.max||99)+').');
  if(effect.type==='keep-effects')lines.push((effect.ids||[]).length?(effect.ids.map(effectName).join(', ')+' do not wear off while this is active.'):'Choose effects to keep active.');
  if(effect.type==='element-weaken')lines.push(compactStatuses?'Apply ['+nameCase(effect.affinity)+' Weakened] to '+target+'.':'[Weakened]: '+target+' deals '+valueText(effect.amount)+' less ['+effect.affinity+'] attack damage '+durationText(effect.duration)+'.');
  if(effect.type==='element-resistance')lines.push(compactStatuses?'Apply [Element Resistance] to '+target+'.':'[Element Resistance]: '+target+' takes '+valueText(effect.amount)+' less ['+effect.affinity+'] damage '+durationText(effect.duration)+'.');
  if(effect.type==='element-vulnerable')lines.push(compactStatuses?'Apply ['+nameCase(effect.affinity)+' Vulnerable] to '+target+'.':'[Vulnerable]: '+target+' takes +'+valueText(effect.amount)+' ['+nameCase(effect.affinity)+'] attack damage '+durationText(effect.duration)+'.');
  if(effect.type==='reduce-damage')lines.push('Reduce the incoming attack by '+valueText(effect.amount)+' damage.');
  if(effect.type==='damage')lines.push('Deal '+valueText(effect.amount)+(effect.affinity?' ['+nameCase(effect.affinity)+']':'')+' damage to '+target+' (ignores DEF).');
  if(effect.type==='cleanse')lines.push('Cleanse '+target+' of harmful effects.');
  if(effect.type==='remove-status')lines.push(removalText(effect,target));
  if(effect.type==='status')lines.push(statusText(effect,target,{compact:compactStatuses}));
  if(effect.type==='search'&&['sage','mage'].includes(effect.filter?.subtype))lines.push('Search your deck for a '+(effect.filter.subtype==='sage'?'Sage':'Mage')+' spell and put it '+(effect.destination==='field'?'into play':'into your hand')+'.');
  else if(effect.type==='search')lines.push('Search your deck for '+(!effect.filter?.affiliation&&!effect.filter?.affinity&&(effect.filter?.subtype||effect.filter?.type)==='equipment'?'':'a'+(/^[aeiou]/i.test(effect.filter?.affiliation||(effect.filter?.affinity?'x':'')||effect.filter?.subtype||effect.filter?.type||'card')&&!effect.filter?.affinity?'n ':' '))+[effect.filter?.affiliation,effect.filter?.affinity?'['+effect.filter.affinity.charAt(0).toUpperCase()+effect.filter.affinity.slice(1)+']':'',effect.filter?.subtype||effect.filter?.type||'card'].filter(Boolean).join(' ')+' and put it '+(effect.destination==='field'?'into play':'into your hand')+'.');
  if(effect.type==='recover')lines.push(effect.destination==='field'?'Put a '+(effect.filter?.type||'card')+' from your discard into play.':'Return a '+(effect.filter?.type||'card')+' from your discard to hand.');
  if(effect.type==='discard')lines.push(effect.owner==='opponent'?'The opponent discards '+valueText(effect.amount)+' random card'+(effect.amount===1?'':'s')+'.':'Discard '+valueText(effect.amount)+' card'+(effect.amount===1?'':'s')+'.');
  if(effect.type==='attach')lines.push('Attach one '+(effect.cardTypes||[]).map(type=>type.charAt(0).toUpperCase()+type.slice(1)).join(' or ')+' from '+(effect.zone==='hand-or-armory'?'hand or armory':effect.zone==='armory'?'armory':'hand')+' to self for free.');
 const text=lines.join(' ');
 return effect.perStack&&typeof effect.amount==='number'?text.replace(/\.$/,' (× stacks).'):text;
}

// One short sentence per status; the bracketed name opens its full explanation.
export function statusText(effect,target='',{compact=false}={}){
 const d=statusCodex[effect.id],name='['+nameCase(d?.name||effect.id)+']',amount=Number(effect.amount)||0;
 const stacks=compact&&statusRules(effect.id).noStacks?'':typeof effect.amount==='object'?valueText(effect.amount)+' ':amount?amount+' ':'';
 const duration=statusDuration(effect.id),count=effect.turns||duration,turns=duration==='permanent'?'':' for '+count+' turn'+(count===1?'':'s');
 return 'Apply '+stacks+name+(!compact&&statusMaxStacks(effect.id)?' (max '+statusMaxStacks(effect.id)+')':'')+(target?' to '+target:'')+(compact?'':turns)+'.';
}
