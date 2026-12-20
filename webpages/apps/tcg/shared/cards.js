import {cardParagraphs,linkedReactions,reactionName} from './element-reactions.js';
import {identityFor} from './identity-tags.js';
import {compareCards} from './card-order.js';
import {awakeningText} from './advanced-elements.js';
import database from '../tcg-cards.json' with {type:'json'};
import {abilitySequenceText,triggerLabel,ruleHeading,inlineRuleHeading,manaCostParts,attackText} from './abilities.js';
import {valueText} from './rules.js';

// One source for the card maker, printed faces, deck tools and engine.
export const cardDatabase=database;
const valueAt=(object,path)=>path.split('.').reduce((value,key)=>Array.isArray(value)&&!/^\d+$/.test(key)?value.find(item=>item.id===key):value?.[key],object);
// Old editor drafts may still link to retired reminders. Keep any real effects
// in those paragraphs and preserve authored copy.
export function printedParagraphs(entry){
 const game=entry.game,omit=new Set(['Victory','Armory','Retained Source','Mage','Sage']);
 if(!game.awakening)omit.add('Attach');
 if(!game.atk&&!game.def&&!game.int)omit.add('Equipped');
 return cardParagraphs(entry).flatMap(row=>{
  if(!row.generated||!omit.has(row.ruleTag)&&!row.ruleTags?.some(tag=>omit.has(tag)))return [row];
  const next={...row,text:''};
  if(omit.has(next.ruleTag)){delete next.ruleTag;delete next.ruleIndex;}
  if(next.ruleTags){next.ruleTags=next.ruleTags.filter(tag=>!omit.has(tag));if(!next.ruleTags.length)delete next.ruleTags;}
  return next.ruleTag||next.ruleTags?.length||next.abilityId||next.abilityIds?.length||next.reactionIds?.length?[next]:[];
 });
}
export function normalizeCard(entry,source=database){
 const printOptions={compactStatuses:true};
 const c={...entry.game,name:entry.name,rarity:entry.rarity,image:entry.game.artFallback||entry.art,flavor:entry.flavor,characterTags:entry.character_tags||[]};
 if(c.type==='character')Object.assign(c,{hp:entry.stats.hp,atk:entry.stats.attack,def:entry.stats.defense||0,int:entry.stats.intelligence||0});
 else if(['location','district'].includes(c.type))Object.assign(c,{hp:entry.stats.hp,def:entry.stats.defense||0,dp:entry.stats.dp||0});
 if(c.type==='character')c.identity=identityFor({...entry,type:c.type});
 c.abilities=[...(c.abilities||[]),...linkedReactions(entry.game,source.cards)];
 c.rules=c.abilities.filter(ability=>!ability.elementReaction).map(ability=>({tag:ability.trigger==='while-active'?'Aura':triggerLabel(ability.trigger),text:abilitySequenceText(ability,printOptions),abilityId:ability.id}));
 const rule=(tag,text)=>c.rules.push({tag,text});
 if(c.summonRequirement)rule('Summon Requirement','To play this card, discard one of your characters with '+Object.entries(c.summonRequirement.filter.minStats).map(([stat,value])=>value+' or more '+stat.toUpperCase()).join(' and ')+'.');
 if(c.type==='character'){
  if(c.canBlockResting&&!c.restBlock)rule('While Resting','Can block while resting.');
  if(c.restDP&&!c.restBlock)rule('While Resting','+'+c.restDP+' DP while resting.');
  if(c.restBlock)rule('While Resting',(c.canBlockResting?'Can block while resting. ':'')+'On its first block each opposing turn, reduce damage by '+c.restBlock+'.'+(c.restDP?' Gain +'+c.restDP+' DP.':'')+(c.allyBlockDraw?' When an ally blocks, you may spend 1 [Light] mana to draw a card.':''));
  if(c.summonDraw)rule('On Summon','Draw '+c.summonDraw+' card'+(c.summonDraw===1?'':'s')+'.');
  if(c.attackMana||c.onHit?.length)rule('On Attack',attackText({...c,bonus:0,affinity:'',subElement:''},'',printOptions).replace(/^Deal ATK\.\s*/,''));
  if(c.onAttackHeal)rule('On Attack','Restore '+c.onAttackHeal+' HP to self after declaring an attack.');
  if(c.guard)rule('Guard','Take '+c.guard+' less damage while defending.');
  if(c.affinityAttack)rule('Territory','Gain +'+c.affinityAttack+' ATK while you control an active ['+c.affinity+'] location.');
  for(const attack of c.attacks||[])c.rules.push({tag:'Attack',text:attackText(attack,c.affinity,printOptions),abilityId:'@printed-'+attack.id});
  for(const protection of c.protections||[])rule('Passive Effect','Your allied '+(Object.values(database.cards).find(entry=>entry.game?.id===protection.target.id)?.name||'character')+' with '+Object.entries(protection.target.minStats||{}).map(([stat,value])=>value+' or more '+stat.toUpperCase()).join(' and ')+' takes '+protection.amount+' less damage from all sources.');
  if(c.passive==='heal')rule('Turn Start','Restore 1 HP to self.');
 }else if(c.type==='location'){
  const production=manaCostParts(c.production);
  if(production.length)rule('Territory','Produces '+production.join(' + ')+' per turn.');
  if(c.turnHeal)rule('Turn Start','Restore '+c.turnHeal+' HP to your leader.');
  if(c.intAura)rule('Aura','Your characters gain +'+c.intAura+' INT.');
  if(c.matchAttack)rule('Aura','Your ['+c.affinity+'] characters gain +'+c.matchAttack+' ATK.');
  if(c.summonDraw)rule('On Play','Draw '+c.summonDraw+' card'+(c.summonDraw===1?'':'s')+'.');
  if(c.turnMana)rule('Turn Start','While active, produce '+c.turnMana+' additional [Colorless] mana.');
  if(c.guardAura)rule('Aura','Your characters gain +'+c.guardAura+' DEF.');
  for(const attack of c.attacks||[])c.rules.push({tag:'Attack',text:attackText(attack,c.affinity,{...printOptions,printsRest:true}),abilityId:'@printed-'+attack.id});
 }else if(c.type==='skill'&&c.spellMode){
  if(c.sageAura)rule('Shared Aura',(c.sageAura.affinity?(c.sageAura.amount>=0?'+':'')+c.sageAura.amount+' ['+c.sageAura.affinity+'] attack damage for both sides.':'')+Object.entries(c.sageAura.stats||{}).map(([k,v])=>(v>=0?'+':'')+v+' '+k.toUpperCase()+' for all characters.').join(' '));
 }else if(c.type==='skill'){
  if(c.awakening)rule('Awakening',awakeningText(c));
  if(!c.noAttack)rule('Attack',attackText(c,c.affinity,printOptions));
  if(c.pierceInt)rule('INT Check','With INT '+c.pierceInt+' or higher, ignore the recipient’s DEF.');if(c.attackHeal)rule('After Attack','Restore '+c.attackHeal+' HP to the attacking character.');
  for(const attack of c.attacks||[])c.rules.push({tag:'Attack',text:attackText(attack,c.affinity,printOptions),abilityId:'@printed-'+attack.id});
 }else if(c.type==='equipment'){
  const bonuses=Object.entries({ATK:c.atk,DEF:c.def,INT:c.int}).filter(([,v])=>v).map(([k,v])=>'+'+v+' '+k).join(', ');
  if(bonuses)rule('Equipped',bonuses+'.');
  if(c.onEquipShield)rule('On Equip','Gain '+c.onEquipShield+' Shield until your next turn.');
  if(c.attackMana||c.onHit?.length)rule('On Attack',attackText({...c,bonus:0,affinity:'',subElement:''},'',printOptions).replace(/^Deal ATK\.\s*/,''));
  if(c.lowHpGuard)rule('Passive Effect','At '+c.lowHpGuard.hp+' HP or less, the wearer takes '+c.lowHpGuard.amount+' less damage.');
  if(c.onEquipHeal)rule('On Equip','Heal the wearer '+c.onEquipHeal+' HP.');
  for(const attack of c.attacks||[])c.rules.push({tag:'Attack',text:attackText(attack,c.affinity,printOptions),abilityId:'@printed-'+attack.id});
 }else if(c.type==='district'){
  const production=manaCostParts(c.production),bonuses=Object.entries(c.governingStats||{}).map(([stat,value])=>'+'+value+' '+stat.toUpperCase());
  const governing=[production.length?'Produces '+production.join(' + ')+' per turn.':'',bonuses.length?'Your characters gain '+bonuses.join(', ')+'.':''].filter(Boolean);
  if(governing.length)rule('Governing Effect',governing.join(' '));
 }
 c.text=c.rules.map(r=>r.tag+': '+r.text).join('\n');
 let spellHeadingShown=false;
 c.print={...entry,additional:printedParagraphs(entry).map(row=>{
  let text=(row.text||'').replace(/ ?<span class="tcg-linked-reaction">[^<]*<\/span>/g,'');if(c.spellMode&&!row.generated&&/\b(Mage|Sage)\b/i.test(text))spellHeadingShown=true;if(c.awakening&&row.generated&&row.ruleTag==='Attach')row={...row,ruleTag:'Awakening',ruleTags:(row.ruleTags||[]).filter(tag=>tag!=='Awakening'&&tag!=='Attach')};
  if(row.generated){
   const ids=[row.abilityId,...(row.abilityIds||[])].filter(Boolean);
   const rules=ids.length?ids.map(id=>c.rules.find(r=>r.abilityId===id)).filter(Boolean):c.rules.filter(r=>r.tag===row.ruleTag).slice(row.ruleIndex||0,(row.ruleIndex||0)+1);
   for(const rule of c.rules)if(row.ruleTags?.includes(rule.tag)&&!rules.includes(rule)&&!rule.abilityId)rules.push(rule);
   if(rules.length)text=rules.map((rule,index)=>{
    if(c.spellMode){
     const heading=spellHeadingShown?'':ruleHeading(c.spellMode==='mage'?'Mage':'Sage');
     spellHeadingShown=true;
     return heading+rule.text;
    }
    if(row.compact){
     const boxed=index===0&&rule.tag===row.compact;
     const heading=boxed?ruleHeading(rule.tag,rule.text):rule.tag===row.compact?'':inlineRuleHeading(rule.tag,rule.text);
     return heading+rule.text;
    }
    return ruleHeading(rule.tag,rule.text)+rule.text;
   }).join(' ');
  }
  const tags=(row.reactionIds||[]).map(id=>c.abilities.find(a=>a.id===id)?.elementReaction).filter(Boolean).map(r=>'['+reactionName(r)+']');
  for(const tag of new Set(tags))if(!text.toLowerCase().includes(tag.toLowerCase()))text+='<span class="tcg-linked-reaction">'+(text?' ':'')+tag+'</span>';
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
 const next=Object.fromEntries(Object.values(source.cards).filter(c=>c.game).sort(compareCards).map(entry=>{const c=normalizeCard(entry,source);return [c.id,c];}));
 for(const key of Object.keys(catalog))delete catalog[key];Object.assign(catalog,next);
 cards.splice(0,cards.length,...Object.values(catalog).filter(c=>c.type!=='district'));districts.splice(0,districts.length,...Object.values(catalog).filter(c=>c.type==='district'));
 deckPresets.splice(0,deckPresets.length,...structuredClone(source.decks||[]));
 for(const key of Object.keys(database))if(!(key in source))delete database[key];Object.assign(database,structuredClone({...source,decks:undefined}));database.decks=deckPresets;
}
export function defaultDeck(leader=''){const template=deckPresets.find(d=>d.leader===leader)||deckPresets.find(d=>d.deck.includes(leader))||deckPresets[0],deck=[...template.deck];if(leader&&catalog[leader]?.type==='character'&&!deck.includes(leader)){deck.pop();deck.push(leader);}return deck;}

export const minionDefinition={id:'body-minion',name:'Construct',type:'character',affinity:'shadow',hp:3,atk:0,def:1,int:0,rarity:'C',cost:{},minion:true,abilities:[],rules:[{tag:'Construct',text:'A facedown construct. Its original card has no active abilities. When defeated, reveal and discard that card.'}],attacks:[{id:'minion-strike',name:'Construct Strike',bonus:1}]};
