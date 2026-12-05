import {manaElements} from '../shared/mana-identity.js';
import {normalizeCard} from '../shared/cards.js';
import {effectOptions,triggerOptions} from '../shared/rules.js';
export const types=['character','district','location','skill','equipment'];
export const cardRuleTags={production:'Territory',governingStats:'Governing Effect',restBlock:'While Resting',restDP:'While Resting',allyBlockDraw:'While Resting',summonRequirement:'Summon Requirement',protections:'Passive Effect',lowHpGuard:'Passive Effect',guard:'Guard',affinityAttack:'Territory',intAura:'Aura',guardAura:'Aura',matchAttack:'Aura',onEquipHeal:'On Equip',onEquipShield:'On Equip',onAttackHeal:'On Attack',attackMana:'On Attack',onHit:'On Attack',turnMana:'Turn Start',turnHeal:'Turn Start',passive:'Turn Start',summonDraw:'On Summon',atk:'Equipped',def:'Equipped',int:'Equipped',bonus:'Attack',maxTargets:'Attack',pierceDefense:'Attack',pierceInt:'INT Check',attackHeal:'After Attack'};
export const ruleTagFor=(entry,key)=>key==='production'&&entry.game.type==='district'?'Governing Effect':key==='summonDraw'&&entry.game.type==='location'?'On Play':key==='onHit'&&entry.game.type==='skill'?'Attack':cardRuleTags[key];
const heading=tag=>'<b class="box box1">'+tag+'</b> ';
export const links=row=>[...new Set([row.abilityId,...(row.abilityIds||[])].filter(Boolean))];
export function setLinks(row,ids){delete row.abilityId;delete row.abilityIds;if(ids.length===1)row.abilityId=ids[0];else if(ids.length)row.abilityIds=ids;}
export function synchronize(entry){
 const rendered=normalizeCard(entry).print.additional||[];for(const [index,row]of (entry.additional||[]).entries())if(row.generated)row.text=rendered[index]?.text||row.text;
 return entry;
}
export function prepareDatabase(source){
 const db=structuredClone(source);
 for(const entry of Object.values(db.cards)){
  if(!entry.additional||!entry.game.useAuthoredRules){const counts={};entry.additional=normalizeCard(entry).rules.map(rule=>{const index=counts[rule.tag]||0;counts[rule.tag]=index+1;return {text:heading(rule.tag)+rule.text,style:{paddingTop:5},...(rule.abilityId?{abilityId:rule.abilityId}:{}),generated:true,ruleTag:rule.tag,ruleIndex:index};});if(entry.flavor)entry.additional.push({text:'<span class="flavor">'+entry.flavor+'</span>',style:{paddingTop:5}});}
  entry.game.useAuthoredRules=true;entry.game.abilities??=[];
  for(const row of entry.additional){if(row.cardFields)continue;const plain=row.text.replace(/<[^>]*>/g,'');let tag=row.ruleTag;if(!tag&&!links(row).length){if(/resting.*block/i.test(plain))tag='While Resting';else if(/Summon Requirement/.test(plain))tag='Summon Requirement';else if(/reduce all damage/.test(plain))tag='Passive Effect';}const fields=Object.keys(cardRuleTags).filter(key=>Object.hasOwn(entry.game,key)&&ruleTagFor(entry,key)===tag);if(fields.length)row.cardFields=fields;}
 }
 return db;
}
export function newCard(db,type,templateId){
 if(!types.includes(type))throw Error('Choose a card type.');
 const template=db.cards[templateId]||Object.values(db.cards).find(c=>c.game.type===type);if(!template)throw Error('Choose a template.');
 let n=Math.max(0,...Object.keys(db.cards).filter(k=>/^\d+$/.test(k)).map(Number))+1;while(db.cards[String(n).padStart(3,'0')])n++;
 const id=String(n).padStart(3,'0'),entry=structuredClone(template),name='New '+type[0].toUpperCase()+type.slice(1);entry.id=id;entry.card_number=id+' S1';entry.name=name;entry.art='';delete entry.role;delete entry.flavor;entry.game.id='new-'+type+'-'+id;delete entry.game.artFallback;entry.category=type[0].toUpperCase()+type.slice(1);entry.game.type=type;entry.sample=true;
 db.cards[id]=entry;return id;
}
export function validateDatabase(db){
 if(!db?.cards||typeof db.cards!=='object'||Array.isArray(db.cards))throw Error('This file has no card library.');const gameIds=new Set();
 for(const [key,c]of Object.entries(db.cards)){
  if(!c.name?.trim()||!c.game?.id||!types.includes(c.game.type))throw Error('Card '+key+': name, game ID and type are required.');
  if(gameIds.has(c.game.id))throw Error('Duplicate game ID: '+c.game.id);gameIds.add(c.game.id);
  if(!c.stats||!Array.isArray(c.additional))throw Error(c.name+': stats and paragraphs are required.');
  const finite=(obj)=>{for(const value of Object.values(obj||{})){if(typeof value==='number'&&!Number.isFinite(value))throw Error(c.name+': values must be finite.');if(value&&typeof value==='object')finite(value);}};finite(c);
  for(const [element,value] of Object.entries(c.game.cost||{}))if(!manaElements.includes(element)||!Number.isInteger(value)||value<0)throw Error(c.name+': mana costs must be nonnegative whole numbers.');
  for(const value of Object.values(c.stats))if(!Number.isInteger(value)||value<0)throw Error(c.name+': printed stats must be nonnegative whole numbers.');
  const ids=new Set();for(const a of c.game.abilities||[]){if(!a.id||ids.has(a.id))throw Error(c.name+': ability IDs must be unique.');ids.add(a.id);if(!triggerOptions.includes(a.trigger)||!a.effects?.length||a.effects.some(e=>!effectOptions.includes(e.type)))throw Error(c.name+': choose a supported trigger and effect.');for(const e of a.effects)validateEffect(e,c.name);}
  for(const a of c.game.attacks||[]){if(!a.id||ids.has('@printed-'+a.id))throw Error(c.name+': attack IDs must be unique.');ids.add('@printed-'+a.id);}
  for(const row of c.additional)for(const id of links(row))if(!ids.has(id))throw Error(c.name+': a paragraph references a missing mechanic ('+id+').');
  if((c.game.type==='skill'||c.game.type==='equipment')&&!c.game.cost)c.game.cost={};
 }
 for(const deck of db.decks||[])if(!gameIds.has(deck.leader)||!gameIds.has(deck.district)||deck.deck.some(id=>!gameIds.has(id)))throw Error('A preset deck references a missing game ID.');
 return true;
}
function validateEffect(e,name){
 const invalid=message=>{throw Error(name+': '+message);},amount=e.amount;
 if(e.target&&!['self','leader'].includes(e.target))invalid('individual effects can override their target with self or leader.');
 if(['heal','draw','shield','element-buff','damage','discard','mill','summon-minions'].includes(e.type)&&!(typeof amount==='object'&&amount||Number.isInteger(amount)&&amount>=0))invalid('choose a nonnegative whole amount or formula.');
 if(e.type==='buff'&&(!e.stats||!Object.keys(e.stats).length))invalid('a stat buff needs at least one stat.');
 if(e.type==='buff'&&typeof e.stats.hp==='number'&&e.stats.hp<0)invalid('temporary HP additions cannot be negative.');
 if(e.type==='mana'&&(!e.amounts||!Object.keys(e.amounts).length))invalid('choose at least one mana amount.');
 if(e.type==='status'&&(!['burn','frozen','marked','charged','electrocute'].includes(e.id)||!Number.isInteger(e.turns)||e.turns<1))invalid('choose a supported status and a positive turn duration.');
 if(e.type==='element-buff'&&!['light','shadow','fire','water','wind','earth','colorless'].includes(e.affinity))invalid('choose an element for the damage bonus.');
 if(e.type==='attach'&&(!e.cardTypes?.length||e.cardTypes.some(type=>!['skill','weapon','artifact'].includes(type))))invalid('choose eligible attachment types.');
 if(e.type==='discard'&&e.owner!=='opponent'&&(e.amount!==1||e.random))invalid('your chosen discard must be one card.');
 if(e.type==='discard'&&e.owner==='opponent'&&!e.random)invalid('opponent discards must be random.');
 if(e.type==='summon-minions'&&(!Number.isInteger(e.hp)||e.hp<1||e.hp>99||!Number.isInteger(e.def)||e.def<0||e.def>99||!Number.isInteger(e.atk)||e.atk<0||e.atk>99))invalid('minions need 1–99 HP and 0–99 ATK / DEF.');
 if(e.type==='mana-drain'&&(!e.amounts||!Object.entries(e.amounts).length||Object.entries(e.amounts).some(([color,n])=>!['colorless','light','shadow','fire','water','wind','earth'].includes(color)||!Number.isFinite(n)||n<0)))invalid('choose nonnegative mana amounts.');
 if(e.duration&&!['turn','next-turn','permanent'].includes(e.duration)&&!(typeof e.duration==='object'&&Number.isInteger(e.duration.turns)&&e.duration.turns>0))invalid('choose a valid effect duration.');
}
// One paragraph / ability / attack per line; scalar maps stay inline.
export function compactDatabase(db){
 const lines=['{','  "default_card":'+JSON.stringify(db.default_card)+',','  "cards":{'],entries=Object.entries(db.cards);
 entries.forEach(([id,c],i)=>{
  const {additional,game,...metadata}=c;
  lines.push('    '+JSON.stringify(id)+':'+JSON.stringify(metadata).slice(0,-1)+',','      "additional":[');
  additional.forEach((row,n)=>{const saved={...row};if(saved.generated){saved.text='';delete saved.style;if(links(saved).length){delete saved.ruleTag;delete saved.ruleIndex;}else if(!saved.ruleIndex)delete saved.ruleIndex;}lines.push('        '+JSON.stringify(saved)+(n<additional.length-1?',':''));});
  lines.push('      ],');
  const arrays=Object.entries(game).filter(([key,value])=>['abilities','attacks','protections'].includes(key)&&Array.isArray(value)&&value.length),base=Object.fromEntries(Object.entries(game).filter(([key])=>!arrays.some(([k])=>k===key)));
  if(!arrays.length)lines.push('      "game":'+JSON.stringify(game));
  else{lines.push('      "game":'+JSON.stringify(base).slice(0,-1)+',');arrays.forEach(([key,list],n)=>{lines.push('        '+JSON.stringify(key)+':[',...list.map((item,z)=>'          '+JSON.stringify(item)+(z<list.length-1?',':'')),'        ]'+(n<arrays.length-1?',':''));});lines.push('      }');}
  lines.push('    }'+(i<entries.length-1?',':''));
 });
 const other=Object.entries(db).filter(([key])=>!['cards','default_card'].includes(key));lines.push('  }'+(other.length?',':''));other.forEach(([key,value],i)=>lines.push('  '+JSON.stringify(key)+':'+JSON.stringify(value)+(i<other.length-1?',':'')));lines.push('}');return lines.join('\n')+'\n';
}
const effectDefaults={'summon-minions':{amount:2,hp:3,def:1,atk:0},ready:{},mill:{amount:2,owner:'opponent'},'mana-drain':{amounts:{colorless:2}},'return-hand':{},'shield-break':{},mana:{amounts:{colorless:1}},buff:{stats:{atk:1},duration:'turn'},heal:{amount:2},draw:{amount:1},shield:{amount:2,duration:'next-turn'},'element-buff':{affinity:'light',amount:3,duration:'turn'},damage:{amount:2},cleanse:{},status:{id:'burn',amount:3,turns:2},search:{filter:{type:'character'},destination:'hand'},recover:{filter:{type:'skill'},destination:'hand'},discard:{owner:'self',amount:1},attach:{cardTypes:['skill','artifact']}};
export function effectTemplate(type){return {type,...structuredClone(effectDefaults[type]||{})};}
