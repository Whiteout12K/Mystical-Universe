import {reactionMatches} from '../shared/element-reactions.js';
import {nameCase} from '../shared/name-case.js';
import {attachmentOptions} from '../shared/attachment-options.js';
import {additionalCostChoices,additionalCostState,planAdditionalCosts,commitAdditionalCosts,additionalCostText} from '../shared/additional-costs.js';
import {constructError,constructDefinition} from '../shared/constructs.js';
import {attackDefinitionError} from '../shared/attack-patterns.js';
import {advancedElementError,resonanceBonus,subElements,subElementDamage} from '../shared/advanced-elements.js';
import {isSpell,isAttackSkill,skillHasAttack,refreshSageAuras,sageAttackBonus,spellDefinitionError} from '../shared/spells.js';
import {statusIds,statusCodex,hasStatus,statusAmount,statusRules,statusPrevents,statusPreventers,statusHas,statusAttackDamage,statusSpentByAttack,statusTransforms,statusAttackApplies,statusGrowth,statusKept,statusPermanent} from '../shared/status-codex.js';
import {effectText} from '../shared/effect-text.js';
import {removalError,removalMode,removable,removeStatuses} from '../shared/status-removal.js';
import {triggerFilterPasses} from '../shared/trigger-filters.js';
import {elementEffectTypes,elementModifier,elementTakenBonus,elementResistance,harmfulModifier} from '../shared/element-effects.js';
import {discardCostChoices,eligibleDiscards,validateDiscardCost,discardCostText,abilityIsPaid} from '../shared/ability-costs.js';
import {effectDefinitions} from '../shared/effects.js';
import {paymentPlan} from '../shared/mana-payment.js';
import {elements} from '../shared/elements.js';
import {canAttachSkill,skillIdentityText} from '../shared/mana-identity.js';
import {catalog,defaultDeck,minionDefinition} from '../shared/cards.js';
import {abilityText,cardAbilities,attachmentAbility,triggerLabel,manaCostParts,durationText} from '../shared/abilities.js';
import {recordLog} from './battle-log.js';
import {fieldCards,modifierStats,shieldValue,elementBonus,addModifier,expireModifiers,absorbShield,addStatus,statusLabels,matchesCard} from '../shared/modifiers.js';
export {statusLabels} from '../shared/modifiers.js';
import {automaticTriggers,conditionMet,ruleValue} from '../shared/rules.js';
const automaticToken=Symbol('trigger');
function applyStatus(g,card,effect,source){addStatus(card,effect,source);dispatch(g,'on-status-applied',{card,owner:ownerOf(g,card),statusId:effect.id});}
const ruleContext=(g,host,target=null,event=null)=>({game:g,owner:g.active,host,target,event,definition,stats});
let serial=0;
const randomSources=new WeakMap();
const minionFaces=new Map();
// Construct faces are cached by object first (cheap), then by content so copies share one face.
const minionByObject=new WeakMap();
export function definition(card){
 if(!card.minion)return card.id==='body-minion'?minionDefinition:catalog[card.id];
 const cached=minionByObject.get(card.minion);if(cached)return cached;
 const key=JSON.stringify(card.minion);if(!minionFaces.has(key)){if(minionFaces.size>=64)minionFaces.delete(minionFaces.keys().next().value);minionFaces.set(key,constructDefinition(minionDefinition,card.minion));}const face=minionFaces.get(key);minionByObject.set(card.minion,face);return face;
}
const cardType=d=>d.spellMode?d.spellMode.charAt(0).toUpperCase()+d.spellMode.slice(1):d.type.charAt(0).toUpperCase()+d.type.slice(1)+(d.subtype?' · '+d.subtype.charAt(0).toUpperCase()+d.subtype.slice(1):'');
const cardName=c=>definition(c).name+' ('+cardType(definition(c))+(c.leader?', Leader':'')+')';
const price=cost=>manaCostParts(cost).join(' + ');
const ownerOf=(g,source)=>g.players.findIndex(p=>[p.district,...p.characters,...p.locations,...(p.spells||[]),...p.ruins,...p.armory].some(c=>c===source||(c.skills||[]).includes(source)||(c.equipment||[]).includes(source)));
const sourceDetails=c=>({cardId:c.id,sourceUid:c.uid,cardType:cardType(definition(c))});
const discardCards=(player,cards)=>player.discard.push(...cards.map(card=>card.materialId||card.id));
const unit=(id,leader=false)=>({uid:'card-'+(++serial),id,hp:(id==='body-minion'?minionDefinition:catalog[id]).hp,leader,attacked:false,rested:false,blocked:false,tempAtk:0,tempHp:0,tempStats:{},summonWindow:true,abilityUses:{},skills:[],equipment:[],modifiers:[],statuses:[]});
export function validateDeck(deck,leader){
 if(!Array.isArray(deck)||deck.length!==39)return 'A deck must contain exactly 40 cards including the district: 39 selected cards (including your leader) plus 1 district.';
 const counts={};for(const id of deck){if(!Object.hasOwn(catalog,id)||catalog[id].type==='district')return 'Choose valid deck cards.';if(catalog[id].minion)return 'Constructs are created by effects and cannot be added to a deck.';if((counts[id]=(counts[id]||0)+1)>2)return 'A card can have at most two copies.';}
 if(catalog[leader]?.type!=='character'||!deck.includes(leader))return 'Your chosen leader must be a character in your deck.';
 return '';
}
const shuffle=(array,rng)=>{const a=[...array];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
export function createGame(config,rng=Math.random,{startingPlayer=0,mulligan=false}={}){
 if(![0,1].includes(startingPlayer))throw Error('Choose a starting player.');
 const players=config.map((c,i)=>{
  const deck=[...(c.deck||defaultDeck(c.leader))],error=validateDeck(deck,c.leader);if(error)throw Error(error);
  if(catalog[c.district]?.type!=='district')throw Error('Choose a district.');
  deck.splice(deck.indexOf(c.leader),1);
  const pile=shuffle(deck,rng);
  return {name:c.name?.trim()||'Player '+(i+1),leaderUid:null,district:unit(c.district),characters:[unit(c.leader,true)],locations:[],spells:[],exile:[],ruins:[],armory:[],hand:pile.splice(0,7),deck:pile,discard:[],mana:{},drawSerial:0,drawEvents:[]};
 });
 if(players.length!==2)throw Error('Two players are required.');
 for(const p of players)p.leaderUid=p.characters[0].uid;
 const game={players,active:startingPlayer,startingPlayer,phase:mulligan?'opening':'play',openingPlayer:startingPlayer,openingComplete:[false,false],turn:0,pending:null,winner:null,metrics:[{damageTaken:0,healing:0,drawn:0,attacks:0,shield:0},{damageTaken:0,healing:0,drawn:0,attacks:0,shield:0}],metricsComplete:true,log:[],triggerSerial:0,triggerEvents:[]};randomSources.set(game,rng);if(!mulligan)startTurn(game);return game;
}
// Restored UIDs must never collide with newly summoned units.
export function restoreGame(snapshot,rng=Math.random){
 const game=structuredClone(snapshot);for(const match of JSON.stringify(game).matchAll(/"card-(\d+)"/g))serial=Math.max(serial,Number(match[1]));
 const byUid=new Map();for(const p of game.players){p.spells??=[];p.exile??=[];for(const spell of p.spells)spell.spellMode=catalog[spell.id]?.spellMode;}refreshSageAuras(game,catalog);
for(const p of game.players)for(const c of [p.district,...p.characters,...p.locations,...(p.spells||[]),...p.armory,...p.ruins])for(const item of [c,...(c.skills||[]),...(c.equipment||[])])byUid.set(item.uid,item);
 for(const ticket of game.pendingReactions||[])for(const key of ['card','target'])if(ticket.event?.[key]?.uid&&byUid.has(ticket.event[key].uid))ticket.event[key]=byUid.get(ticket.event[key].uid);
 randomSources.set(game,rng);game.ruleQueue={events:[],running:false};delete game.ruleEvent;return game;
}
export function resolveOpening(g,indexes=[]){
 if(g.phase!=='opening')throw Error('Opening hands are already settled.');
 const player=g.openingPlayer,p=g.players[player];
 if(!Array.isArray(indexes)||new Set(indexes).size!==indexes.length||indexes.some(i=>!Number.isInteger(i)||i<0||i>=p.hand.length)||indexes.length>p.deck.length)throw Error('Choose valid opening cards.');
 const returned=indexes.map(i=>p.hand[i]),replacements=p.deck.splice(0,indexes.length);indexes.forEach((index,i)=>p.hand[index]=replacements[i]);
 if(indexes.length)p.deck=shuffle([...p.deck,...returned],randomSources.get(g)||Math.random);
 recordLog(g,'Opening',p.name+(indexes.length?' replaces '+indexes.length+' opening card'+(indexes.length===1?'':'s')+'.':' keeps their opening hand.'),{player});g.openingComplete[player]=true;
 if(g.openingComplete.every(Boolean)){g.phase='play';startTurn(g);}else g.openingPlayer=1-player;
}
export const dp=p=>p.locations.reduce((n,c)=>n+definition(c).dp,0)+p.characters.reduce((n,c)=>n+(c.rested?definition(c).restDP||0:0),0);
const maxHp=c=>(definition(c).hp||1)+(c.tempHp||0)+(modifierStats(c).hp||0);
const metric=(g,owner,key,amount)=>{if(!g||owner<0)return;g.metrics??=[{},{}];g.metrics[owner][key]=(g.metrics[owner][key]||0)+amount;};
const heal=(c,n,g)=>{const before=c.hp;if(before<=0)return false;c.hp=Math.min(maxHp(c),c.hp+n);if(g&&c.hp>before)metric(g,ownerOf(g,c),'healing',c.hp-before);if(g&&c.hp>before)dispatch(g,'on-heal',{card:c,owner:ownerOf(g,c),amount:c.hp-before});return c.hp>before;};
function visualEffect(g,source,trigger,visual=source,detail='',label=triggerLabel(trigger)){g.triggerEvents.push({sequence:++g.triggerSerial,sourceUid:source.uid,visualUid:visual.uid,trigger,label,detail});if(g.triggerEvents.length>32)g.triggerEvents.shift();}
function passive(g,source,trigger,visual=source,detail='',label=triggerLabel(trigger)){
 if(g.winner!==null)return;
 visualEffect(g,source,trigger,visual,detail,label);
 const player=ownerOf(g,source),owner=player<0?g.active:player;
 recordLog(g,'Ability',g.players[owner].name+"’s "+cardName(source)+' triggers '+triggerLabel(trigger)+(detail?' — '+detail:'.'),{...sourceDetails(source),player:owner,trigger,reaction:true});
}
const draw=(p,n=1,g)=>{const before=p.hand.length;while(n-->0&&p.deck.length){p.hand.push(p.deck.shift());p.drawEvents.push({sequence:++p.drawSerial,index:p.hand.length-1});if(p.drawEvents.length>16)p.drawEvents.shift();}if(g&&p.hand.length>before)metric(g,g.players.indexOf(p),'drawn',p.hand.length-before);if(g&&p.hand.length>before)dispatch(g,'on-draw',{card:p.characters.find(c=>c.leader)||p.district,owner:g.players.indexOf(p),amount:p.hand.length-before});};
function takeHand(p,index){const [id]=p.hand.splice(index,1);p.drawEvents=p.drawEvents.filter(event=>event.index!==index).map(event=>event.index>index?{...event,index:event.index-1}:event);return id;}
// A card's current ATK/DEF/INT. Pass an array as `parts` to also record where each point
// came from (the stat breakdown players see); the totals are the same either way.
export function stats(p,card,parts=null){const d=definition(card),result={atk:d.atk||0,def:d.def||0,int:d.int||0};
 const add=(k,v,source)=>{if(!v||!Object.hasOwn(result,k))return;result[k]+=v;if(parts)parts.push({stat:k,amount:v,source});};
 if(parts)for(const k of ['atk','def','int'])if(result[k])parts.push({stat:k,amount:result[k],source:'Printed'});
 for(const k of ['atk','def','int']){if(d.type==='character')for(const a of p.globalAuras||[])add(k,a.stats?.[k]||0,a.label||'Global aura');add(k,card.tempStats?.[k]||0,'Temporary change');}
 for(const s of card.statuses||[])for(const [k,ratio]of Object.entries(statusCodex[s.id]?.stats||{}))add(k,ratio*s.amount,'['+nameCase(statusCodex[s.id].name||s.id)+']');
 for(const m of card.modifiers||[])if(m.kind==='stats')for(const [k,v]of Object.entries(m.stats||{}))add(k,v,m.source||m.label||'Buff');
 for(const skill of card.skills||[])for(const k of ['atk','def','int'])add(k,definition(skill).awakening?.stats?.[k]||0,definition(skill).name+' (awakening)');
 for(const e of card.equipment||[])for(const k of ['atk','def','int'])add(k,definition(e)[k]||0,definition(e).name);
 if(d.type==='character'){add('atk',card.tempAtk||0,'Temporary change');for(const loc of p.locations){const site=definition(loc);add('int',site.intAura||0,site.name);add('def',site.guardAura||0,site.name);if(d.affinity===site.affinity)add('atk',site.matchAttack||0,site.name+' (matching element)');}if(d.affinityAttack&&p.locations.some(l=>definition(l).affinity===d.affinity))add('atk',d.affinityAttack,'Matching location');}
 if(d.type==='character'&&p.district.hp>0)for(const [stat,value]of Object.entries(definition(p.district).governingStats||{}))add(stat,value,definition(p.district).name+' (governing)');
 if(!auraDepth&&p.characters){auraDepth++;try{addAuraStats(p,card,result,add);}finally{auraDepth--;}}
 for(const key of ['atk','def','int'])result[key]=Math.max(0,result[key]);return result;
}
// Every source of a card's ATK/DEF/INT and maximum HP, for the inspect view: [{stat, amount, source}].
// The HP parts add up to the card's maximum HP (printed HP, temporary HP, effects and buffs).
export function statBreakdown(p,card){const parts=[];stats(p,card,parts);const d=definition(card);if(d.hp!==undefined||card.hp!==undefined){const hp=(stat,amount,source)=>{if(amount)parts.push({stat,amount,source});};hp('hp',d.hp||1,'Printed');hp('hp',card.tempHp||0,'Temporary HP');for(const s of card.statuses||[])hp('hp',(statusCodex[s.id]?.stats?.hp||0)*s.amount,'['+nameCase(statusCodex[s.id]?.name||s.id)+']');for(const m of card.modifiers||[])if(m.kind==='stats')hp('hp',m.stats?.hp||0,m.source||m.label||'Buff');}return parts;}
// "While in play" abilities with Stat Aura steps: always-on stat changes for matching allies.
// Filters (for example "INT 8 or more") read the card's stats before auras, so ranks never loop.
let auraDepth=0;const auraCache=new WeakMap();
function auraSteps(d){const abilities=cardAbilities(d);let cached=auraCache.get(d);if(!cached||cached.abilities!==abilities||cached.count!==abilities.length){const steps=[];for(const ability of abilities)if(ability.trigger==='while-active')for(const effect of ability.effects||[])if(effect.type==='stat-aura')steps.push({ability,effect});cached={abilities,count:abilities.length,steps};auraCache.set(d,cached);}return cached.steps;}
function auraReaches(p,host,target,card){
 if(target==='self')return card===host;if(target==='all-allies')return p.characters.includes(card);if(target==='ally')return card!==host&&p.characters.includes(card);
 if(target==='all-locations')return p.locations.includes(card);if(target==='leader')return !!card.leader&&p.characters.includes(card);if(target==='district')return card===p.district;
 if(target==='all-field')return card===p.district||p.characters.includes(card)||p.locations.includes(card);return false;
}
function addAuraStats(p,card,result,add){
 const base={...result,hp:card.hp};
 for(const {source,host} of sourceEntries(p)){
  if(!(host.hp>0)||statusPrevents(host,'triggers'))continue;
  for(const {ability,effect} of auraSteps(definition(source))){
   if(!auraReaches(p,host,effect.target||ability.target||'self',card)||!matchesCard(definition(card),effect.filter||{},base))continue;
   if(ability.condition&&!conditionMet(ability.condition,{game:{players:[p,p]},owner:0,host,target:card,event:null,definition,stats}))continue;
   for(const [stat,value]of Object.entries(effect.stats||{}))if(Number.isFinite(value))add(stat,value,definition(source).name+(ability.name?' · '+ability.name:''));
  }
 }
}
export function pay(pool,cost={},commit=true,chosen=null){
 const plan=paymentPlan(pool,cost||{},chosen);if(!plan)return false;
 if(commit){for(const key of Object.keys(pool))delete pool[key];Object.assign(pool,plan.remaining);}return true;
}
function checkWin(g){if(g.resolvingArea)return;if(g.winner!==null)return;for(let i=0;i<2;i++){const p=g.players[i],enemy=g.players[1-i],leaderDefeated=!enemy.characters.some(c=>c.uid===enemy.leaderUid&&c.hp>0),districtDefeated=enemy.district.hp<=0;if(dp(p)>=12||leaderDefeated||districtDefeated){g.winner=i;recordLog(g,'Victory',p.name+' wins'+(dp(p)>=12?' with 12 District Points!':leaderDefeated?' by defeating the opposing leader!':' by defeating the opposing district!'),{player:i});return;}}}
export function startTurn(g){if(g.winner!==null||g.phase==='opening')return;const p=g.players[g.active];g.turn++;p.mana={};expireModifiers(g.players,g.active,'start');recordLog(g,'Turn',p.name+' begins turn '+g.turn+'.');
 for(const c of fieldCards(p)){c.attacked=false;c.rested=false;}
 for(const c of [...fieldCards(p)])for(const status of [...(c.statuses||[])]){
  // Each effect's own data decides what happens at the start of its turn.
  if(c.hp<=0)break;if(!(c.statuses||[]).includes(status))continue;
  const rules=statusRules(status.id),kept=statusKept(c,status.id);
  runStatusAbilities(g,c,g.active,status,'turn-start');if(g.winner!==null)return;
  if(c.hp<=0)break;
  if(kept||statusPermanent(status))continue;
  const growth=statusGrowth(status);if(growth)status.amount=Math.min(growth.max||99,status.amount+(growth.amount||1));
  status.turns--;
  if(rules.expires==='start'){if(status.turns<=0)c.statuses=c.statuses.filter(s=>s!==status);}
  else if(status.turns<=0)status.endsThisTurn=true;
 }
 for(const source of [p.district,...p.locations,...p.ruins]){if(source===p.district&&source.hp<=0)continue;const production=definition(source).production||{};for(const [k,v]of Object.entries(production))p.mana[k]=(p.mana[k]||0)+v;if(Object.values(production).some(v=>v>0))passive(g,source,'turn-start',p.ruins.includes(source)?p.district:source,'produces '+price(production)+' mana'+(p.ruins.includes(source)?' from its retained mana source':'')+'.');}
 for(const enemy of g.players[1-g.active].characters)enemy.blocked=false;
 for(const loc of p.locations){const d=definition(loc);if(d.turnMana){p.mana.colorless=(p.mana.colorless||0)+d.turnMana;passive(g,loc,'turn-start',loc,'produces '+d.turnMana+' [Colorless] mana.');}if(d.turnHeal){const leader=p.characters.find(c=>c.leader);if(leader){const before=leader.hp;if(heal(leader,d.turnHeal,g))passive(g,loc,'turn-start',loc,'restores '+(leader.hp-before)+' HP to '+cardName(leader)+'.');}}}
 for(const c of p.characters){if(definition(c).passive==='heal'&&heal(c,1,g))passive(g,c,'turn-start',c,'restores 1 HP to self.');}
 dispatch(g,'turn-start',{card:p.characters.find(c=>c.leader)||p.district,owner:g.active});if(g.winner!==null)return;
 if(g.turn>1){const before=p.hand.length;draw(p,1,g);recordLog(g,'Draw',p.name+(p.hand.length>before?' draws 1 card.':' cannot draw: the deck is empty.'));}else recordLog(g,'Draw',p.name+' skips the opening-turn draw.');checkWin(g);
}
const ready=g=>{if(g.winner!==null)throw Error('The match has ended.');if(g.phase==='opening')throw Error('Settle both opening hands first.');if(g.pending)throw Error('Resolve the pending attack first.');};
export function play(g,index,targetUid,{sacrificeUid='',payment=null}={}){ready(g);const p=g.players[g.active],id=p.hand[index],d=catalog[id];if(!d)throw Error('Select a card from your hand.');const target=p.characters.find(c=>c.uid===targetUid);
 const advancedError=advancedElementError(d);if(advancedError)throw Error(advancedError);
 const spellError=spellDefinitionError(d);if(spellError)throw Error(spellError);
 if(d.type==='location'&&p.locationPlayedTurn===g.turn)throw Error('Play at most one Location from hand each turn.');
 if(isAttackSkill(d)&&!target)throw Error('Choose a character for this skill.');
 if(isAttackSkill(d)&&!canAttachSkill(d,definition(target)))throw Error(skillIdentityText(d));
 if(d.awakening&&(p.awakeningsUsed||[]).includes(target.id))throw Error('This character has already awakened this match.');
 const sacrifice=d.summonRequirement?summonCandidates(g,id).find(c=>c.uid===sacrificeUid):null;
 if(d.summonRequirement&&!sacrifice)throw Error('Choose a character meeting the summon requirement.');
 if(d.type!=='equipment'&&!pay(p.mana,d.cost,true,payment))throw Error('Not enough mana.');
 if(sacrifice){recordLog(g,'Summon Cost',p.name+' sacrifices '+cardName(sacrifice)+' to summon '+d.name+'.');defeatCard(g,g.active,sacrifice);}
 if(d.type==='location')p.locationPlayedTurn=g.turn;
 if(isSpell(d)&&!d.abilities?.length&&!d.sageAura)throw Error('This spell has no effects.');
 takeHand(p,index);const card=unit(id);if(isSpell(d)){card.hp=1;card.spellMode=d.spellMode;}
 if(d.type==='character')p.characters.push(card);else if(d.type==='location')p.locations.push(card);else if(isSpell(d)){p.spells??=[];p.spells.push(card);refreshSageAuras(g,catalog);}else if(d.type==='skill')target.skills.push(card);else p.armory.push(card);
 recordLog(g,cardType(d),p.name+' plays '+cardName(card)+(isAttackSkill(d)?' onto '+cardName(target):d.type==='equipment'?' into the armory':'')+(d.type==='equipment'?' for no mana':price(d.cost)?' for '+price(d.cost)+' mana':'')+'.', {...sourceDetails(card),targetUid:isAttackSkill(d)?target.uid:undefined});
 if(d.awakening){p.awakeningsUsed??=[];p.awakeningsUsed.push(target.id);passive(g,card,'awakening',target,d.awakening.characterName+' awakens.');}
 playedTriggers(g,p,card);
 checkWin(g);
}
function playedTriggers(g,p,card){const d=definition(card);dispatch(g,'on-card-play',{card,owner:g.active});if(g.winner!==null)return;
 if(d.summonDraw&&p.deck.length){const count=Math.min(d.summonDraw,p.deck.length);draw(p,d.summonDraw,g);passive(g,card,d.type==='character'?'on-summon':'on-play',card,'draws '+count+' card'+(count===1?'':'s')+'.');}
 if(d.type==='character'){
  if(p.district.hp>0)passive(g,p.district,'passive-effect');
  for(const loc of p.locations){const site=definition(loc);if(site.intAura||site.guardAura||site.matchAttack&&site.affinity===d.affinity)passive(g,loc,'passive-effect');}
  if(d.affinityAttack&&p.locations.some(loc=>definition(loc).affinity===d.affinity))passive(g,card,'passive-effect');
 }
 if(d.type==='location'){
  if(p.characters.some(c=>d.intAura||d.guardAura||d.matchAttack&&definition(c).affinity===d.affinity))passive(g,card,'passive-effect');
  for(const c of p.characters)if(definition(c).affinityAttack&&definition(c).affinity===d.affinity&&p.locations.filter(loc=>definition(loc).affinity===d.affinity).length===1)passive(g,c,'passive-effect');
 }
}
function onEquip(g,item,target){dispatch(g,'on-equip',{card:item,host:target,target,owner:g.active});if(g.winner!==null)return;const d=definition(item);if(d.onEquipHeal){const before=target.hp;if(heal(target,d.onEquipHeal,g))passive(g,item,'on-equip',target,'restores '+(target.hp-before)+' HP to '+cardName(target)+'.');}if(d.onEquipShield){addModifier(target,{kind:'shield',amount:d.onEquipShield},g.active,'next-turn');passive(g,item,'on-equip',target,'grants '+d.onEquipShield+' Shield to '+cardName(target)+'.');}}
export function equip(g,equipmentUid,targetUid,{payment=null}={}){ready(g);const p=g.players[g.active],index=p.armory.findIndex(c=>c.uid===equipmentUid),target=p.characters.find(c=>c.uid===targetUid),item=p.armory[index];if(!item||!target)throw Error('Choose equipment and a character.');
 if(target.equipment.some(c=>definition(c).subtype===definition(item).subtype))throw Error('Only one '+definition(item).subtype+' may be equipped.');
 if(!pay(p.mana,definition(item).cost,true,payment))throw Error('Not enough mana to equip.');p.armory.splice(index,1);target.equipment.push(item);recordLog(g,'Equip',p.name+' equips '+cardName(item)+' to '+cardName(target)+(price(definition(item).cost)?' for '+price(definition(item).cost)+' mana':'')+'.',{...sourceDetails(item),targetUid:target.uid});onEquip(g,item,target);
}
export function summonCandidates(g,id){const p=g.players[g.active],filter=catalog[id]?.summonRequirement?.filter;if(!filter)return [];return p.characters.filter(c=>c.hp>0&&matchesCard(definition(c),filter,stats(p,c))).sort((a,b)=>Number(a.leader)-Number(b.leader));}
function detachCard(player,target){for(const host of [player.district,...player.characters,...player.locations,...(player.spells||[])]){host.skills=(host.skills||[]).filter(c=>c!==target);host.equipment=(host.equipment||[]).filter(c=>c!==target);}player.armory=player.armory.filter(c=>c!==target);}
function defeatCard(g,owner,target){
 const p=g.players[owner],d=definition(target),sources=[...(target.skills||[]),...(target.equipment||[])];target.hp=0;
 if(d.type==='character'){
  if(!p.characters.includes(target))return;p.characters=p.characters.filter(c=>c!==target);const equipment=target.equipment.splice(0),skills=target.skills.splice(0);p.armory.push(...equipment);discardCards(p,[...skills,target]);
  recordLog(g,'Discard',cardName(target)+' goes to discard'+(skills.length?' with '+skills.map(cardName).join(', '):'')+'.'+(equipment.length?' '+equipment.map(cardName).join(', ')+' return'+(equipment.length===1?'s':'')+' to '+p.name+'’s armory.':''),{...sourceDetails(target),player:owner});
 }else if(d.type==='location'){
  if(!p.locations.includes(target))return;p.locations=p.locations.filter(c=>c!==target);p.ruins.push({id:target.id,uid:'mana-'+target.uid});discardCards(p,[target]);recordLog(g,'Discard',cardName(target)+' goes to discard; loses '+d.dp+' DP but retains '+price(d.production)+' mana production.',{...sourceDetails(target),player:owner});
 }else if(isSpell(d)){p.spells=(p.spells||[]).filter(c=>c!==target);discardCards(p,[target]);refreshSageAuras(g,catalog);
 }else if(!target.discarded){detachCard(p,target);target.discarded=true;discardCards(p,[target]);recordLog(g,'Discard',cardName(target)+' goes to discard.',{...sourceDetails(target),player:owner});}
 dispatch(g,'on-defeat',{card:target,owner,sources});
}
function protections(p,target){
 const result=[];
 for(const source of [...p.characters,...(target.equipment||[])]){
  const d=definition(source);for(const protection of d.protections||[])if(matchesCard(definition(target),protection.target,stats(p,target)))result.push({source,amount:protection.amount});
  if(d.lowHpGuard&&target.hp<=d.lowHpGuard.hp)result.push({source,amount:d.lowHpGuard.amount});
 }
 return result;
}
function damagePlan(p,target,amount,{attack=false,pierce=false,pierceDefense=0,affinity='',area=false}={}){
 if(isSpell(definition(target))||statusHas(target,'prevent-damage'))return {raw:0,guard:0,restBlock:0,protection:[],beforeShield:0,damage:0};
 const marked=attack?statusAttackDamage(target,affinity):0,raw=Math.max(0,amount-elementResistance(target,affinity)+(attack?elementTakenBonus(target,affinity):0)+marked-(attack&&!pierce&&!statusHas(target,'ignore-defense')?Math.max(0,stats(p,target).def-pierceDefense):0)),guard=attack&&!area?definition(target).guard||0:0,restBlock=attack&&!area&&target.rested&&!target.blocked?definition(target).restBlock||0:0,protection=protections(p,target),beforeShield=Math.max(0,raw-guard-restBlock-protection.reduce((n,s)=>n+s.amount,0));
 return {raw,guard,restBlock,protection,beforeShield,damage:Math.max(0,beforeShield-shieldValue(target))};
}
export function attackImpactPreview(g,target){
 if(!g.pending)return {damage:0,shieldSpent:0};
 const {pierce,pierceDefense,affinity,areaTargets}=g.pending;
 const {beforeShield,damage}=damagePlan(g.players[ownerOf(g,target)],target,incomingPower(g,target),{attack:true,pierce,pierceDefense,affinity,area:!!areaTargets});
 return {damage,shieldSpent:beforeShield-damage};
}
export const damagePreview=(g,target)=>attackImpactPreview(g,target).damage;
function dealDamage(g,owner,target,amount,options={}){
 const p=g.players[owner],plan=damagePlan(p,target,amount,options),targetStatuses=(target.statuses||[]).map(s=>s.id),inflictorUid=options.attack?g.pending?.attacker:options.sourceUid,inflictorOwner=g.players.findIndex(p=>sourceEntries(p).some(e=>e.source.uid===inflictorUid)),inflictor=inflictorOwner<0?null:sourceEntries(g.players[inflictorOwner]).find(e=>e.source.uid===inflictorUid)?.host;
 if(options.attack&&plan.guard&&plan.raw>0)passive(g,target,'on-block',target,'reduces incoming damage by '+Math.min(plan.raw,plan.guard)+'.');
 if(plan.restBlock&&plan.raw>plan.guard)passive(g,target,'while-resting',target,'reduces incoming damage by '+Math.min(plan.raw-plan.guard,plan.restBlock)+'.');
 if(plan.raw>plan.guard+plan.restBlock)for(const {source,amount}of plan.protection)passive(g,source,'passive-effect',target,'protects '+cardName(target)+' from '+amount+' damage.');
 const beforeShield=shieldValue(target),beforeHp=target.hp,hit=absorbShield(target,plan.beforeShield);target.hp=Math.max(0,target.hp-hit);if(hit)target.lastDamage={serial:g.damageSerial=(g.damageSerial||0)+1,affinity:options.affinity||'colorless',amount:hit};
 metric(g,owner,'damageTaken',beforeHp-target.hp);metric(g,owner,'shield',beforeShield-shieldValue(target));
 if(beforeShield>shieldValue(target))recordLog(g,'Shield',cardName(target)+' absorbs '+(beforeShield-shieldValue(target))+' damage with its shield.',{player:owner});
 recordLog(g,'Damage',(options.blocked?p.name+' chooses '+cardName(target)+' to receive ':cardName(target)+' receives ')+(options.label||'an effect')+': −'+hit+' damage'+(target.hp===0?' — defeated.':'.'),{...sourceDetails(target),player:owner});
 if(options.attack){
  for(const {status,bonus}of statusSpentByAttack(target,options.affinity)){if(!(target.statuses||[]).includes(status))continue;target.statuses=target.statuses.filter(s=>s!==status);recordLog(g,'Reaction','['+(statusCodex[status.id]?.name||nameCase(status.id))+'] discharges for '+(bonus<0?bonus:'+'+bonus)+' attack damage.',{player:owner,reaction:true});}
  if(hit&&target.hp>0)for(const {status,effect}of statusTransforms(target,options.affinity)){if(!(target.statuses||[]).includes(status))continue;target.statuses=target.statuses.filter(s=>s!==status);applyStatus(g,target,{id:effect.id,amount:0,turns:effect.turns||1},{id:status.sourceId,uid:status.sourceUid});recordLog(g,'Reaction',(options.affinity?'['+nameCase(options.affinity)+'] converts ':'The hit converts ')+'['+(statusCodex[status.id]?.name||nameCase(status.id))+'] into ['+statusCodex[effect.id].name+'].',{player:owner,reaction:true});}
 }
 if(!target.hp)defeatCard(g,owner,target);if(hit)dispatch(g,'on-damage',{card:target,owner,amount:hit,affinity:options.affinity||'colorless',attack:!!options.attack,statuses:targetStatuses});if(hit&&inflictor?.hp>0&&['character','location','district'].includes(definition(inflictor).type)&&inflictorOwner!==owner&&!options.noElementReaction)dispatch(g,'on-element-hit',{card:inflictor,target,owner:inflictorOwner,affinity:options.affinity,targetStatuses,amount:hit,elementHit:true});return hit;
}
// Every attack a character can use: its printed attacks, attached attack Skills,
// and attacks printed on its attached Skills and Equipment (using its own stats).
// Two mana costs added together (an attack's own cost plus Overcharge).
function combinedCost(a,b){const total={...a};for(const [k,v]of Object.entries(b||{}))total[k]=(total[k]||0)+v;return total;}
// The unit that declared the current attack: a character, or a location with its own attacks.
function attackerUnit(g,pending=g.pending){const p=g.players[g.active];return p.characters.find(c=>c.uid===pending?.attacker)||p.locations.find(c=>c.uid===pending?.attacker);}
// Enemy cards a targeted attack may pick: living non-leader characters and locations.
// Leaders and districts stay protected by blockers, so targeted attacks pick off supports.
export function targetedAttackTargets(g,attacker=null,attackDefinition=null){
 const enemy=g.players[1-g.active];
 const eligible=[...enemy.characters,...enemy.locations].filter(c=>c.hp>0&&!c.leader&&!isSpell(definition(c))&&!statusHas(c,'prevent-targeting'));
 const marked=eligible.filter(c=>statusHas(c,'must-be-hit-first'));
 return (marked.length?marked:eligible).filter(c=>conditionMet(attackDefinition?.condition,ruleContext(g,attacker,c)));
}
export function characterAttacks(c){
 if(!c)return [];const own=definition(c);
 return [...(own.attacks||[]).map(d=>({id:'card:'+d.id,d,source:c,kind:'printed'})),
  ...(c.skills||[]).filter(s=>skillHasAttack(definition(s))).map(s=>({id:s.uid,d:definition(s),source:s,kind:'skill'})),
  ...[...(c.skills||[]),...(c.equipment||[])].flatMap(item=>(definition(item).attacks||[]).map(d=>({id:'item:'+item.uid+':'+d.id,d,source:item,kind:'item'})))];
}
// The element an attack deals, as a [Tag]: its sub-element, else its own element, else the attacker's.
export function attackElement(card,attackDefinition){const sub=attackDefinition?.subElement,affinity=attackDefinition?.affinity||(card?definition(card).affinity:'');return sub&&subElements[sub]?'['+subElements[sub].name+']':affinity?'['+nameCase(affinity)+']':'';}
export function attackPower(player,character,attackDefinition){
 const d=attackDefinition,formula=d.damageFormula;let base=d.fixedDamage?0:stats(player,character).atk;if(d.scaling)base=Math.min(d.scaling.max,d.scaling.start+(character.attackUses?.[d.id]||0)*d.scaling.step);if(formula&&formula.of!=='target')base=ruleValue(formula,{game:{players:[player,player]},owner:0,host:character,definition,stats});return Math.max(0,base+(d.bonus||0)+elementBonus(character,d.affinity||definition(character).affinity)+sageAttackBonus(player,d.affinity||definition(character).affinity));
}
export function attack(g,uid,attackId='',{targetCount,overcharge=false,payment=null,targetUid='',resolveTarget=true}={}){
 ready(g);const p=g.players[g.active],c=[...p.characters,...p.locations].find(c=>c.uid===uid&&c.hp>0);
 if(!c||c.attacked||c.rested||statusPrevents(c,'attack'))throw Error('That '+(c&&definition(c).type==='location'?'location':'character')+' cannot attack again this turn.');
 const isLocation=definition(c).type==='location',option=characterAttacks(c).find(o=>o.id===attackId),skill=option?.kind==='skill'?option.source:null,printed=option&&option.kind!=='skill'?option.d:null,attackSource=option?.kind==='printed'?c:option?.source;
 if(!option)throw Error('An attached attack skill or an explicitly printed card attack is required.');
 const s=stats(p,c),d=option.d;
 const attackError=attackDefinitionError(d);if(attackError)throw Error(attackError);
 const cap=d.targeted?1:d.maxTargets||1;
 if(targetCount===undefined)targetCount=Math.min(2,cap);
 if(!Number.isInteger(targetCount)||targetCount<1||targetCount>cap&&(d.targeted||d.maxTargets))throw Error('Choose a valid target count.');
 targetCount=Math.min(cap,targetCount);
 // Targeted attacks: the attacker picks one enemy character or location, which cannot be redirected.
 const forced=d.targeted?targetedAttackTargets(g,c,d).find(t=>t.uid===targetUid):null;if(d.targeted&&!forced)throw Error('Choose an eligible enemy character or location to target.');
 if(!d.targeted&&!conditionMet(d.condition,ruleContext(g,c)))throw Error('The attack conditions are not met.');
 const elementError=advancedElementError(d);if(elementError)throw Error(elementError);
 if(typeof overcharge!=='boolean')throw Error('Choose whether to Overcharge.');
 if(overcharge&&!d.overcharge)throw Error('This attack cannot Overcharge.');
 const resonant=resonanceBonus(p,d,g.turn),extra=(overcharge?d.overcharge.bonus:0)+resonant;
 const attackCost=combinedCost(d.attackCost||{},overcharge?d.overcharge.cost:{});
 if(Object.values(attackCost).some(v=>v>0)&&!pay(p.mana,attackCost,true,payment))throw Error(overcharge&&!d.attackCost?'Not enough mana to Overcharge.':'Not enough mana for this attack.');
 const power=attackPower(p,c,d)+extra;p.elementSequence={turn:g.turn,last:d.affinity||definition(c).affinity,resonated:!!resonant||(p.elementSequence?.turn===g.turn&&!!p.elementSequence.resonated)};c.attackUses??={};c.attackUses[d.id]=(c.attackUses[d.id]||0)+1;
 const wasRested=c.rested;c.attacked=true;if(!isLocation)c.rested=true;g.pending={id:(g.attackSerial=(g.attackSerial||0)+1),attacker:uid,sourceId:c.id,name:definition(c).name,skill:d.name,power,subElement:d.subElement,mixed:!!resonant,damageFormula:d.damageFormula,formulaBonus:extra+(d.bonus||0)+elementBonus(c,d.affinity||definition(c).affinity)+sageAttackBonus(p,d.affinity||definition(c).affinity),critBonus:0,damageReduction:0,pattern:d.pattern,needsRoll:statusHas(c,'crit-roll')||!!d.crit,attackerSnapshot:structuredClone(c),affinity:d.affinity||definition(c).affinity,pierce:!!d.ignoreDefense||!!d.pierceInt&&s.int>=d.pierceInt,pierceDefense:d.pierceDefense||0,remaining:targetCount,usedTargets:[],restAfter:!!d.rest,onHit:[],...(forced?{forcedTarget:forced.uid}:{})};
 for(const {source,data} of [{source:c,data:definition(c)},...c.equipment.map(source=>({source,data:definition(source)})),{source:attackSource,data:d}]){for(const effect of data.onHit||[])if(!effect.requiresInt||s.int>=effect.requiresInt)g.pending.onHit.push({effect:{...effect,...(typeof effect.amount==='object'?{amount:ruleValue(effect.amount,ruleContext(g,c,forced))}:{})},sourceId:source.id,sourceUid:source.uid});if(data.attackMana){for(const [color,amount]of Object.entries(data.attackMana))p.mana[color]=(p.mana[color]||0)+amount;passive(g,source,'on-attack',c,'creates '+price(data.attackMana)+' mana.');}}
 const sub=subElements[d.subElement];if(sub?.status)g.pending.onHit.push({effect:{type:'status',id:sub.status,amount:sub.amount+(d.subElement==='lightning'&&resonant?1:0),turns:2},sourceId:attackSource.id,sourceUid:attackSource.uid});if(sub?.heal)heal(c,sub.heal,g);
 if(overcharge)passive(g,attackSource,'overcharge',c,'spends '+price(d.overcharge.cost)+' mana for +'+d.overcharge.bonus+' damage.');if(resonant)passive(g,attackSource,'element-resonance',c,'['+nameCase(d.resonance.from)+'] → ['+nameCase(d.affinity)+']: +'+resonant+' damage.');
 metric(g,g.active,'attacks',1);
 const element=attackElement(c,d),atk=g.pending.power+' '+(element?element+' ':'')+'ATK'+(g.pending.pierce?', ignores DEF':'');
 recordLog(g,'Attack',forced?p.name+' targets '+definition(forced).name+' with '+definition(c).name+'’s '+d.name+', dealing '+atk+'.':p.name+' attacks with '+cardName(c)+' using '+d.name+(option.kind==='skill'?' (Skill)':option.kind==='item'?' (from '+definition(option.source).name+')':' (Printed Attack)')+' — '+atk+(targetCount>1?', '+targetCount+' distinct recipients':'')+'.',{...sourceDetails(c),attackId:skill?.id||d.id,...(forced?{targetUid:forced.uid}:{})});
 for(const applies of statusAttackApplies(c,d.affinity||definition(c).affinity))g.pending.onHit.push({effect:{type:'status',id:applies.id,amount:applies.amount||0,turns:applies.turns||1},sourceId:c.id,sourceUid:c.uid});
 if(d.pattern&&d.pattern!=='single'&&d.pattern!=='cleave'){let targets=d.pattern==='entire-board'?g.players.flatMap(fieldCards):d.pattern==='enemy-board'?fieldCards(g.players[1-g.active]):[...g.players[1-g.active].characters];if(d.pattern==='random-enemies'){const rng=randomSources.get(g)||Math.random;targets=shuffle(targets,rng).slice(0,d.maxTargets||2);}g.pending.areaTargets=targets.filter(c=>!isSpell(definition(c))).map(c=>c.uid);g.pending.remaining=g.pending.areaTargets.length;}
 if(definition(c).onAttackHeal){const before=c.hp;if(heal(c,definition(c).onAttackHeal,g))passive(g,c,'on-attack',c,'restores '+(c.hp-before)+' HP to self.');}
 dispatch(g,'on-attack',{card:c,target:forced,owner:g.active,affinity:d.affinity||definition(c).affinity});if(c.rested&&!wasRested)dispatch(g,'on-rest',{card:c,owner:g.active});if(g.pending&&g.winner===null)dispatch(g,'on-incoming-attack',{card:forced||g.players[1-g.active].characters.find(c=>c.leader)||g.players[1-g.active].district,target:forced,owner:1-g.active,affinity:g.pending.affinity});if(g.winner!==null){g.pending=null;return;}
 if(d.attackHeal){const before=c.hp;if(heal(c,d.attackHeal,g))passive(g,attackSource,'after-attack',c,'restores '+(c.hp-before)+' HP to '+cardName(c)+'.');}
 if(resolveTarget&&g.pending?.forcedTarget){
  if(g.pending.needsRoll&&legalTargets(g).length)rollCritical(g);
  else strikeChosenTarget(g);
 }
}
// The declaration locks the recipient. A card that leaves play before the hit cannot receive it.
function strikeChosenTarget(g){const pending=g.pending;if(!pending?.forcedTarget||g.winner!==null)return;if(!legalTargets(g).length){g.pending=null;return;}if(!pending.needsRoll)resolveHit(g,pending.forcedTarget);}
export const canBlock=card=>card.hp>0&&!isSpell(definition(card))&&!statusPrevents(card,'block')&&(!card.rested||!!definition(card).canBlockResting);
export const blockCost=(g,card)=>card.blockTurn===g.turn?card.blocksThisTurn||0:0;
export function defenseOptions(g){
 const pending=g.pending;
 if(!pending||g.winner!==null||pending.forcedTarget||pending.areaTargets)return [];
 const player=g.players[1-g.active],used=pending.usedTargets||[];
 const field=fieldCards(player).filter(c=>c.hp>0&&!used.includes(c.uid)&&!isSpell(definition(c)));
 const marked=pending.markedHit?[]:field.filter(c=>!c.leader&&c!==player.district&&statusHas(c,'must-be-hit-first'));
 const candidates=marked.length?marked:field;
 const blocks=candidates.filter(canBlock).map(card=>({card,cost:blockCost(g,card),forced:false}))
  .filter(({cost})=>!cost||pay(player.mana,{colorless:cost},false));
 if(blocks.length)return blocks;
 // An attack keeps moving when no card can pay to block. A forced hit never counts as a block.
 const recipients=marked.length?marked:field.filter(c=>c===player.district);
 return recipients.map(card=>({card,cost:0,forced:true}));
}
export function legalTargets(g){
 if(!g.pending||g.winner!==null)return [];
 if(g.pending.forcedTarget)return g.players[1-g.active].characters.concat(g.players[1-g.active].locations).filter(c=>c.uid===g.pending.forcedTarget&&c.hp>0&&!c.leader&&!(g.pending.usedTargets||[]).includes(c.uid));
 if(g.pending.areaTargets)return g.players.flatMap(fieldCards).filter(c=>g.pending.areaTargets.includes(c.uid)&&!g.pending.usedTargets.includes(c.uid));
 return defenseOptions(g).map(({card})=>card);
}
export function defend(g,uid,{drawOnBlock=false,payment=null,blockPayment=null}={}){
 // A targeted attack is never blocked (a saved game from before this rule may still be waiting on one).
 if(g.pending?.forcedTarget||g.pending?.areaTargets)return resolveHit(g,uid);
 return resolveHit(g,uid,{drawOnBlock,payment,blockPayment,defending:true});
}
function resolveHit(g,uid,{drawOnBlock=false,payment=null,blockPayment=null,defending=false}={}){
 if(!g.pending||g.winner!==null)throw Error('No attack to defend.');
 if(g.pending.needsRoll)throw Error('Roll the critical die first.');
 if(g.pending.areaTargets&&!g.resolvingArea)throw Error('Resolve this area attack together.');
 const pending=g.pending,response=defending?defenseOptions(g).find(o=>o.card.uid===uid):null;
 const target=defending?response?.card:legalTargets(g).find(c=>c.uid===uid);
 if(!target)throw Error('Choose an eligible defender with enough mana to block.');
 const owner=ownerOf(g,target),p=g.players[owner],blocked=!!response&&!response.forced;
 if(blocked){
  const cost=response.cost?{colorless:response.cost}:{},plan=paymentPlan(p.mana,cost,blockPayment);
  if(!plan)throw Error('Choose a valid mana payment for this block.');
  if(drawOnBlock&&payment!==null&&!pay(plan.remaining,{light:1},false,payment))throw Error('Choose a valid mana payment for the draw.');
  if(response.cost){
   pay(p.mana,cost,true,plan.payment);
   recordLog(g,'Block',p.name+' pays '+price(plan.payment)+' mana to block with '+cardName(target)+'.',{...sourceDetails(target),player:owner});
  }
  target.blockTurn=g.turn;target.blocksThisTurn=response.cost+1;
 }
 const listeners=p.characters.filter(c=>c.uid!==uid&&c.rested&&definition(c).allyBlockDraw),hit=dealDamage(g,owner,target,incomingPower(g,target),{attack:true,blocked,pierce:pending.pierce,pierceDefense:pending.pierceDefense,affinity:pending.affinity,area:!!pending.areaTargets,label:pending.name+'’s '+pending.skill});if(statusHas(target,'must-be-hit-first'))pending.markedHit=true;if(blocked)target.blocked=true;
 if(g.winner!==null){g.pending=null;return;}
 if(hit>0)for(const reaction of pending.onHit||[]){const source=sourceEntry(g,reaction.sourceUid)?.source||{id:reaction.sourceId,uid:reaction.sourceUid},effect=reaction.effect;if(effect.type==='status'&&target.hp>0){applyStatus(g,target,effect,source);passive(g,source,'after-attack',attackerUnit(g,pending)||target,'applies ['+(statusCodex[effect.id]?.name||effect.id)+'] to '+cardName(target)+'.');}if(effect.type==='remove-status'&&target.hp>0){const removed=removeStatuses(target,effect,{random:randomSources.get(g)||Math.random});if(removed.length)passive(g,source,'after-attack',attackerUnit(g,pending)||target,'removes '+removed.map(s=>'['+(statusCodex[s.id]?.name||nameCase(s.id))+']').join(', ')+' from '+cardName(target)+'.');}if(effect.type==='leader-heal'){const leader=g.players[g.active].characters.find(c=>c.leader);if(leader&&heal(leader,effect.amount,g))passive(g,source,'after-attack',leader,'restores '+effect.amount+' HP to the leader.');}}
 if(blocked&&drawOnBlock&&definition(target).type==='character'&&listeners.length&&pay(p.mana,{light:1},true,payment)){const before=p.deck.length;draw(p,1,g);passive(g,listeners[0],'on-ally-block',listeners[0],p.name+' spends 1 [Light] mana to draw '+(p.deck.length<before?'1 card':'no cards (empty deck)')+' after '+cardName(target)+' blocks.');}
 if(!pending.areaTargets&&blocked)dispatch(g,'on-block',{card:target,owner,amount:hit});if(!pending.areaTargets)dispatch(g,'after-attack',{card:attackerUnit(g,pending),target,owner:g.active,amount:hit,affinity:pending.affinity});
 pending.usedTargets||=[];pending.usedTargets.push(uid);pending.remaining=(pending.remaining||1)-1;checkWin(g);
 if(g.winner!==null||pending.remaining<=0||!legalTargets(g).length){const attacker=attackerUnit(g,pending);if(attacker&&pending.restAfter)attacker.rested=true;g.pending=null;}
}
export function endTurn(g){ready(g);if((g.players[g.active].spells||[]).some(c=>definition(c).spellMode==='mage'))throw Error('Resolve or discard your Mage spell before ending the turn.');const before=(g.pendingReactions||[]).length;if(!g.endRequested)dispatch(g,'turn-end',{card:g.players[g.active].characters.find(c=>c.leader)||g.players[g.active].district,owner:g.active});if(g.winner!==null)return;if(!g.endRequested&&(g.pendingReactions||[]).length>before){g.endRequested=true;return;}g.endRequested=false;g.pendingReactions=[];expireModifiers(g.players,g.active,'end');for(const c of fieldCards(g.players[g.active])){c.statuses=(c.statuses||[]).filter(s=>!s.endsThisTurn);c.hp=Math.min(c.hp,maxHp(c));}recordLog(g,'Turn',g.players[g.active].name+' ends turn '+g.turn+'. Mana remains available until the start of this player’s next turn.');for(const {source:c}of sourceEntries(g.players[g.active])){c.tempAtk=0;c.tempStats={};if(c.tempHp){c.hp=Math.max(1,c.hp-c.tempHp);c.tempHp=0;}c.summonWindow=false;}g.active=1-g.active;startTurn(g);}

// Activated effects share one interpreter. Cards supply their trigger, targets and values.
const sourceEntries=p=>[p.district,...p.characters,...p.locations,...(p.spells||[])].flatMap(host=>[{source:host,host:isSpell(definition(host))?p.characters.find(c=>c.leader)||host:host},...[...(host.skills||[]),...(host.equipment||[])].map(source=>({source,host}))]);
const abilityLimit=a=>a.limit||(['on-summon','on-play'].includes(a.trigger)?'summon':'turn');
// Same result as searching sourceEntries, without building the whole list.
function sourceEntry(g,uid){const p=g.players[g.active];for(const host of [p.district,...p.characters,...p.locations,...(p.spells||[])]){if(host.uid===uid)return {source:host,host:isSpell(definition(host))?p.characters.find(c=>c.leader)||host:host};for(const source of host.skills||[])if(source.uid===uid)return {source,host};for(const source of host.equipment||[])if(source.uid===uid)return {source,host};}}
// A copy of the game for trying moves out: the long history is trimmed, the board is complete.
// The computer player reads only the last 20 log entries and never the animation events.
export function simulationCopy(g){
 const copy=structuredClone({...g,log:(g.log||[]).slice(-20),triggerEvents:[]});
 // Use a separate, repeatable source. Forecasts and AI trials must not roll the live game's dice.
 let seed=2463534242;
 randomSources.set(copy,()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;});
 return copy;
}
function unfilteredTargets(g,uid,ability){
 const host=sourceEntry(g,uid)?.host,p=g.players[g.active],enemy=g.players[1-g.active];
 if(ability.elementReaction&&ability.target==='enemy')return fieldCards(enemy).filter(c=>c.uid===g.ruleEvent?.target?.uid&&c.hp>0);
 if(['ally','self-and-ally'].includes(ability.target))return p.characters.filter(c=>c!==host);
 if(ability.target==='character')return g.players.flatMap(p=>p.characters);
 if(ability.target==='self-or-ally')return p.characters;
 if(ability.target==='enemy-character')return enemy.characters;
 if(ability.target==='enemy'){const cards=fieldCards(enemy);return ['skill','equipment'].includes(ability.targetFilter?.type)?cards.flatMap(c=>[c,...(c.skills||[]),...(c.equipment||[])]).concat(enemy.armory):cards;}
 if(ability.target==='event-target'){const target=g.ruleEvent?.target||g.ruleEvent?.card;return target?[target]:[];}
 return [];
}
const returnsToHand=effect=>['return-hand','return-all-hand'].includes(effect.type);
function abilityCanTarget(g,card,ability){
 const chosen=pickedTargets.includes(ability.target)&&ability.target!=='event-target'&&!ability.elementReaction;
 if(chosen&&statusHas(card,'prevent-targeting')&&ownerOf(g,card)!==g.active)return false;
 return !(ability.effects||[]).some(e=>returnsToHand(e)&&(!e.target||e.target===ability.target))||!statusHas(card,'prevent-return-hand');
}
export function abilityTargets(g,uid,ability){
 const host=ability.condition?sourceEntry(g,uid)?.host:null;
 return unfilteredTargets(g,uid,ability).filter(c=>abilityCanTarget(g,c,ability))
  .filter(c=>!(ability.effects||[]).some(e=>['return-hand','return-all-hand','destroy','exile'].includes(e.type))||!c.leader&&definition(c).type!=='district')
  .filter(c=>!ability.targetFilter||matchesCard(definition(c),ability.targetFilter,{...stats(g.players.find(p=>fieldCards(p).includes(c))||g.players[g.active],c),hp:c.hp,shield:shieldValue(c)}))
  .filter(c=>conditionMet(ability.condition,ruleContext(g,host,c,g.ruleEvent)));
}
function effectChoices(g,effect){
 const p=g.players[g.active];
 if(effect.type==='discard'&&effect.owner!=='opponent'&&!effect.random)return p.hand.map((id,index)=>[String(index),catalog[id].name]);
 if(!['search','recover'].includes(effect.type))return [];
 const ids=effect.type==='search'?p.deck:p.discard;
 return [...new Set(ids)].filter(id=>matchesCard(catalog[id],effect.filter)&&!(effect.destination==='field'&&(!['character','location'].includes(catalog[id].type)||catalog[id].summonRequirement))).map(id=>[id,catalog[id].name]);
}
const targetNamesList=['character','self','ally','self-or-ally','self-and-ally','all-allies','leader','district','enemy-character','enemy','all-enemies','all-locations','all-enemy-locations','all-field','event-target'];
const pickedTargets=['character','ally','enemy-character','enemy','self-or-ally','self-and-ally','event-target'];
function targetGroup(g,p,host,target,chosen){return target==='self'?[host]:target==='self-and-ally'?[host,...(chosen?[chosen]:[])]:target==='all-allies'?p.characters:target==='all-enemies'?g.players[1-g.active].characters:target==='all-locations'?p.locations:target==='all-enemy-locations'?g.players[1-g.active].locations:target==='all-field'?g.players.flatMap(fieldCards):target==='leader'?p.characters.filter(c=>c.leader):target==='district'?[p.district]:chosen?[chosen]:null;}
// Steps that pick their own card get their own “Step N affects” choice.
function stepTargetChoices(g,uid,ability){return (ability.effects||[]).flatMap((effect,index)=>effect.target&&effect.target!==(ability.target||'self')&&pickedTargets.includes(effect.target)&&effect.target!=='event-target'?[{key:'target:'+index,label:'Choose a card for: '+(effectDefinitions[effect.type]?.label||'Step '+(index+1)),options:abilityTargets(g,uid,{target:effect.target,effects:[effect]}).map(c=>[c.uid,cardName(c)])}]:[]);}
export function abilityChoices(g,uid,ability){return [...(attachmentAbility(ability)?[{key:'attach',label:'Choose Skill or Equipment',options:attachmentOptions(g.players[g.active],sourceEntry(g,uid)?.host,ability,catalog,definition).map(o=>[o.value,o.label])}]:[]),...additionalCostChoices(g.players[g.active],sourceEntry(g,uid)?.host,ability,definition,stats),...discardCostChoices(g.players[g.active],ability,catalog),...(ability.effects||[]).flatMap((effect,index)=>['search','recover'].includes(effect.type)||effect.type==='discard'&&effect.owner!=='opponent'&&!effect.random?[{key:String(index),label:effect.type==='search'?'Choose From Deck':effect.type==='recover'?'Choose From Discard':'Discard From Hand',options:effectChoices(g,effect)}]:effect.type==='remove-status'&&removalMode(effect)==='choose'?[{key:String(index),label:'Choose an Effect to Remove',options:removalChoices(g,uid,ability,effect)}]:[]),...stepTargetChoices(g,uid,ability)];}
// “One you choose”: every matching effect on the cards this ability can affect.
function removalChoices(g,uid,ability,effect){const host=sourceEntry(g,uid)?.host,cards=effect.target==='self'||(ability.target||'self')==='self'?[host]:abilityTargets(g,uid,ability);const options=[...new Set(cards.filter(Boolean))].flatMap(c=>removable(c,effect).map(s=>[c.uid+'|'+s.id,'['+(statusCodex[s.id]?.name||nameCase(s.id))+'] on '+cardName(c)]));return [...options,['none','Nothing to remove']];}
export function abilityState(g,source,ability,automatic=null){
 const p=g.players[g.active],entry=automatic?.entry||sourceEntries(p).find(e=>e.source===source),auto=automatic?.token===automaticToken;let reason='';
 if(g.winner!==null||!auto&&g.pending||g.phase==='opening')reason='Finish the current action first.';
 else if(!entry||source.hp===0&&!(auto&&ability.trigger==='on-defeat'))reason='This card is not active on your field.';
 else if(!auto&&!['activated','on-summon','on-play'].includes(ability.trigger))reason='This is an automatic effect.';
 else if((!auto||abilityIsPaid(ability))&&statusPrevents(entry.host,'abilities'))reason='['+(statusCodex[statusPreventers(entry.host,'abilities')[0]?.id]?.name||'Frozen')+'] stops this character’s abilities.';
 else if((abilityLimit(ability)==='summon'&&ability.trigger!=='on-element-hit'||['on-summon','on-play'].includes(ability.trigger))&&!source.summonWindow)reason='This effect is no longer available.';
 else if(ability.exhaust&&entry.host.attacked)reason='That character cannot act again this turn.';
 else if(ability.exhaust&&statusPrevents(entry.host,'rest'))reason='['+(statusCodex[statusPreventers(entry.host,'rest')[0]?.id]?.name||'Rooted')+'] stops this character from resting.';
 else if(ability.resting==='only'&&!entry.host.rested)reason='Only while '+definition(entry.host).name+' is resting.';
 else if(ability.resting==='never'&&entry.host.rested)reason='Not while '+definition(entry.host).name+' is resting.';
 else if(abilityLimit(ability)!=='none'&&source.abilityUses?.[ability.id]===(abilityLimit(ability)==='turn'?g.turn:true))reason='This effect has already been used.';
 else if(ability.condition?.stat&&(stats(p,entry.host)[ability.condition.stat]||0)<ability.condition.gte)reason='Requires at least '+ability.condition.gte+' '+ability.condition.stat.toUpperCase()+'.';
 else if(ability.condition?.minAllies&&p.characters.length<ability.condition.minAllies)reason='Requires '+ability.condition.minAllies+' allied characters.';
 else if(pickedTargets.includes(ability.target)&&ability.target!=='self-and-ally'&&!abilityTargets(g,source.uid,ability).length)reason='No eligible target.';
 else if((!pickedTargets.includes(ability.target)||ability.target==='self-and-ally'&&!abilityTargets(g,source.uid,ability).length)&&!conditionMet(ability.condition,ruleContext(g,entry.host,null,automatic?.event)))reason='The effect conditions are not met.';
 else if(entry&&additionalCostState(p,entry.host,ability,definition,stats))reason=additionalCostState(p,entry.host,ability,definition,stats);
 else if(ability.discardCost&&eligibleDiscards(p,ability,catalog).length<ability.discardCost.amount)reason='Not enough eligible cards to discard.';
 else if(!pay(p.mana,ability.cost||{},false))reason='Not enough mana.';
 else if(abilityChoices(g,source.uid,ability).some(choice=>!choice.options.length))reason='No eligible card to choose.';
 return {enabled:!reason,reason};
}
export function attachmentChoices(g,card){return sourceEntries(g.players[g.active]).flatMap(({source,host})=>cardAbilities(definition(source)).filter(ability=>!card.awakening&&attachmentAbility(ability)&&abilityState(g,source,ability).enabled&&(ability.effects||[]).filter(e=>e.type==='attach').every(effect=>effect.zone!=='armory'&&(effect.cardTypes||[]).includes(card.type==='equipment'?card.subtype:card.type)&&(card.type!=='skill'||canAttachSkill(card,definition(host)))&&(card.type!=='equipment'||!host.equipment.some(e=>definition(e).subtype===card.subtype)))).map(ability=>({source,host,ability})));}
export function activateAbility(g,uid,abilityId,{targetUid='',handIndex=-1,choices={},automatic=null,payment=null}={}){
 const auto=automatic?.token===automaticToken;if(!auto)ready(g);const p=g.players[g.active],entry=auto?automatic.entry:sourceEntry(g,uid),source=entry?.source,host=entry?.host,ability=source&&(auto&&automatic.ability?.id===abilityId?automatic.ability:cardAbilities(definition(source)).find(a=>a.id===abilityId));
 if(!ability)throw Error('Choose an available effect.');if(attachmentAbility(ability)&&Number.isInteger(handIndex)&&handIndex>=0)choices={...choices,attach:'hand:'+handIndex};const attachedChoice=attachmentAbility(ability)?attachmentOptions(p,host,ability,catalog,definition).find(o=>o.value===choices.attach):null;if(attachedChoice?.zone==='hand')handIndex=attachedChoice.index;const state=abilityState(g,source,ability,automatic);if(!state.enabled)throw Error(state.reason);
 const candidates=abilityTargets(g,uid,ability),chosen=candidates.find(c=>c.uid===targetUid),target=ability.target||'self';
 if(targetUid&&!chosen)throw Error('Choose an eligible allied or opposing target.');
 if(['character','ally','enemy-character','enemy','self-or-ally','event-target'].includes(target)&&!chosen)throw Error('Choose an eligible allied or opposing target.');
 let targets=targetGroup(g,p,host,target,chosen);
 if(!targets)throw Error('Unsupported effect target.');
 if(ability.targetFilter)targets=targets.filter(c=>matchesCard(definition(c),ability.targetFilter,{...stats(g.players.find(p=>fieldCards(p).includes(c))||p,c),hp:c.hp,shield:shieldValue(c)}));
 // A step can affect someone other than the ability's main target; picked steps use their own choice.
 const stepTargets=index=>{const e=effects[index],t=e?.target;if(!t||t===target)return targets;if(!pickedTargets.includes(t))return targetGroup(g,p,host,t,null)||[];
  const pool=abilityTargets(g,uid,{target:t,effects:[e]}),wanted=t==='event-target'?(automatic?.event?.target||automatic?.event?.card)?.uid:choices['target:'+index],pick=pool.find(c=>c.uid===wanted)||(auto?pool.find(c=>c===automatic.event?.target||c===automatic.event?.card)||pool[0]:null);
  if(!pick&&!auto)throw Error('Choose who step '+(index+1)+' affects.');return pick?targetGroup(g,p,host,t,pick):[];};
 if(!conditionMet(ability.condition,ruleContext(g,host,chosen,automatic?.event)))throw Error('The effect conditions are not met.');
 if((ability.effects||[]).some(effect=>!Object.hasOwn(effectDefinitions,effect.type)))throw Error('Choose a supported effect.');
 const effects=(ability.effects||[]).map(effect=>{const result={...effect},context=ruleContext(g,host,chosen,automatic?.event);if(typeof effect.amount==='object')result.amount=ruleValue(effect.amount,context);for(const key of ['stats','amounts'])if(effect[key])result[key]=Object.fromEntries(Object.entries(effect[key]).map(([k,v])=>[k,typeof v==='object'?ruleValue(v,context):v]));return result;}),colors=elements,values=(obj,allowed)=>obj&&Object.keys(obj).length&&Object.entries(obj).every(([key,value])=>allowed.includes(key)&&Number.isFinite(value)&&value>=0);
 if(!effects.length)throw Error('This effect has no actions.');if(ability.cost&&Object.keys(ability.cost).length&&!values(ability.cost,colors))throw Error('Invalid effect cost.');
 for(const descriptor of abilityChoices(g,uid,ability))if(!descriptor.options.some(([value])=>value===String(choices[descriptor.key])))throw Error(descriptor.label+': choose an eligible card.');
 const discardIndices=validateDiscardCost(p,ability,choices,catalog),extraPlan=planAdditionalCosts(p,host,ability,choices,definition,stats,{exhaust:ability.exhaust});
 if(chosen&&extraPlan.some(({cost,card})=>cost.type==='discard-in-play'&&card===chosen))throw Error('Choose a different construct to sacrifice; the effect recipient must remain in play.');
 const reserved={search:[...p.deck],recover:[...p.discard]};let handRemovals=0;
 for(const [index,effect]of effects.entries()){
  if(reserved[effect.type]){const position=reserved[effect.type].indexOf(choices[String(index)]);if(position<0)throw Error('The selected card is no longer available.');reserved[effect.type].splice(position,1);}
  if(effect.type==='attach'&&attachedChoice?.zone==='hand'||effect.type==='discard'&&effect.owner!=='opponent')handRemovals++;
 }
 for(const [index,effect]of effects.entries()){const selected=effect.type==='attach'&&attachedChoice?.zone==='hand'?handIndex:effect.type==='discard'&&effect.owner!=='opponent'?Number(choices[String(index)]):-1;if(selected>=0&&discardIndices.includes(selected))throw Error('A discarded cost card cannot also be attached or discarded by the effect.');}
 if(handRemovals>1)throw Error('Choose only one hand removal per activation.');
 // Validate the whole operation before spending mana, consuming a use, or moving cards.
 for(const [index,effect]of effects.entries()){
  if(effect.label!==undefined&&(typeof effect.label!=='string'||effect.label.length>40))throw Error('Use a short effect label.');
  if(effect.target&&!targetNamesList.includes(effect.target))throw Error('Unsupported individual effect target.');
  if(['mana','mana-drain'].includes(effect.type)){if(!values(effect.amounts,colors))throw Error('Invalid mana effect.');}
  else if(['ready','shield-break','return-all-hand','destroy','exile','unequip','win-game'].includes(effect.type)){if(['return-all-hand','destroy','exile'].includes(effect.type)&&(stepTargets(index)||[]).some(c=>c.leader||definition(c).type==='district'))throw Error('Leaders and districts cannot be removed by this effect.');}
  else if(effect.type==='return-hand'){if(stepTargets(index).some(c=>c.leader||definition(c).type==='district'))throw Error('Leaders and districts cannot be returned to hand.');}
  else if(effect.type==='buff'){if(!effect.stats||!Object.keys(effect.stats).length||!Object.entries(effect.stats).every(([stat,value])=>['atk','def','int','hp'].includes(stat)&&Number.isFinite(value)&&(stat!=='hp'||value>=0)))throw Error('Invalid stat effect.');}
  else if(['heal','draw','damage','shield',...elementEffectTypes,'discard','mill','summon-minions','reduce-damage'].includes(effect.type)){if(!Number.isInteger(effect.amount)||effect.amount<0)throw Error('Invalid effect amount.');if(elementEffectTypes.includes(effect.type)&&!colors.includes(effect.affinity))throw Error('Invalid damage affinity.');if(effect.type==='discard'&&effect.owner!=='opponent'&&(effect.amount!==1||effect.random))throw Error('Choose one card for your discard.');if(effect.type==='discard'&&effect.owner==='opponent'&&!effect.random)throw Error('Opponent discards must be random.');}
  else if(effect.type==='remove-status'){const error=removalError(effect);if(error)throw Error(error);}
  else if(effect.type==='status'){if(!statusIds.includes(effect.id)||effect.turns!==undefined&&(!Number.isInteger(effect.turns)||effect.turns<1)||!Number.isFinite(effect.amount||0)||(effect.amount||0)<0)throw Error('Invalid status effect.');}
  else if(effect.type==='reduce-damage'){if(!g.pending)throw Error('No incoming attack to reduce.');}
  else if(['cleanse','search','recover'].includes(effect.type)){if(effect.destination&&!['hand','field'].includes(effect.destination))throw Error('Unsupported card destination.');}
  else if(effect.type==='attach'){if(effects.filter(e=>e.type==='attach').length>1||!attachedChoice)throw Error('Choose an eligible Skill or Equipment from hand or armory.');}
  else throw Error('Unsupported effect action: '+effect.type);
  if(effect.type==='damage'&&effect.affinity&&!colors.includes(effect.affinity))throw Error('Choose a supported damage element.');
  if(effect.type==='reduce-damage'&&!g.pending)throw Error('No incoming attack to reduce.');
  if(effect.type==='summon-minions'){const error=constructError(effect);if(error)throw Error(error);}
  if(effect.type==='summon-minions'&&(!Number.isInteger(effect.hp)||effect.hp<1||effect.hp>99||!Number.isInteger(effect.def)||effect.def<0||effect.def>99||!Number.isInteger(effect.atk)||effect.atk<0||effect.atk>99))throw Error('Choose 1–99 HP and 0–99 ATK / DEF for constructs.');
  if(['summon-minions','mill'].includes(effect.type)&&effect.amount>24)throw Error('Create or mill at most 24 cards per effect.');
  if(effect.type==='summon-minions'&&p.characters.length+Math.min(effect.amount,p.deck.length)>24)throw Error('A player can have at most 24 characters, including constructs.');
  if(effect.duration&&!['turn','next-turn','permanent'].includes(effect.duration)&&!(typeof effect.duration==='object'&&Number.isInteger(effect.duration.turns)&&effect.duration.turns>0))throw Error('Unsupported effect duration.');
 }
 if(payment!==null&&!pay(p.mana,ability.cost||{},false,payment))throw Error('Choose a valid mana payment.');
 const actionMessage=p.name+' uses '+cardName(source)+' — '+(ability.name||triggerLabel(ability.trigger))+(host!==source&&!isSpell(definition(source))?' on '+cardName(host):'')+(ability.exhaust?' (Rest)':'')+(price(ability.cost)?' for '+price(ability.cost)+' mana':''),actionEntry=recordLog(g,'Ability',actionMessage+'.',{...sourceDetails(source),abilityId:ability.id,trigger:ability.trigger,reaction:!!automatic,targetUids:targets.map(c=>c.uid)});
 source.abilityUses||={};source.abilityUses[ability.id]=abilityLimit(ability)==='turn'?g.turn:true;
 if(Object.values(ability.cost||{}).some(value=>value>0))pay(p.mana,ability.cost,true,payment);
 if(ability.exhaust){const wasRested=host.rested;host.rested=true;host.attacked=true;if(!wasRested&&definition(host).restDP)passive(g,host,'while-resting',host,'contributes +'+definition(host).restDP+' DP while resting.');}
 const results=[];if(extraPlan.length){commitAdditionalCosts(extraPlan,g.active,{discard:card=>defeatCard(g,g.active,card),rest:card=>dispatch(g,'on-rest',{card,owner:g.active})});results.push(additionalCostText(ability));}
 if(discardIndices.length){const ids=discardIndices.map(index=>takeHand(p,index));p.discard.push(...ids);results.push(discardCostText(ability)+' ('+ids.map(id=>catalog[id].name).join(', ')+')');const remainingIndex=index=>index-discardIndices.filter(n=>n<index).length;handIndex=remainingIndex(handIndex);choices={...choices};for(const [index,effect]of effects.entries())if(effect.type==='discard'&&effect.owner!=='opponent'&&!effect.random)choices[String(index)]=String(remainingIndex(Number(choices[String(index)])));}
 for(const [index,effect]of effects.entries()){
  if(g.winner!==null)break;
  const recipients=stepTargets(index),protectedCards=returnsToHand(effect)?recipients.filter(c=>statusHas(c,'prevent-return-hand')):[];
  if(protectedCards.length)results.push(protectedCards.map(cardName).join(', ')+' cannot be returned to hand');
  const affected=(protectedCards.length?recipients.filter(c=>!protectedCards.includes(c)):recipients).filter(c=>c.hp>0||['return-hand','return-all-hand','destroy','exile'].includes(effect.type)&&['skill','equipment'].includes(definition(c).type)&&ownerOf(g,c)>=0&&!c.discarded),duration=effect.duration||'turn',until=durationText(duration);
  if(effect.type==='mana'){for(const [color,value]of Object.entries(effect.amounts))p.mana[color]=(p.mana[color]||0)+value;results.push('creates '+price(effect.amounts)+' mana');}
  if(effect.type==='summon-minions'){
   const count=Math.min(effect.amount,p.deck.length,24-p.characters.length);
   for(let n=0;n<count;n++){const materialId=p.deck.shift(),body=unit('body-minion');body.materialId=materialId;body.minion={name:effect.name?.trim()||'Construct',hp:effect.hp,def:effect.def,atk:effect.atk,...(effect.abilities?{abilities:structuredClone(effect.abilities)}:{}),...(effect.attacks?{attacks:structuredClone(effect.attacks)}:{})};body.hp=effect.hp;p.characters.push(body);}
   results.push('creates '+count+' facedown Constructs ('+effect.hp+' HP / '+effect.def+' DEF / '+effect.atk+' ATK)');
  }
  if(effect.type==='ready'){for(const c of affected){c.rested=false;c.attacked=false;c.blocked=false;}results.push('readies '+affected.map(cardName).join(', '));}
  // Unequip: equipment on the affected cards returns to its owner's armory (re-equip costs mana again).
  if(effect.type==='unequip')for(const c of affected){const other=g.players[ownerOf(g,c)],items=c.equipment||[];if(!other||!items.length)continue;c.equipment=[];other.armory.push(...items);c.hp=Math.min(c.hp,maxHp(c));results.push('returns '+items.map(cardName).join(', ')+' from '+cardName(c)+' to the armory');}
  if(effect.type==='win-game'&&g.winner===null){g.winner=g.active;results.push('fulfils its victory condition and wins the game');}
  if(effect.type==='shield-break'){for(const c of affected)c.modifiers=(c.modifiers||[]).filter(m=>m.kind!=='shield');results.push('removes Shield from '+affected.map(cardName).join(', '));}
  if(effect.type==='mana-drain'){const pool=g.players[1-g.active].mana;for(const [color,value]of Object.entries(effect.amounts))pool[color]=Math.max(0,(pool[color]||0)-value);results.push('drains opposing mana');}
  if(effect.type==='mill'){const other=g.players[effect.owner==='self'?g.active:1-g.active],ids=other.deck.splice(0,effect.amount);other.discard.push(...ids);results.push(other.name+' mills '+ids.length+' cards');}
  if(effect.type==='return-hand')for(const c of affected){const other=g.players[ownerOf(g,c)];if(!other)continue;detachCard(other,c);other.characters=other.characters.filter(item=>item!==c);other.locations=other.locations.filter(item=>item!==c);other.spells=(other.spells||[]).filter(item=>item!==c);refreshSageAuras(g,catalog);other.hand.push(c.materialId||c.id);other.armory.push(...(c.equipment||[]));discardCards(other,c.skills||[]);results.push('returns '+cardName(c)+' to its owner’s hand');}
  if(effect.type==='draw'){const count=Math.min(effect.amount,p.deck.length);draw(p,effect.amount,g);results.push('draws '+count+' card'+(count===1?'':'s'));}
  if(effect.type==='heal')for(const c of affected){const before=c.hp;heal(c,effect.amount,g);results.push('restores '+(c.hp-before)+' HP to '+cardName(c));}
  if(effect.type==='buff'){for(const c of affected)addModifier(c,{kind:'stats',stats:{...effect.stats},...(effect.label?{label:effect.label}:{}),source:definition(source).name+(ability.name?' · '+ability.name:'')},g.active,duration);results.push(affected.map(cardName).join(', ')+': '+effectText(effect,ability.target));}
  if(elementEffectTypes.includes(effect.type)){for(const c of affected)addModifier(c,elementModifier(effect),g.active,duration);results.push(affected.map(cardName).join(', ')+': '+effectText(effect,ability.target));}
  if(effect.type==='shield'){for(const c of affected)addModifier(c,{kind:'shield',amount:effect.amount},g.active,effect.duration||'next-turn');results.push('shields '+affected.map(cardName).join(', ')+' for '+effect.amount+' damage');}
  if(effect.type==='cleanse'){for(const c of affected){c.statuses=(c.statuses||[]).filter(s=>['buff','neutral'].includes(statusCodex[s.id]?.kind));c.modifiers=(c.modifiers||[]).filter(m=>!harmfulModifier(m));}results.push('cleanses '+affected.map(cardName).join(', '));}
  if(effect.type==='remove-status'){const picked=String(choices[String(index)]||'');for(const c of affected){const [uid,id]=picked.split('|'),removed=removeStatuses(c,effect,{random:randomSources.get(g)||Math.random,choice:uid===c.uid?id:''});results.push(removed.length?'removes '+removed.map(s=>'['+(statusCodex[s.id]?.name||nameCase(s.id))+']').join(', ')+' from '+cardName(c):'finds nothing to remove from '+cardName(c));}}
  if(effect.type==='status'){for(const c of affected)applyStatus(g,c,effect,source);results.push('applies ['+(statusCodex[effect.id]?.name||effect.id)+'] to '+affected.map(cardName).join(', '));}
  if(effect.type==='reduce-damage'){g.pending.damageReduction=(g.pending.damageReduction||0)+effect.amount;g.pending.power=Math.max(0,g.pending.power-effect.amount);results.push('reduces incoming damage by '+effect.amount);}
  if(effect.type==='damage'){const status=auto?automatic.entry?.status:null;for(const c of affected)if(c.hp>0){const before=c.hp;dealDamage(g,ownerOf(g,c),c,effect.amount,status?{label:'['+(statusCodex[status.id]?.name||nameCase(status.id))+']',affinity:effect.affinity||undefined,sourceId:status.sourceId,sourceUid:status.sourceUid}:{label:definition(source).name+' — '+triggerLabel(ability.trigger),affinity:effect.affinity||definition(source).affinity,sourceUid:source.uid,noElementReaction:!!automatic?.event?.elementHit});if(status&&effect.drain){const drained=g.players.flatMap(sourceEntries).find(e=>e.source.uid===status.sourceUid);if(drained&&before>c.hp)heal(drained.host,before-c.hp,g);}}}
  if(effect.type==='search'||effect.type==='recover'){
   const pile=effect.type==='search'?p.deck:p.discard,id=choices[String(index)],position=pile.indexOf(id);pile.splice(position,1);
   if(effect.destination==='field'){const card=unit(id),d=definition(card);(d.type==='character'?p.characters:p.locations).push(card);if(d.awakening){p.awakeningsUsed??=[];p.awakeningsUsed.push(d.awakening.characterId);passive(g,card,'awakening',target,d.awakening.characterName+' awakens.');}
 playedTriggers(g,p,card);}else p.hand.push(id);
   if(effect.type==='search')p.deck=shuffle(p.deck,randomSources.get(g)||Math.random);results.push((effect.type==='search'?'searches for ':'recovers ')+catalog[id].name+' into '+(effect.destination==='field'?'play':'hand'));
  }
  if(['return-all-hand','destroy','exile'].includes(effect.type))for(const c of affected){const owner=ownerOf(g,c),other=g.players[owner];if(!other)continue;if(c.leader||definition(c).type==='district')throw Error('Leaders and districts cannot be removed.');if(effect.type==='destroy'){if(!statusHas(c,'prevent-destroy'))defeatCard(g,owner,c);}else{const cards=[c,...(c.skills||[]),...(c.equipment||[])];detachCard(other,c);other.characters=other.characters.filter(x=>x!==c);other.locations=other.locations.filter(x=>x!==c);other.spells=(other.spells||[]).filter(x=>x!==c);const ids=cards.map(x=>x.materialId||x.id);if(effect.type==='exile'){other.exile??=[];other.exile.push(...ids);}else other.hand.push(...ids);refreshSageAuras(g,catalog);}results.push(effect.type+' '+cardName(c));}
  if(effect.type==='discard'){
   const owner=effect.owner==='opponent'?1-g.active:g.active,other=g.players[owner],count=Math.min(effect.amount,other.hand.length),ids=[];
   for(let i=0;i<count;i++){const at=effect.random?Math.floor((randomSources.get(g)||Math.random)()*other.hand.length):Number(choices[String(index)]);ids.push(takeHand(other,at));}
   other.discard.push(...ids);results.push(other.name+' discards '+(ids.length?ids.map(id=>catalog[id].name).join(', '):'no cards'));
  }
  if(effect.type==='attach'){const item=attachedChoice.zone==='armory'?p.armory.splice(p.armory.findIndex(c=>c.uid===attachedChoice.uid),1)[0]:unit(takeHand(p,handIndex)),d=definition(item);(d.type==='skill'?host.skills:host.equipment).push(item);results.push('attaches '+cardName(item)+' to '+cardName(host)+' for no mana');onEquip(g,item,host);}
 }
 if(definition(source).spellMode==='mage'){p.spells=(p.spells||[]).filter(c=>c!==source);p.discard.push(source.id);refreshSageAuras(g,catalog);}
 source.abilityUses||={};source.abilityUses[ability.id]=abilityLimit(ability)==='turn'?g.turn:true;
 if(g.winner!==null)return;
 actionEntry.message=actionMessage+(results.length?': '+results.join('; '):'')+'.';if(!auto)visualEffect(g,source,ability.trigger,host,abilityText(ability),ability.name||ability.effects.map(e=>effectDefinitions[e.type].label).join(' + '));if(ability.exhaust)dispatch(g,'on-rest',{card:host,owner:g.active});checkWin(g);
}
export const rest=(g,uid)=>activateAbility(g,uid,'channel');
export const summonBlessing=(g,uid,allyUid='')=>activateAbility(g,uid,'summon-effect',{targetUid:allyUid});
export const attachSummonGift=(g,uid,handIndex)=>activateAbility(g,uid,'summon-attachment',{handIndex});

export function reactionDetails(g,id){
 const ticket=(g.pendingReactions||[]).find(r=>r.id===id&&r.turn===g.turn&&(!r.attackId||r.attackId===g.pending?.id));if(!ticket)return null;
 const active=g.active,previous=g.ruleEvent;g.active=ticket.owner;g.ruleEvent=ticket.event;
 try{const entry=sourceEntry(g,ticket.sourceUid),ability=entry&&cardAbilities(definition(entry.source)).find(a=>a.id===ticket.abilityId);if(!ability)return null;const automatic={token:automaticToken,entry,event:ticket.event};return{ticket,entry,ability,state:abilityState(g,entry.source,ability,automatic),targets:abilityTargets(g,entry.source.uid,ability),choices:abilityChoices(g,entry.source.uid,ability)};}finally{g.active=active;if(previous===undefined)delete g.ruleEvent;else g.ruleEvent=previous;}
}
export function refreshReactions(g){
 const valid=(g.pendingReactions||[]).map(ticket=>reactionDetails(g,ticket.id)).filter(Boolean);
 g.pendingReactions=valid.map(d=>d.ticket);
 g.responseOwner=g.winner!==null||g.pending?.needsRoll?null:valid.find(d=>d.state.enabled)?.ticket.owner??null;
}
function notifyElementReaction(g,entry,ability,event){if(ability.elementReaction)dispatch(g,'on-element-reaction',{card:entry.host,target:entry.host,owner:entry.owner??g.active,reaction:ability.elementReaction.kind==='custom'?ability.elementReaction.name.toLowerCase().replace(/[^a-z0-9]+/g,'-'):ability.elementReaction.kind,victimUid:event.target?.uid,amount:event.amount,elementHit:true});}
export function activateReaction(g,id,options={}){
 const details=reactionDetails(g,id);if(!details||!details.state.enabled)throw Error(details?.state.reason||'This reaction window has closed.');
 const {ticket,entry}=details,active=g.active,previous=g.ruleEvent;g.active=ticket.owner;g.ruleEvent=ticket.event;
 try{activateAbility(g,entry.source.uid,ticket.abilityId,{...options,automatic:{token:automaticToken,entry,event:ticket.event}});if(details.ability.elementReaction)notifyElementReaction(g,entry,details.ability,ticket.event);visualEffect(g,entry.source,details.ability.trigger,entry.host,abilityText(details.ability),details.ability.name||details.ability.effects.map(e=>effectDefinitions[e.type].label).join(' + '));g.pendingReactions=g.pendingReactions.filter(r=>r.id!==id);}finally{g.active=active;if(previous===undefined)delete g.ruleEvent;else g.ruleEvent=previous;}
}

// Resolve automatic data-defined reactions without handing private hands to the other player.
// Choice-based reactions use the event card where eligible, otherwise the first matching card.
// Named effects can carry free automatic abilities. They run as the affected card,
// for that card's owner, and scale amounts marked perStack by the effect's stacks.
function statusPair(card,owner,status,a){const stacks=Math.max(1,Number(status.amount)||1),{cost,discardCost,additionalCosts,exhaust,...rest}=a,label='['+(statusCodex[status.id]?.name||status.id)+']';return {entry:{source:card,host:card,owner,status},ability:{...rest,name:a.name?label+' '+a.name:label,id:'status:'+status.id+':'+a.id,limit:a.limit||'none',effects:(a.effects||[]).map(({perStack,...e})=>perStack&&typeof e.amount==='number'?{...e,amount:e.amount*stacks}:e)}};}
// A card's own turn-start ticks run inside the status timer so damage-over-time
// keeps its order (tick, then count down); every other trigger uses dispatch.
const ownTick=a=>a.trigger==='turn-start'&&(a.triggerScope||'self')==='self';
function statusListeners(g,trigger,event){
 const result=[],applied=trigger==='on-status-applied';
 const add=(card,owner)=>{
  for(const status of card.statuses||[])for(const a of statusCodex[status.id]?.abilities||[]){
   if(applied){if(event.card!==card||event.statusId!==status.id||a.trigger!==trigger&&!a.onApply)continue;}
   else if(a.trigger!==trigger||ownTick(a))continue;
   result.push(statusPair(card,owner,status,a));
  }
 };
 g.players.forEach((p,owner)=>{for(const card of fieldCards(p))add(card,owner);});
 if(trigger==='on-defeat'&&event.card&&!event.card.hp)add(event.card,event.owner);
 return result;
}
function runStatusAbilities(g,card,owner,status,trigger){
 for(const a of statusCodex[status.id]?.abilities||[]){if(!ownTick(a)||trigger!=='turn-start'||card.hp<=0||g.winner!==null||!triggerFilterPasses(a,trigger,{card,owner}))continue;const {entry,ability}=statusPair(card,owner,status,a);runListener(g,trigger,{card,owner},entry,ability);}
 checkWin(g);
}
function runListener(g,trigger,event,entry,ability){
   const active=g.active,previous=g.ruleEvent;g.active=entry.owner;g.ruleEvent=event;
   try{
    const automatic={token:automaticToken,entry,event,...(entry.status?{ability}:{})},state=abilityState(g,entry.source,ability,automatic);
    const paid=!entry.status&&abilityIsPaid(ability);
    if(paid){if(!state.enabled&&state.reason!=='Not enough mana.')return;g.pendingReactions||=[];g.pendingReactions.push({id:'reaction-'+(g.reactionSerial=(g.reactionSerial||0)+1),owner:entry.owner,sourceUid:entry.source.uid,abilityId:ability.id,turn:g.turn,attackId:trigger==='on-incoming-attack'||ability.effects.some(e=>e.type==='reduce-damage')?g.pending?.id||null:null,event});return;}
    if(!state.enabled)return;
    if(trigger==='on-element-hit'&&ability.target==='enemy'&&!abilityTargets(g,entry.source.uid,ability).includes(event.target))return;
    const targets=abilityTargets(g,entry.source.uid,ability);
    // No eligible target (for example the hit card fails the ability's filter): it simply does not trigger.
    if(['character','ally','enemy-character','enemy','self-or-ally','event-target'].includes(ability.target)&&!targets.length)return;
    const chosen=targets.find(c=>c===event.target)||targets.find(c=>c===event.card)||(trigger==='on-element-hit'&&targets.find(c=>c.leader))||targets[0],choices={},pools={search:[...g.players[entry.owner].deck],recover:[...g.players[entry.owner].discard]};
    for(const descriptor of abilityChoices(g,entry.source.uid,ability)){const pool=pools[ability.effects[Number(descriptor.key)]?.type],id=descriptor.options.find(([id])=>!pool||pool.includes(id))?.[0];choices[descriptor.key]=id;if(pool&&id)pool.splice(pool.indexOf(id),1);}
    const handIndex=choices.attach?.startsWith('armory:')?-1:entry.host.hp>0?g.players[entry.owner].hand.findIndex(id=>!catalog[id].awakening&&(ability.effects||[]).filter(e=>e.type==='attach').every(e=>(e.cardTypes||[]).includes(catalog[id].type==='equipment'?catalog[id].subtype:catalog[id].type)&&(catalog[id].type!=='skill'||canAttachSkill(catalog[id],definition(entry.host)))&&(catalog[id].type!=='equipment'||!entry.host.equipment.some(item=>definition(item).subtype===catalog[id].subtype)))):-1;
    activateAbility(g,entry.source.uid,ability.id,{targetUid:chosen?.uid||'',choices,handIndex,automatic});if(trigger==='on-element-hit')notifyElementReaction(g,entry,ability,event);passive(g,entry.source,trigger,entry.host,entry.status?abilityText(ability).replace(/\bself\b/g,cardName(entry.host)):abilityText(ability),ability.name||ability.effects.map(e=>effectDefinitions[e.type].label).join(' + '));
   }catch(error){recordLog(g,'Rule',definition(entry.source).name+' — '+triggerLabel(trigger)+' could not resolve: '+error.message,{player:entry.owner});}
   finally{g.active=active;if(previous===undefined)delete g.ruleEvent;else g.ruleEvent=previous;}
}
function dispatch(g,trigger,event){
 if(!event.card||g.winner!==null)return;
 const state=g.ruleQueue||(g.ruleQueue={events:[],running:false});state.events.push({trigger,event});if(state.running)return;
 state.running=true;let processed=0;
 try{while(state.events.length&&g.winner===null&&processed++<128){
  const {trigger,event}=state.events.shift();if(!automaticTriggers.includes(trigger))continue;
  const listeners=g.players.flatMap((p,owner)=>sourceEntries(p).map(entry=>({...entry,owner})));
  if(trigger==='on-defeat'){if(!listeners.some(e=>e.source===event.card))listeners.push({source:event.card,host:event.card,owner:event.owner});for(const source of event.sources||[])listeners.push({source,host:event.card,owner:event.owner});}
  // Only abilities with this trigger, in board order (same order as before).
  // A [Silence]d card's own abilities do not trigger (effects placed on it, such as [Poison], still do).
  const pairs=[...listeners.filter(entry=>!statusPrevents(entry.host,'triggers')).flatMap(entry=>cardAbilities(definition(entry.source)).filter(ability=>ability.trigger===trigger).map(ability=>({entry,ability}))),...statusListeners(g,trigger,event)];
  // On a defeat, the defeated card's own last-breath abilities resolve before anyone else's (a victory check could otherwise end the game first).
  if(trigger==='on-defeat')pairs.sort((a,b)=>Number(b.entry.host===event.card)-Number(a.entry.host===event.card));
  for(const {entry,ability} of pairs){
   if(ability.trigger!==trigger&&!(entry.status&&trigger==='on-status-applied'&&ability.onApply))continue;
   if(entry.status&&!(entry.host.statuses||[]).includes(entry.status))continue;
   if(trigger==='on-element-hit'&&!reactionMatches(ability.elementReaction,event))continue;
   const scope=entry.status&&trigger==='on-status-applied'?'self':trigger==='on-element-hit'?(ability.triggerScope==='ally'?'ally':'self'):ability.triggerScope||'self',own=event.owner===entry.owner;
   if(trigger==='on-incoming-attack'&&!own)continue;
   if(!triggerFilterPasses(ability,trigger,event))continue;
   if(scope==='self'&&(trigger==='on-incoming-attack'?false:trigger.startsWith('turn-')?!own:event.card!==entry.host&&event.card!==entry.source&&event.host!==entry.host)||scope==='ally'&&!own||scope==='opponent'&&own)continue;
   runListener(g,trigger,event,entry,ability);
  }
 }}finally{if(state.events.length&&g.winner===null)recordLog(g,'Rule','Reaction chain stopped at the 128-event limit.');state.events.length=0;state.running=false;}
}

export function rollCritical(g){
 if(!g.pending?.needsRoll||g.winner!==null)throw Error('No critical die is waiting.');
 const rolled=1+Math.floor((randomSources.get(g)||Math.random)()*6);g.pending.critBonus=rolled;g.pending.power+=rolled;g.pending.critRoll=rolled;g.pending.needsRoll=false;
 recordLog(g,'Crit','[Crit] rolled '+rolled+' on dice: +'+rolled+' attack damage.',{player:g.active,sourceUid:g.pending.attacker});strikeChosenTarget(g);return rolled;
}
function incomingPower(g,target){const pending=g.pending;if(!pending.damageFormula)return pending.power+subElementDamage(pending,target);const attacker=attackerUnit(g,pending)||pending.attackerSnapshot;return Math.max(0,ruleValue(pending.damageFormula,ruleContext(g,attacker,target))+subElementDamage(pending,target)+(pending.formulaBonus||0)+(pending.critBonus||0)-(pending.damageReduction||0));}
export function resolveAreaAttack(g){
 if(!g.pending?.areaTargets||g.pending.needsRoll)throw Error('No area attack is ready.');
 const pending=g.pending;g.resolvingArea=true;
 try{for(const uid of pending.areaTargets){if(!g.pending)break;if(legalTargets(g).some(c=>c.uid===uid))defend(g,uid);}}
 finally{g.resolvingArea=false;g.pending=null;}
 dispatch(g,'after-attack',{card:attackerUnit(g,pending)||pending.attackerSnapshot,owner:g.active,affinity:pending.affinity});checkWin(g);
}
export function discardSpell(g,uid){ready(g);const p=g.players[g.active],spell=(p.spells||[]).find(c=>c.uid===uid&&definition(c).spellMode==='mage');if(!spell)throw Error('Choose an unresolved Mage spell.');p.spells=p.spells.filter(c=>c!==spell);p.discard.push(spell.id);recordLog(g,'Spell',p.name+' discards unresolved '+cardName(spell)+'.');}
