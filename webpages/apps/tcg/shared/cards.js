import {cardParagraphs} from './element-reactions.js';
import {identityFor} from './identity-tags.js';
import {compareCards} from './card-order.js';
import {awakeningText} from './advanced-elements.js';
import {skillAttachText} from './mana-identity.js';
import database from '../tcg-cards.json' with {type:'json'};
import {abilityText,abilitySequenceText,triggerLabel,ruleHeading,manaCostParts,attackText} from './abilities.js';
import {valueText} from './rules.js';

// One source for the card maker, printed faces, deck tools and engine.
export const cardDatabase=database;
const valueAt=(object,path)=>path.split('.').reduce((value,key)=>Array.isArray(value)&&!/^\d+$/.test(key)?value.find(item=>item.id===key):value?.[key],object);
export function normalizeCard(entry){
 const c={...entry.game,name:entry.name,rarity:entry.rarity,image:entry.game.artFallback||entry.art,flavor:entry.flavor,characterTags:entry.character_tags||[]};
 if(c.type==='character')Object.assign(c,{hp:entry.stats.hp,atk:entry.stats.attack,def:entry.stats.defense||0,int:entry.stats.intelligence||0});
 else if(['location','district'].includes(c.type))Object.assign(c,{hp:entry.stats.hp,def:entry.stats.defense||0,dp:entry.stats.dp||0});
 if(c.type==='character')c.identity=identityFor({...entry,type:c.type});
 c.abilities??=[];c.rules=c.abilities.map(ability=>({tag:ability.trigger==='while-active'?'Aura':triggerLabel(ability.trigger),text:abilitySequenceText(ability),abilityId:ability.id}));
 const rule=(tag,text)=>c.rules.push({tag,text});
 if(c.summonRequirement)rule('Summon Requirement','To play this card, discard one of your characters with '+Object.entries(c.summonRequirement.filter.minStats).map(([stat,value])=>value+' or more '+stat.toUpperCase()).join(' and ')+'.');
 if(c.type==='character'){
  if(c.canBlockResting&&!c.restBlock)rule('While Resting','Can block while resting.');
  if(c.restDP&&!c.restBlock)rule('While Resting','+'+c.restDP+' DP while resting.');
  if(c.restBlock)rule('While Resting',(c.canBlockResting?'Can block while resting. ':'')+'On its first block each opposing turn, reduce damage by '+c.restBlock+'.'+(c.restDP?' Gain +'+c.restDP+' DP.':'')+(c.allyBlockDraw?' When an ally blocks, you may spend 1 [Light] mana to draw a card.':''));
  if(c.summonDraw)rule('On Summon','Draw '+c.summonDraw+' card'+(c.summonDraw===1?'':'s')+'.');
  if(c.attackMana||c.onHit?.length)rule('On Attack',attackText({...c,bonus:0,affinity:'',subElement:''}).replace(/^Deal ATK \+ 0\. /,''));
  if(c.onAttackHeal)rule('On Attack','Restore '+c.onAttackHeal+' HP to self after declaring an attack.');
  if(c.guard)rule('Guard','Take '+c.guard+' less damage while defending.');
  if(c.affinityAttack)rule('Territory','Gain +'+c.affinityAttack+' ATK while you control an active ['+c.affinity+'] location.');
  for(const attack of c.attacks||[])c.rules.push({tag:'Attack',text:attackText(attack,c.affinity),abilityId:'@printed-'+attack.id});
  for(const protection of c.protections||[])rule('Passive Effect','Your allied '+(Object.values(database.cards).find(entry=>entry.game?.id===protection.target.id)?.name||'character')+' with '+Object.entries(protection.target.minStats||{}).map(([stat,value])=>value+' or more '+stat.toUpperCase()).join(' and ')+' takes '+protection.amount+' less damage from all sources.');
  if(c.passive==='heal')rule('Turn Start','Restore 1 HP to self.');
 }else if(c.type==='location'){
  rule('Territory','+'+c.dp+' DP while active. Produces '+manaCostParts(c.production).join(' + ')+' each turn, even after defeat.');
  if(c.turnHeal)rule('Turn Start','Restore '+c.turnHeal+' HP to your leader.');
  if(c.intAura)rule('Aura','Your characters gain +'+c.intAura+' INT.');
  if(c.matchAttack)rule('Aura','Your ['+c.affinity+'] characters gain +'+c.matchAttack+' ATK.');
  if(c.summonDraw)rule('On Play','Draw '+c.summonDraw+' card'+(c.summonDraw===1?'':'s')+'.');
  if(c.turnMana)rule('Turn Start','While active, produce '+c.turnMana+' additional [Colorless] mana.');
  if(c.guardAura)rule('Aura','Your characters gain +'+c.guardAura+' DEF.');
  for(const attack of c.attacks||[])c.rules.push({tag:'Attack',text:attackText(attack,c.affinity),abilityId:'@printed-'+attack.id});
 }else if(c.type==='skill'&&c.spellMode){
  rule(c.spellMode==='mage'?'Mage':'Sage',c.spellMode==='mage'?'Cast once, then discard.':'Stays in play and affects both sides. Cannot attack or block.');
  if(c.sageAura)rule('Shared Aura',(c.sageAura.affinity?(c.sageAura.amount>=0?'+':'')+c.sageAura.amount+' ['+c.sageAura.affinity+'] attack damage for both sides.':'')+Object.entries(c.sageAura.stats||{}).map(([k,v])=>(v>=0?'+':'')+v+' '+k.toUpperCase()+' for all characters.').join(' '));
 }else if(c.type==='skill'){
  if(c.awakening)rule('Awakening',awakeningText(c));
  if(!c.awakening)rule('Attach',skillAttachText(c));if(!c.noAttack)rule('Attack',attackText(c,c.affinity));
  if(c.pierceInt)rule('INT Check','With INT '+c.pierceInt+' or higher, ignore the recipient’s DEF.');if(c.attackHeal)rule('After Attack','Restore '+c.attackHeal+' HP to the attacking character.');
  for(const attack of c.attacks||[])c.rules.push({tag:'Attack',text:attackText(attack,c.affinity),abilityId:'@printed-'+attack.id});
 }else if(c.type==='equipment'){
  const bonuses=Object.entries({ATK:c.atk,DEF:c.def,INT:c.int}).filter(([,v])=>v).map(([k,v])=>'+'+v+' '+k).join(', ');
  rule('Equipped',(bonuses?bonuses+'. ':'')+'Return to armory on wearer’s defeat.');
  if(c.onEquipShield)rule('On Equip','Gain '+c.onEquipShield+' Shield until your next turn.');
  if(c.attackMana||c.onHit?.length)rule('On Attack',attackText({...c,bonus:0,affinity:'',subElement:''}).replace(/^Deal ATK \+ 0\. /,''));
  if(c.lowHpGuard)rule('Passive Effect','At '+c.lowHpGuard.hp+' HP or less, the wearer takes '+c.lowHpGuard.amount+' less damage.');
  if(c.onEquipHeal)rule('On Equip','Heal the wearer '+c.onEquipHeal+' HP.');
  for(const attack of c.attacks||[])c.rules.push({tag:'Attack',text:attackText(attack,c.affinity),abilityId:'@printed-'+attack.id});
 }else if(c.type==='district'){
  rule('Governing Effect','Produces '+manaCostParts(c.production).join(' + ')+' mana per turn. Your characters gain '+Object.entries(c.governingStats||{}).map(([stat,value])=>'+'+value+' '+stat.toUpperCase()).join(', ')+'.');rule('Victory','You lose if this district or your leader is defeated, or if the opponent reaches 12 DP.');
 }
 c.text=c.rules.map(r=>r.tag+': '+r.text).join('\n');
 let spellHeadingShown=false;
 c.print={...entry,additional:cardParagraphs(entry).map(row=>{
  let text=row.text||'';if(c.spellMode&&!row.generated&&/\b(Mage|Sage)\b/i.test(text))spellHeadingShown=true;if(c.awakening&&row.generated&&row.ruleTag==='Attach')row={...row,ruleTag:'Awakening',ruleTags:(row.ruleTags||[]).filter(tag=>tag!=='Awakening'&&tag!=='Attach')};
  if(row.generated){const ids=[row.abilityId,...(row.abilityIds||[])].filter(Boolean),rules=ids.length?ids.map(id=>c.rules.find(r=>r.abilityId===id)).filter(Boolean):c.rules.filter(r=>r.tag===row.ruleTag).slice(row.ruleIndex||0,(row.ruleIndex||0)+1);for(const rule of c.rules)if(row.ruleTags?.includes(rule.tag)&&!rules.includes(rule)&&!rule.abilityId)rules.push(rule);if(rules.length)text=(c.spellMode?[...rules].sort((a,b)=>Number(['Mage','Sage'].includes(b.tag))-Number(['Mage','Sage'].includes(a.tag))):rules).map(rule=>{const heading=c.spellMode?(spellHeadingShown?'':c.spellMode==='mage'?'Mage':'Sage'):rule.tag;if(c.spellMode)spellHeadingShown=true;return ruleHeading(heading,rule.text)+rule.text;}).join(' ');}
  return {...row,text:String(text).replace(/\{\{([^}]+)\}\}/g,(_,path)=>{const value=valueAt(c,path);return value&&typeof value==='object'&&('of' in value||'stat' in value)?valueText(value):String(value??'');})};
 })};
 return c;
}
export const catalog=Object.fromEntries(Object.values(database.cards).filter(c=>c.game).sort(compareCards).map(entry=>{const c=normalizeCard(entry);return [c.id,c];}));
export const cards=Object.values(catalog).filter(c=>c.type!=='district');
export const districts=Object.values(catalog).filter(c=>c.type==='district');
export const deckPresets=database.decks;
// Quick playtests (editor worker, audit) swap in a draft library without reloading modules.
export function useCardDatabase(source){
 const next=Object.fromEntries(Object.values(source.cards).filter(c=>c.game).sort(compareCards).map(entry=>{const c=normalizeCard(entry);return [c.id,c];}));
 for(const key of Object.keys(catalog))delete catalog[key];Object.assign(catalog,next);
 cards.splice(0,cards.length,...Object.values(catalog).filter(c=>c.type!=='district'));districts.splice(0,districts.length,...Object.values(catalog).filter(c=>c.type==='district'));
 deckPresets.splice(0,deckPresets.length,...structuredClone(source.decks||[]));
 for(const key of Object.keys(database))if(!(key in source))delete database[key];Object.assign(database,structuredClone({...source,decks:undefined}));database.decks=deckPresets;
}
export function defaultDeck(leader=''){const template=deckPresets.find(d=>d.leader===leader)||deckPresets.find(d=>d.deck.includes(leader))||deckPresets[0],deck=[...template.deck];if(leader&&catalog[leader]?.type==='character'&&!deck.includes(leader)){deck.pop();deck.push(leader);}return deck;}

export const minionDefinition={id:'body-minion',name:'Construct',type:'character',affinity:'shadow',hp:3,atk:0,def:1,int:0,rarity:'C',cost:{},minion:true,abilities:[],rules:[{tag:'Construct',text:'A facedown construct. Its original card has no active abilities. When defeated, reveal and discard that card.'}],attacks:[{id:'minion-strike',name:'Construct Strike',bonus:1}]};
