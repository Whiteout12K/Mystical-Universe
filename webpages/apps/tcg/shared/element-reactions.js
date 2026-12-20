import {statusCodex,statusIds} from './status-codex.js';
import {nameCase} from './name-case.js';
export const reactionName=rule=>(typeof rule.name==='string'?rule.name.trim():'')||reactionElements[rule.kind]||'Reaction';
export const reactionElements={'true-light':'True Light',lightning:'Lightning',glass:'Glass',ice:'Ice',wildfire:'Wildfire',mud:'Mud'};
export const reactionOutcomeTypes=['status','remove-status','buff','shield','heal','damage','mana','draw','ready','cleanse','element-buff','element-weaken','element-vulnerable','element-resistance','summon-minions'];
const elements=['light','water','wind','fire','shadow','earth','colorless'];
export function reactionAbility(kind){
 const presets={
  custom:{name:'New Reaction',element:'light',statuses:['burn'],target:'self',effects:[{type:'heal',amount:1}]},
  'true-light':{element:'light',statuses:['burn','scorch'],target:'self',effects:[{type:'status',id:'true-light',amount:1,turns:2}]},
  // [Wind] damage on a [Charged] enemy spends one stack and leaves it [Lightning]-struck.
  lightning:{element:'wind',statuses:['charged'],target:'enemy',effects:[{type:'remove-status',mode:'specific',id:'charged',stacks:1},{type:'status',id:'lightning',amount:1,turns:2}]},
  // [Wind] damage on an enemy with [Water Aura] shatters it into [Glass] armour for the attacker.
  glass:{element:'wind',statuses:['water-aura'],target:'self',effects:[{type:'status',id:'glass',amount:1,turns:2}]},
  ice:{element:'water',statuses:['charged','electrocute'],target:'enemy',effects:[{type:'status',id:'ice',amount:1,turns:2}]},
  // [Wind] damage on a [Burn]ing enemy fans the flames: every enemy character gains 1 [Burn].
  wildfire:{element:'wind',statuses:['burn'],target:'all-enemies',effects:[{type:'status',id:'burn',amount:1,turns:2}]},
  // [Water] damage on an enemy with [Earth Aura] turns the ground to mud: it is [Rooted] for a turn.
  mud:{element:'water',statuses:['earth-aura'],target:'enemy',effects:[{type:'status',id:'rooted',amount:1,turns:1},{type:'remove-status',mode:'specific',id:'earth-aura'}]}
 };
 if(!presets[kind])throw Error('Choose a supported sub-element.');const p=structuredClone(presets[kind]);
 return {id:'reaction-'+kind,name:p.name||reactionElements[kind],trigger:'on-element-hit',limit:'none',target:p.target,elementReaction:{kind,name:p.name||reactionElements[kind],element:p.element,statuses:p.statuses,match:'any'},effects:p.effects};
}
export function reactionMatches(rule,event){
 if(!rule||!(event?.amount>0)||event?.affinity!==rule.element||!Array.isArray(event?.targetStatuses)||!rule.statuses?.length)return false;
 return rule.match==='all'?rule.statuses.every(id=>event.targetStatuses.includes(id)):rule.statuses.some(id=>event.targetStatuses.includes(id));
}
export function reactionError(a){
 const r=a.elementReaction;if(r&&((r.name!==undefined&&typeof r.name!=='string')||r.kind==='custom'&&!r.name?.trim()))return 'Give this reaction a name.';if(r?.description!==undefined&&(typeof r.description!=='string'||r.description.length>2000))return 'Keep the reaction description under 2000 characters.';if(!r)return a.trigger==='on-element-hit'?'Choose the reaction conditions.':'';
 if(typeof reactionName(r)!=='string'||!reactionName(r).trim()||reactionName(r).length>64||/[<>\[\]]/.test(reactionName(r)))return 'Use a reaction name of 1–64 plain characters without brackets.';
 if(a.trigger!=='on-element-hit'||!['custom',...Object.keys(reactionElements)].includes(r.kind)||!elements.includes(r.element))return 'Choose a reaction template and triggering damage element.';
 if(!['any','all'].includes(r.match)||!Array.isArray(r.statuses)||!r.statuses.length||r.statuses.some(id=>!statusIds.includes(id)))return 'Choose one or more supported opponent statuses and any/all matching.';
 if(a.triggerScope&&!['self','ally'].includes(a.triggerScope))return 'A reaction is set off by this card or by any ally.';
 if(!['self','enemy','self-or-ally','all-allies','leader','all-enemies'].includes(a.target))return 'Choose who the reaction affects: this card, the hitting ally, all allies, your leader, the damaged opponent or every enemy character.';
 if((a.effects||[]).some(e=>!reactionOutcomeTypes.includes(e.type)))return 'Choose an automatic reaction outcome: statuses, removing effects, stats, shield, heal, damage, mana, draw, ready, cleanse, constructs or elemental modifiers.';
 return '';
}
export function reactionTriggerText(rule,scope='self'){
 const names=rule.statuses.map(id=>'['+(statusCodex[id]?.name||id)+']').join(rule.match==='all'?' and ':' or ');
 return '['+reactionName(rule)+'] After '+(scope==='ally'?'any ally deals':'this card or its bearer deals')+' ['+nameCase(rule.element)+'] damage to an opponent with '+names+',';
}

export const hasReactionOutcome=ability=>(ability.effects||[]).some(effect=>effect.type!=='buff'||Object.values(effect.stats||{}).some(Boolean));
export const reactionSource=(cards,link)=>cards?.[link.cardId]?.game?.abilities?.find(a=>a.id===link.abilityId&&a.elementReaction);
export function linkedReactions(game,cards){
 return (game.reactionLinks||[]).flatMap(link=>{
  const source=reactionSource(cards,link);
  return source?[{...source,id:link.id}]:[];
 });
}

// Reaction configuration belongs to its dedicated editor, never a card paragraph.
export function cardParagraphs(entry){
 const ids=new Set([...(entry.game?.abilities||entry.abilities||[]).filter(a=>a.elementReaction).map(a=>a.id),...(entry.game?.reactionLinks||[]).map(link=>link.id)]);
 return (entry.additional||[]).flatMap(row=>{
  const refs=[row.abilityId,...row.abilityIds||[]].filter(Boolean);
  if(!row.generated||!refs.some(id=>ids.has(id)))return [row];
  const keep=refs.filter(id=>!ids.has(id));if(!keep.length)return [];
  const next={...row};delete next.abilityId;delete next.abilityIds;if(keep.length===1)next.abilityId=keep[0];else next.abilityIds=keep;return [next];
 });
}
