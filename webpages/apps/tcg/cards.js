import database from './tcg-cards.json' with {type:'json'};
import {abilityText,triggerLabel,manaCostParts} from './abilities.js';

// One source for the card maker, printed faces, deck tools and engine.
export const cardDatabase=database;
const valueAt=(object,path)=>path.split('.').reduce((value,key)=>Array.isArray(value)&&!/^\d+$/.test(key)?value.find(item=>item.id===key):value?.[key],object);
export function normalizeCard(entry){
 const c={...entry.game,name:entry.name,rarity:entry.rarity,image:entry.game.artFallback||entry.art,flavor:entry.flavor};
 if(c.type==='character')Object.assign(c,{hp:entry.stats.hp,atk:entry.stats.attack,def:entry.stats.defense||0,int:entry.stats.intelligence||0});
 else if(['location','district'].includes(c.type))Object.assign(c,{hp:entry.stats.hp,def:entry.stats.defense||0,dp:entry.stats.dp||0});
 c.abilities??=[];c.rules=c.abilities.map(ability=>({tag:triggerLabel(ability.trigger),text:abilityText(ability),abilityId:ability.id}));
 const rule=(tag,text)=>c.rules.push({tag,text});
 if(c.type==='character'){
  if(c.restBlock)rule('While Resting','On its first block each opposing turn, reduce damage by '+c.restBlock+'. Gain +'+(c.restDP||0)+' DP.'+(c.allyBlockDraw?' When an ally blocks, you may spend 1 [Light] mana to draw a card.':''));
  if(c.summonDraw)rule('On Summon','Draw '+c.summonDraw+' card'+(c.summonDraw===1?'':'s')+'.');
  if(c.onAttackHeal)rule('On Attack','Restore '+c.onAttackHeal+' HP to self after declaring an attack.');
  if(c.guard)rule('Guard','Take '+c.guard+' less damage while defending.');
  if(c.affinityAttack)rule('Territory','Gain +'+c.affinityAttack+' ATK while you control an active ['+c.affinity+'] location.');
  if(c.passive==='heal')rule('Turn Start','Restore 1 HP to self.');
 }else if(c.type==='location'){
  rule('Territory','While active, contributes '+c.dp+' DP and produces '+manaCostParts(c.production).join(' + ')+' mana per turn.');
  rule('Retained Source','When destroyed, this card goes to your discard pile. Its printed mana production remains available; its DP and other effects end.');
  if(c.turnHeal)rule('Turn Start','Restore '+c.turnHeal+' HP to your leader.');
  if(c.intAura)rule('Aura','Your characters gain +'+c.intAura+' INT.');
  if(c.matchAttack)rule('Aura','Your ['+c.affinity+'] characters gain +'+c.matchAttack+' ATK.');
  if(c.summonDraw)rule('On Play','Draw '+c.summonDraw+' card'+(c.summonDraw===1?'':'s')+'.');
  if(c.turnMana)rule('Turn Start','While active, produce '+c.turnMana+' additional [Colorless] mana.');
  if(c.guardAura)rule('Aura','Your characters gain +'+c.guardAura+' DEF.');
 }else if(c.type==='skill'){
  rule('Attach','Pay the printed cost to attach to one of your characters.');rule('Attack','Use the attached character’s attack for the turn. Deal ATK + '+c.bonus+' damage.');
  if(c.pierceInt)rule('INT Check','With INT '+c.pierceInt+' or higher, ignore the recipient’s DEF.');if(c.attackHeal)rule('After Attack','Restore '+c.attackHeal+' HP to the attacking character.');
 }else if(c.type==='equipment'){
  rule('Armory','Play free. Pay the printed cost to equip. One weapon and one artifact per character.');rule('Equipped',Object.entries({ATK:c.atk,DEF:c.def,INT:c.int}).filter(([,v])=>v).map(([k,v])=>'+'+v+' '+k).join(', ')+'. Returns to the armory when its character is defeated.');
  if(c.onEquipHeal)rule('On Equip','Restore '+c.onEquipHeal+' HP to the equipped character.');
 }else if(c.type==='district'){
  rule('Governing Effect','Produces '+manaCostParts(c.production).join(' + ')+' mana per turn. Your characters gain '+Object.entries(c.governingStats||{}).map(([stat,value])=>'+'+value+' '+stat.toUpperCase()).join(', ')+'.');rule('Victory','Contributes 0 DP. Your opponent wins immediately if this district or your leader is defeated, or if they reach 12 DP.');
 }
 c.text=c.rules.map(r=>r.tag+': '+r.text).join('\n');
 c.print={...entry,additional:entry.additional?.map(row=>({...row,text:row.text.replace(/\{\{([^}]+)\}\}/g,(_,path)=>String(valueAt(c,path)??''))}))};
 return c;
}
export const catalog=Object.fromEntries(Object.values(database.cards).filter(c=>c.game).map(entry=>{const c=normalizeCard(entry);return [c.id,c];}));
export const cards=Object.values(catalog).filter(c=>c.type!=='district');
export const districts=Object.values(catalog).filter(c=>c.type==='district');
export const deckPresets=database.decks;
export const defaultDeck=()=>[...deckPresets[0].deck];
