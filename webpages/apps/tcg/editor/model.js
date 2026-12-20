import {reactionError,reactionSource} from '../shared/element-reactions.js';
import {validateEffectCustomization} from '../shared/effect-customization.js';
import {builtinStatuses,configureStatuses} from '../shared/status-codex.js';
import {additionalCostError} from '../shared/additional-costs.js';
import {constructError} from '../shared/constructs.js';
import {advancedElementError} from '../shared/advanced-elements.js';
import {attackDefinitionError} from '../shared/attack-patterns.js';
import {spellDefinitionError} from '../shared/spells.js';
import {statusIds} from '../shared/status-codex.js';
import {elementEffectTypes} from '../shared/element-effects.js';
import {removalError} from '../shared/status-removal.js';
import {triggerFilterError} from '../shared/trigger-filters.js';
import {effectDiagnostics} from './validation.js';
import {ruleHeading} from '../shared/abilities.js';
import {manaElements} from '../shared/mana-identity.js';
import {normalizeCard,printedParagraphs} from '../shared/cards.js';
import {effectOptions,triggerOptions} from '../shared/rules.js';
import {elements} from '../shared/elements.js';
export const types=['character','district','location','skill','equipment'];
export const cardRuleTags={awakening:'Awakening',subElement:'Attack',overcharge:'Attack',resonance:'Attack',canBlockResting:'While Resting',production:'Territory',governingStats:'Governing Effect',restBlock:'While Resting',restDP:'While Resting',allyBlockDraw:'While Resting',summonRequirement:'Summon Requirement',protections:'Passive Effect',lowHpGuard:'Passive Effect',guard:'Guard',affinityAttack:'Territory',intAura:'Aura',guardAura:'Aura',matchAttack:'Aura',onEquipHeal:'On Equip',onEquipShield:'On Equip',onAttackHeal:'On Attack',attackMana:'On Attack',onHit:'On Attack',turnMana:'Turn Start',turnHeal:'Turn Start',passive:'Turn Start',summonDraw:'On Summon',atk:'Equipped',def:'Equipped',int:'Equipped',bonus:'Attack',maxTargets:'Attack',pierceDefense:'Attack',pierceInt:'INT Check',attackHeal:'After Attack'};
export const ruleTagFor=(entry,key)=>key==='production'&&entry.game.type==='district'?'Governing Effect':key==='summonDraw'&&entry.game.type==='location'?'On Play':key==='onHit'&&entry.game.type==='skill'?'Attack':cardRuleTags[key];
const heading=ruleHeading;
export const links=row=>[...new Set([row.abilityId,...(row.abilityIds||[])].filter(Boolean))];
export function setLinks(row,ids){delete row.abilityId;delete row.abilityIds;if(ids.length===1)row.abilityId=ids[0];else if(ids.length)row.abilityIds=ids;}
// Move only the paragraph reference, never duplicate or recreate game mechanics.
export function moveParagraphEffect(entry,fromIndex,destination,id){
 const rows=entry.additional,source=rows[fromIndex],reaction=id.startsWith('reaction:'),ref=reaction?id.slice(9):id;
 const refs=row=>reaction?row.reactionIds||[]:links(row);
 if(!source||!refs(source).includes(ref))throw Error('This effect is no longer in that paragraph.');
 if(destination!=='new'&&(!Number.isInteger(destination)||!rows[destination]))throw Error('Choose an existing paragraph.');
 if(destination===fromIndex)return fromIndex;
 let target;
 if(destination==='new'){
  target={text:'',generated:!reaction};
  const splash=rows.findIndex(row=>/class=["'][^"']*\bflavor\b/.test(row.text||''));
  rows.splice(splash<0?rows.length:splash,0,target);
 }else target=rows[destination];
 if(reaction){source.reactionIds=refs(source).filter(value=>value!==ref);if(!source.reactionIds.length)delete source.reactionIds;target.reactionIds=[...new Set([...refs(target),ref])];}
 else{
  setLinks(source,links(source).filter(value=>value!==ref));setLinks(target,[...new Set([...links(target),ref])]);
  // Empty generated rows must not retain a stale rendered copy or implicit heading link.
  if(source.generated){source.text='';if(!links(source).length){delete source.ruleTag;delete source.ruleIndex;if(source.cardFields?.length)source.ruleTags=[...new Set([...(source.ruleTags||[]),...source.cardFields.map(key=>ruleTagFor(entry,key)).filter(Boolean)])];}}
  if(!String(target.text||'').replace(/<[^>]*>|&nbsp;/g,'').trim())target.generated=true;
 }
 return rows.indexOf(target);
}
export function synchronize(entry,db){
 entry.additional=printedParagraphs(entry);
 const rendered=normalizeCard(entry,db).print.additional||[];for(const [index,row]of (entry.additional||[]).entries())if(row.generated)row.text=rendered[index]?.text||row.text;
 return entry;
}
// Compact only generated rows; authored wording and explicit custom layouts stay intact.
export function compactRestSections(entry){
 const abilities=(entry.game.abilities||[]).filter(a=>a.exhaust),ids=new Set(abilities.map(a=>a.id));
 if(!ids.has('channel'))return entry;
 const rows=entry.additional||[],rest=rows.filter(row=>row.generated&&(links(row).some(id=>ids.has(id))||row.ruleTag==='While Resting'||row.ruleTags?.includes('While Resting')));
 if(!rest.length)return entry;
 const merged={text:'',generated:true},abilityIds=[...new Set(rest.flatMap(links))];setLinks(merged,abilityIds);
 const tags=[...new Set(rest.flatMap(row=>[...(row.ruleTags||[]),...(row.ruleTag?[row.ruleTag]:[])]))].filter(tag=>tag==='While Resting');if(tags.length)merged.ruleTags=tags;
 const fields=[...new Set(rest.flatMap(row=>row.cardFields||[]))];if(fields.length)merged.cardFields=fields;
 const remaining=rows.filter(row=>!rest.includes(row)),flavor=remaining.findIndex(row=>/class=["']flavor/.test(row.text||''));remaining.splice(flavor<0?remaining.length:flavor,0,merged);entry.additional=remaining;return entry;
}
export function prepareDatabase(source){
 const db=structuredClone(source);
 for(const entry of Object.values(db.cards)){
  if(!entry.additional||!entry.game.useAuthoredRules){const counts={};entry.additional=normalizeCard(entry).rules.map(rule=>{const index=counts[rule.tag]||0;counts[rule.tag]=index+1;return {text:heading(rule.tag,rule.text)+rule.text,style:{paddingTop:5},...(rule.abilityId?{abilityId:rule.abilityId}:{}),generated:true,ruleTag:rule.tag,ruleIndex:index};});if(entry.flavor)entry.additional.push({text:'<span class="flavor">'+entry.flavor+'</span>',style:{paddingTop:5}});}
  entry.game.useAuthoredRules=true;entry.game.abilities??=[];entry.additional=printedParagraphs(entry);
  for(const row of entry.additional){if(row.cardFields)continue;const plain=row.text.replace(/<[^>]*>/g,'');let tag=row.ruleTag;if(!tag&&!links(row).length){if(/resting.*block/i.test(plain))tag='While Resting';else if(/Summon Requirement/.test(plain))tag='Summon Requirement';else if(/reduce all damage/.test(plain))tag='Passive Effect';}const fields=Object.keys(cardRuleTags).filter(key=>Object.hasOwn(entry.game,key)&&ruleTagFor(entry,key)===tag);if(fields.length)row.cardFields=fields;}
 }
 return db;
}
export function newCard(db,type,templateId){
 if(!types.includes(type))throw Error('Choose a card type.');
 const template=db.cards[templateId]||Object.values(db.cards).find(c=>c.game.type===type);if(!template)throw Error('Choose a template.');
 let n=Math.max(0,...Object.keys(db.cards).filter(k=>/^\d+$/.test(k)).map(Number),...Object.values(db.cards).map(c=>Number.parseInt(c.card_number,10)||0))+1;while(db.cards[String(n).padStart(3,'0')])n++;
 const id=String(n).padStart(3,'0'),entry=structuredClone(template),name='New '+type[0].toUpperCase()+type.slice(1);entry.id=id;entry.card_number=id+' S1';entry.name=name;entry.art='';delete entry.role;delete entry.flavor;entry.game.id='new-'+type+'-'+id;delete entry.game.artFallback;entry.category=type[0].toUpperCase()+type.slice(1);entry.game.type=type;entry.sample=true;
 db.cards[id]=entry;return id;
}
export function validateDatabase(db){
 validateEffectCustomization(db,builtinStatuses);configureStatuses(db.statusDefinitions);
 if(!db?.cards||typeof db.cards!=='object'||Array.isArray(db.cards))throw Error('This file has no card library.');const gameIds=new Set();
 for(const [key,c]of Object.entries(db.cards)){
  if(!c.name?.trim()||!c.game?.id||!types.includes(c.game.type))throw Error('Card '+key+': name, game ID and type are required.');
  if(gameIds.has(c.game.id))throw Error('Duplicate game ID: '+c.game.id);gameIds.add(c.game.id);
  if(c.identity&&['species','affiliations'].some(key=>!Array.isArray(c.identity[key])||c.identity[key].some(value=>typeof value!=='string'||!value.trim()||value.length>80)))throw Error(c.name+': species and affiliations must be lists of names up to 80 characters.');
  if(!c.stats||!Array.isArray(c.additional))throw Error(c.name+': stats and paragraphs are required.');
  const finite=(obj)=>{for(const value of Object.values(obj||{})){if(typeof value==='number'&&!Number.isFinite(value))throw Error(c.name+': values must be finite.');if(value&&typeof value==='object')finite(value);}};finite(c);
  for(const [element,value] of Object.entries(c.game.cost||{}))if(!manaElements.includes(element)||!Number.isInteger(value)||value<0)throw Error(c.name+': mana costs must be nonnegative whole numbers.');
  for(const value of Object.values(c.stats))if(!Number.isInteger(value)||value<0)throw Error(c.name+': printed stats must be nonnegative whole numbers.');
  const advancedError=advancedElementError(c.game);if(advancedError)throw Error(c.name+': '+advancedError);if(c.game.awakening&&!Object.values(db.cards).some(e=>e.game?.id===c.game.awakening.characterId&&e.game.type==='character'))throw Error(c.name+': awakening character does not exist.');const spellError=spellDefinitionError(c.game);if(spellError)throw Error(c.name+': '+spellError);if(c.game.type==='skill'&&!c.game.spellMode){const error=attackDefinitionError(c.game);if(error)throw Error(c.name+': '+error);}
  const issue=effectDiagnostics(c).find(i=>i.level==='error');if(issue)throw Error(c.name+': '+issue.message);
  const ids=new Set();for(const a of c.game.abilities||[]){const reactionIssue=reactionError(a);if(reactionIssue)throw Error(c.name+': '+reactionIssue);const costError=additionalCostError(a);if(costError)throw Error(c.name+': '+costError);const filterError=triggerFilterError(a);if(filterError)throw Error(c.name+': '+filterError);if(!a.id||ids.has(a.id))throw Error(c.name+': ability IDs must be unique.');ids.add(a.id);if(a.discardCost&&(!Number.isInteger(a.discardCost.amount)||a.discardCost.amount<1||a.discardCost.amount>5))throw Error(c.name+': discard costs require one to five cards.');if(!triggerOptions.includes(a.trigger)||!a.effects?.length||a.effects.some(e=>!effectOptions.includes(e.type)))throw Error(c.name+': choose a supported trigger and effect.');if((a.trigger==='while-active')!==a.effects.every(e=>e.type==='stat-aura'))throw Error(c.name+': "While this card is in play" abilities use Stat Aura steps, and Stat Aura steps need that trigger.');if(a.resting!==undefined&&!['only','never'].includes(a.resting))throw Error(c.name+': choose when the ability works while resting.');for(const e of a.effects)validateEffect(e,c.name);}
  const reactionIds=new Set((c.game.abilities||[]).filter(a=>a.elementReaction).map(a=>a.id)),reactionSources=new Set();
  if(c.game.reactionLinks!==undefined&&!Array.isArray(c.game.reactionLinks))throw Error(c.name+': invalid shared reaction links.');
  for(const link of c.game.reactionLinks||[]){
   if(!link?.id||ids.has(link.id)||link.cardId===key||!reactionSource(db.cards,link))throw Error(c.name+': a shared reaction is missing or has an invalid link.');
   const source=JSON.stringify([link.cardId,link.abilityId]);
   if(reactionSources.has(source))throw Error(c.name+': a shared reaction may only be linked once.');
   reactionSources.add(source);reactionIds.add(link.id);ids.add(link.id);
  }
  for(const row of c.additional)for(const id of row.reactionIds||[])if(!reactionIds.has(id))throw Error(c.name+': a paragraph references a missing reaction ('+id+').');
  for(const a of c.game.attacks||[]){const error=attackDefinitionError(a);if(error)throw Error(c.name+': '+error);if(!a.id||ids.has('@printed-'+a.id))throw Error(c.name+': attack IDs must be unique.');ids.add('@printed-'+a.id);}
  for(const row of c.additional)for(const id of links(row))if(!ids.has(id))throw Error(c.name+': a paragraph references a missing mechanic ('+id+').');
  if((c.game.type==='skill'||c.game.type==='equipment')&&!c.game.cost)c.game.cost={};
 }
 for(const deck of db.decks||[])if(!gameIds.has(deck.leader)||!gameIds.has(deck.district)||deck.deck.some(id=>!gameIds.has(id)))throw Error('A preset deck references a missing game ID.');
 return true;
}
function validateEffect(e,name){
 const invalid=message=>{throw Error(name+': '+message);},amount=e.amount;
 if(e.label!==undefined&&(typeof e.label!=='string'||e.label.length>40))invalid('use a short effect label.');
 if(e.type==='damage'&&e.affinity&&!manaElements.includes(e.affinity))invalid('choose a supported damage element.');
 if(e.target&&!['character','self','ally','self-or-ally','self-and-ally','all-allies','leader','district','enemy-character','enemy','all-enemies','all-locations','all-enemy-locations','all-field','event-target'].includes(e.target))invalid('choose a supported target for this step.');
 if(['heal','draw','shield',...elementEffectTypes,'damage','discard','mill','summon-minions','reduce-damage'].includes(e.type)&&!(typeof amount==='object'&&amount||Number.isInteger(amount)&&amount>=0))invalid('choose a nonnegative whole amount or formula.');
 if(e.type==='buff'&&(!e.stats||!Object.keys(e.stats).length))invalid('a stat buff needs at least one stat.');
 if(e.type==='buff'&&typeof e.stats.hp==='number'&&e.stats.hp<0)invalid('temporary HP additions cannot be negative.');
 if(e.type==='mana'&&(!e.amounts||!Object.keys(e.amounts).length))invalid('choose at least one mana amount.');
 if(e.type==='status'&&(!statusIds.includes(e.id)||e.turns!==undefined&&(!Number.isInteger(e.turns)||e.turns<1)))invalid('choose a supported status and a positive turn duration.');
 if(e.type==='remove-status'&&removalError(e))invalid(removalError(e).replace(/^./,c=>c.toLowerCase()));
 if(elementEffectTypes.includes(e.type)&&!elements.includes(e.affinity))invalid('choose an element for the damage bonus.');
 if(e.type==='attach'&&e.zone&&!['hand','armory','hand-or-armory'].includes(e.zone))invalid('choose Hand, Armory or Hand or Armory for attachments.');
 if(e.type==='attach'&&(!e.cardTypes?.length||e.cardTypes.some(type=>!['skill','weapon','artifact'].includes(type))))invalid('choose eligible attachment types.');
 if(e.type==='discard'&&e.owner!=='opponent'&&(e.amount!==1||e.random))invalid('your chosen discard must be one card.');
 if(e.type==='discard'&&e.owner==='opponent'&&!e.random)invalid('opponent discards must be random.');
 if(e.type==='summon-minions'){const error=constructError(e);if(error)invalid(error);for(const ability of e.abilities||[])for(const nested of ability.effects||[])validateEffect(nested,name);}
 if(e.type==='summon-minions'&&(!Number.isInteger(e.hp)||e.hp<1||e.hp>99||!Number.isInteger(e.def)||e.def<0||e.def>99||!Number.isInteger(e.atk)||e.atk<0||e.atk>99))invalid('minions need 1–99 HP and 0–99 ATK / DEF.');
 if(e.type==='mana-drain'&&(!e.amounts||!Object.entries(e.amounts).length||Object.entries(e.amounts).some(([color,n])=>!elements.includes(color)||!Number.isFinite(n)||n<0)))invalid('choose nonnegative mana amounts.');
 if(e.type==='stat-aura'&&(!e.stats||!Object.keys(e.stats).length||Object.entries(e.stats).some(([k,v])=>!['atk','def','int'].includes(k)||!Number.isInteger(v)||Math.abs(v)>20)))invalid('a stat aura changes ATK, DEF or INT by a whole number.');
 if(e.duration&&!['turn','next-turn','permanent'].includes(e.duration)&&!(typeof e.duration==='object'&&Number.isInteger(e.duration.turns)&&e.duration.turns>0))invalid('choose a valid effect duration.');
}
// One paragraph / ability / attack per line; scalar maps stay inline.
export function compactDatabase(db){
 const lines=['{','  "default_card":'+JSON.stringify(db.default_card)+',','  "cards":{'],entries=Object.entries(db.cards);
 entries.forEach(([id,c],i)=>{
  const {additional:unused,game,...metadata}=c,additional=printedParagraphs(c);
  lines.push('    '+JSON.stringify(id)+':'+JSON.stringify(metadata).slice(0,-1)+',','      "additional":[');
  additional.forEach((row,n)=>{const saved={...row};if(saved.generated){saved.text='';delete saved.style;if(links(saved).length){delete saved.ruleTag;delete saved.ruleIndex;}else if(!saved.ruleIndex)delete saved.ruleIndex;}lines.push('        '+JSON.stringify(saved)+(n<additional.length-1?',':''));});
  lines.push('      ],');
  const arrays=Object.entries(game).filter(([key,value])=>['abilities','attacks','protections'].includes(key)&&Array.isArray(value)&&value.length),base=Object.fromEntries(Object.entries(game).filter(([key])=>!arrays.some(([k])=>k===key)));
  if(!arrays.length)lines.push('      "game":'+JSON.stringify(game));
  else{lines.push('      "game":'+JSON.stringify(base).slice(0,-1)+',');arrays.forEach(([key,list],n)=>{lines.push('        '+JSON.stringify(key)+':[',...list.map((item,z)=>'          '+JSON.stringify(item)+(z<list.length-1?',':'')),'        ]'+(n<arrays.length-1?',':''));});lines.push('      }');}
  lines.push('    }'+(i<entries.length-1?',':''));
 });
 const other=Object.entries(db).filter(([key,value])=>!['cards','default_card'].includes(key)&&value!==undefined);lines.push('  }'+(other.length?',':''));other.forEach(([key,value],i)=>lines.push('  '+JSON.stringify(key)+':'+JSON.stringify(value)+(i<other.length-1?',':'')));lines.push('}');return lines.join('\n')+'\n';
}
export {effectTemplate} from '../shared/effects.js';

// Keep identity, artwork and authored prose when changing how a Skill is played.
export function setSkillMode(entry,mode){
 if(entry.game.type!=='skill'||!['','mage','sage'].includes(mode))throw Error('Choose a Skill mode.');
 const game=entry.game;
 const preserveReactions=row=>row.reactionIds?.length?[{text:'',reactionIds:row.reactionIds}]:[];
 entry.additional=entry.additional.flatMap(row=>row.generated&&['Attach','Attack','INT Check','After Attack','Mage','Sage','Shared Aura'].includes(row.ruleTag)?preserveReactions(row):[row]);
 if(!mode){delete game.spellMode;delete game.sageAura;entry.subtype='';game.bonus??=1;entry.additional.push({text:'',generated:true,ruleTag:'Attack'});return;}
 game.spellMode=mode;entry.subtype='<span class="box">'+(mode==='mage'?'Mage':'Sage')+'</span>';
 for(const key of ['awakening','overcharge','resonance','subElement','bonus','maxTargets','damageFormula','scaling','pattern','crit','ignoreDefense','onHit','pierceInt','pierceDefense'])delete game[key];
 const spellAbilities=(game.abilities||[]).filter(ability=>!ability.elementReaction);
 for(const ability of spellAbilities){ability.trigger='on-play';ability.limit='summon';ability.cost={};}
 if(mode==='mage'){
  delete game.sageAura;
  if(!spellAbilities.length){const ability={id:'resolve',trigger:'on-play',target:'self',limit:'summon',effects:[{type:'draw',amount:1}]};(game.abilities??=[]).push(ability);spellAbilities.push(ability);}
 }else{game.sageAura??={affinity:game.affinity||'light',amount:1};entry.additional.push({text:'',generated:true,ruleTag:'Shared Aura'});}
 entry.additional=entry.additional.flatMap(row=>row.generated&&(row.abilityId||row.abilityIds||row.ruleTag==='Shared Aura')?preserveReactions(row):[row]);
 entry.additional.unshift({text:'',generated:true,...(mode==='sage'&&game.sageAura?{ruleTags:['Shared Aura']}:{}),abilityIds:spellAbilities.map(a=>a.id)});
}
