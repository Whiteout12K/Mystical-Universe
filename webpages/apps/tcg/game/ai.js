import {statusCodex,statusPrevents} from '../shared/status-codex.js';
import {isSpell,isAttackSkill} from '../shared/spells.js';
import {aiLevels} from './features/settings.js';
import {choiceVariants,cardUtility,publicUnitValue} from './ai-choices.js';
import {preferredPayment} from '../shared/mana-payment.js';
import {shieldValue} from '../shared/modifiers.js';
import {catalog} from '../shared/cards.js';
import {cardAbilities,attachmentAbility} from '../shared/abilities.js';
import {canAttachSkill} from '../shared/mana-identity.js';
import {definition,stats,attackPower,pay,dp,canBlock,play,equip,attack,defend,defenseOptions,legalTargets,damagePreview,rollCritical,resolveAreaAttack,discardSpell,abilityState,abilityTargets,abilityChoices,attachmentChoices,activateAbility,summonCandidates,endTurn,resolveOpening,reactionDetails,activateReaction,characterAttacks,simulationCopy,targetedAttackTargets} from './engine.js';

// A small local rules-based opponent. Decisions use its own cards and public fields.
// Validate a bounded set of candidates on copies before committing one live action.
export function aiDefender(game){
 const owner=game.players[1-game.active];
 const options=game.pending?.forcedTarget?legalTargets(game).map(card=>({card,cost:0})):defenseOptions(game);
 return options.map(({card,cost})=>{
  const damage=damagePreview(game,card),critical=card.leader||definition(card).type==='district';
  const lethal=damage>=card.hp,urgency=critical?(card.hp<7?60:4):0;
  const risk=lethal?(critical?1e6:publicUnitValue(owner,card)*2):damage+damage/Math.max(1,card.hp)*5+urgency+(critical?damage/Math.max(1,card.hp)*12:0);
  return{card,score:risk+cost*2};
 }).sort((a,b)=>a.score-b.score)[0]?.card;
}
export function applyAIAction(game,action){
 if(action.kind==='roll-crit')rollCritical(game);
 else if(action.kind==='resolve-area')resolveAreaAttack(game);
 else if(action.kind==='discard-spell')discardSpell(game,action.uid);
 else if(action.kind==='reaction')activateReaction(game,action.reactionId,action.options);
 else if(action.kind==='skip-reactions'){game.pendingReactions=(game.pendingReactions||[]).filter(r=>r.owner!==action.owner);game.responseOwner=null;}
 else if(action.kind==='play')play(game,action.index,action.targetUid,{sacrificeUid:action.sacrificeUid,payment:action.payment});
 else if(action.kind==='equip')equip(game,action.uid,action.targetUid,{payment:action.payment});
 else if(action.kind==='ability')activateAbility(game,action.uid,action.abilityId,action.options);
 else if(action.kind==='attack')attack(game,action.uid,action.attackId,{targetCount:action.targetCount,overcharge:!!action.overcharge,payment:action.payment,targetUid:action.targetUid||''});
 else if(action.kind==='defend')defend(game,action.uid,{drawOnBlock:action.drawOnBlock});
 else if(action.kind==='opening')resolveOpening(game,action.indexes);
 else if(action.kind==='end')endTurn(game);
}
// When a turn runs too long, wrap it up legally: discard unresolved Mage spells, then end.
export function wrapUpAction(game){const p=game.players[game.active];const mage=(p.spells||[]).find(s=>definition(s).spellMode==='mage');return mage?{kind:'discard-spell',uid:mage.uid}:{kind:'end'};}
export function chooseAIAction(game,{used=new Set(),difficulty='standard',lookahead=aiLevels[difficulty]?.lookahead??true,limit=aiLevels[difficulty]?.limit??24}={}){
 if(game.winner!==null)return null;
 if(game.pending?.needsRoll)return{kind:'roll-crit'};
 if(game.phase==='opening')return{kind:'opening',indexes:[]};
 const responder=game.responseOwner??(game.pending?1-game.active:game.active),reaction=chooseReaction(game,responder);if(reaction)return reaction;if(game.responseOwner!==undefined&&game.responseOwner!==null)return{kind:'skip-reactions',owner:responder};
 if(game.endRequested)return{kind:'end'};
 if(game.pending?.areaTargets)return{kind:'resolve-area'};
 if(game.pending){const card=aiDefender(game);return card?{kind:'defend',uid:card.uid,drawOnBlock:definition(card).type==='character'&&game.players[1-game.active].characters.some(c=>c.uid!==card.uid&&c.rested&&definition(c).allyBlockDraw)&&pay(game.players[1-game.active].mana,{light:1},false)}:null;}
 const p=game.players[game.active],candidates=[];
 const signature=JSON.stringify([p.mana,p.hand,p.characters.map(c=>[c.uid,c.hp,c.rested,c.attacked,c.modifiers,c.statuses]),game.players[1-game.active].characters.map(c=>[c.uid,c.hp,c.modifiers,c.statuses])]);
 const reserve=p.hand.map(id=>catalog[id]?.cost).filter(Boolean);
 const add=(action,score,key,cost={})=>{key+=':'+signature;if(used.has(key))return;const payment=preferredPayment(p.mana,cost,reserve);if(!payment)return;if(action.kind==='ability')action.options={...action.options,payment};else action.payment=payment;candidates.push({...action,score,key});};
 for(const [index,id]of p.hand.entries()){
  const d=catalog[id];if(!d)continue;
  const sacrifices=summonCandidates(game,id).filter(c=>!c.leader);
  if(d.summonRequirement&&!sacrifices.length)continue;
  const targets=isAttackSkill(d)?p.characters.filter(c=>canAttachSkill(d,definition(c))).sort((a,b)=>stats(p,b).atk-stats(p,a).atk):[null];
  if(d.type==='equipment'||pay(p.mana,d.cost,false))for(const target of targets)for(const sacrifice of sacrifices.length?sacrifices.slice(0,4):[null])add({kind:'play',index,targetUid:target?.uid,sacrificeUid:sacrifice?.uid},d.type==='location'?90+(d.dp||0)*4:d.type==='character'?65+(d.atk||0):d.type==='skill'?55:20,'play:'+id+':'+p.hand.length,d.type==='equipment'?{}:d.cost);
  for(const {source,host,ability}of attachmentChoices(game,d))for(const choices of choiceVariants(abilityChoices(game,source.uid,ability),p))add({kind:'ability',uid:source.uid,abilityId:ability.id,options:{handIndex:index,choices}},85,'gift:'+source.uid+':'+ability.id+':'+JSON.stringify(choices),ability.cost);
 }
 for(const item of p.armory)for(const target of p.characters){const d=definition(item);if(target.equipment.some(e=>definition(e).subtype===d.subtype)||!pay(p.mana,d.cost,false))continue;const readyAttack=!target.rested&&!target.attacked&&characterAttacks(target).length;add({kind:'equip',uid:item.uid,targetUid:target.uid},50+stats(p,target).atk+(readyAttack?(d.atk||0)*5:0)+(target.leader&&target.hp<7?(d.def||0)*5:0),'equip:'+item.uid+':'+target.uid,d.cost);}
 const entries=[p.district,...p.characters,...p.locations,...(p.spells||[])].flatMap(host=>[{source:host,host:isSpell(definition(host))?p.characters[0]:host},...[...(host.skills||[]),...(host.equipment||[])].map(source=>({source,host}))]);
 for(const {source,host}of entries)for(const ability of cardAbilities(definition(source))){
  if(!abilityState(game,source,ability).enabled)continue;
  const effects=ability.effects||[],targets=abilityTargets(game,source.uid,ability);
  const healing=effects.some(e=>e.type==='heal'),enemy=(ability.target||'').startsWith('enemy');
  targets.sort((a,b)=>enemy?(Number(b.leader)-Number(a.leader)||a.hp-b.hp):healing?(definition(b).hp-b.hp)-(definition(a).hp-a.hp):stats(p,b).atk-stats(p,a).atk);
  if(healing&&!effects.some(e=>e.type!=='heal')&&!(targets.length?targets:[host]).some(c=>c.hp<definition(c).hp))continue;
  const variants=choiceVariants(abilityChoices(game,source.uid,ability),p);
  const canAttack=!host.attacked&&!host.rested&&characterAttacks(host).length;
  const score=effects.some(e=>e.type==='damage')?100:effects.some(e=>e.type==='mana')?(ability.exhaust&&canAttack?30:82):75;
  for(const target of targets.length?targets:[null])for(const choices of variants)add({kind:'ability',uid:source.uid,abilityId:ability.id,options:{targetUid:target?.uid||'',choices}},score,'ability:'+source.uid+':'+ability.id+':'+(target?.uid||'')+':'+JSON.stringify(choices),ability.cost);
 }
 // Characters and locations with their own attacks. Targeted attacks get one candidate per enemy,
 // favouring hits that defeat the card; paid attacks include their mana cost.
 for(const card of [...p.characters,...p.locations])if(card.hp>0&&!card.attacked&&!card.rested&&!statusPrevents(card,'attack')){
  const attacks=characterAttacks(card);
  for(const {id,d}of attacks)for(const overcharge of d.overcharge?[false,true]:[false]){
   const cost={...(d.attackCost||{})};if(overcharge)for(const [k,v]of Object.entries(d.overcharge.cost))cost[k]=(cost[k]||0)+v;
   const power=attackPower(p,card,d)+(overcharge?d.overcharge.bonus:0),base=40+power;
   if(d.targeted)for(const foe of targetedAttackTargets(game,card,d))add({kind:'attack',uid:card.uid,attackId:id,targetCount:1,overcharge,targetUid:foe.uid},base+(power>=foe.hp?30:0)-foe.hp*.4,'attack:'+card.uid+':'+id+':'+overcharge+':'+foe.uid,cost);
   else add({kind:'attack',uid:card.uid,attackId:id,targetCount:d.maxTargets||1,overcharge},base,'attack:'+card.uid+':'+id+':'+overcharge,cost);
  }
 }
 candidates.sort((a,b)=>b.score-a.score);
 const owner=game.active,baseline=boardValue(game,owner),ranked=[];
 const groups=new Map();for(const candidate of candidates){if(!groups.has(candidate.kind))groups.set(candidate.kind,[]);groups.get(candidate.kind).push(candidate);}const evaluations=[];while(evaluations.length<160&&[...groups.values()].some(group=>group.length))for(const group of groups.values())if(group.length)evaluations.push(group.shift());
 for(const candidate of evaluations.slice(0,160)){
  try{
   const copy=simulationCopy(game);applyAIAction(copy,candidate);settleAttack(copy);
   if(copy.winner!==null&&copy.winner!==owner)continue;
   const gain=boardValue(copy,owner)-baseline;
   if(gain>0.01||lookahead&&gain<0&&gain>=-6)ranked.push({candidate,copy,gain,value:gain,score:gain+candidate.score*.005});
   if(ranked.length>=limit)break;
  }catch{/* This candidate cannot satisfy the current rules. */}
 }
 ranked.sort((a,b)=>b.score-a.score);
 if(lookahead)for(const entry of ranked.slice(0,aiLevels[difficulty]?.branches??4))if(entry.copy.winner===null&&entry.copy.active===owner){
  const nextUsed=new Set(used);nextUsed.add(entry.candidate.key);
  const next=chooseAIAction(entry.copy,{used:nextUsed,difficulty,lookahead:false,limit:10});const future=Math.max(0,next?.gain||0)*.5;entry.value+=future;entry.score+=future;
 }
 if(difficulty==='tactician'&&lookahead)for(const entry of ranked.slice(0,3))try{
  const reply=structuredClone(entry.copy);if(reply.winner!==null||reply.active!==owner||reply.pending)continue;
  // Opponent hand and deck identities are private: model public-field replies only.
  reply.players[1-owner].hand=[];reply.players[1-owner].deck=[];const publicBaseline=boardValue(reply,owner);
  endTurn(reply);if(reply.active===owner||reply.pendingReactions?.length)continue;reply.players[1-owner].hand=[];
  const response=chooseAIAction(reply,{difficulty:'standard',lookahead:false,limit:6});
  if(response){applyAIAction(reply,response);settleAttack(reply);const exposure=boardValue(reply,owner)-publicBaseline;if(reply.winner!==null&&reply.winner!==owner){entry.value=-1e6;entry.score=-1e6;}else{entry.value+=Math.min(0,exposure)*.35;entry.score+=Math.min(0,exposure)*.35;}}
 }catch{/* A required Mage or reaction must resolve before a reply can be modeled. */}
 ranked.sort((a,b)=>b.score-a.score);
 for(const spell of p.spells||[])if(definition(spell).spellMode==='mage'&&!ranked.some(r=>r.candidate.kind==='ability'&&r.candidate.uid===spell.uid))return{kind:'discard-spell',uid:spell.uid};
 const positive=ranked.filter(entry=>entry.value>0.01);const best=difficulty==='practice'&&positive.length>1?positive[1]:positive[0];return best?{...best.candidate,gain:best.gain,previewFaces:best.copy.players.flatMap(p=>[p.district,...p.characters,...p.locations,...p.armory].map(definition))}:wrapUpAction(game);
}
function settleAttack(game){let count=0;if(game.pending?.needsRoll)rollCritical(game);if(game.pending?.areaTargets){resolveAreaAttack(game);return;}while(game.pending&&game.winner===null&&count++<24){const target=aiDefender(game);if(!target)break;defend(game,target.uid);}}
// Cards whose abilities win the game by counting Sage spells in play.
let ritualIds=null,ritualCatalogSize=-1;
function ritualDeck(player){
 const size=Object.keys(catalog).length;if(!ritualIds||size!==ritualCatalogSize){ritualCatalogSize=size;ritualIds=new Set(Object.values(catalog).filter(d=>cardAbilities(d).some(a=>(a.effects||[]).some(e=>e.type==='win-game')&&/"spells"/.test(JSON.stringify(a.condition||{})))).map(d=>d.id));}
 if(!ritualIds.size)return false;return [...player.hand,...player.deck,...(player.spells||[]).map(c=>c.id)].some(id=>ritualIds.has(id));
}
function boardValue(game,owner){
 if(game.winner!==null)return game.winner===owner?1e6:-1e6;
 const recentThreats=new Map();for(const event of game.log.slice(-20))if(event.player===1-owner&&event.type==='Attack'&&event.sourceUid)recentThreats.set(event.sourceUid,(recentThreats.get(event.sourceUid)||0)+1);
 const value=(player,own)=>{
  const units=[player.district,...player.characters,...player.locations,...(player.spells||[])];let result=0;
  // Sage spells in play: small value for their shared aura, much more when this player's deck
  // can win by counting them (Dawn Accord), so the computer builds toward that win.
  for(const spell of player.spells||[])if(definition(spell).spellMode==='sage')result+=ritualDeck(player)?14:4;
  for(const card of units){const d=definition(card),live=stats(player,card),critical=card.leader||d.type==='district';if(d.spellMode)continue;
   result+=Math.max(0,card.hp)*(card.leader?2:d.type==='district'?.7:.35)+shieldValue(card)*.3;
   if(card.hp<=0)continue;
   const threat=own?1:1+Math.min(3,recentThreats.get(card.uid)||0)*.2;
   result+=(critical?10:3)+live.atk*.9*threat+live.def*.7+live.int*.25+(d.dp||0)*8;
   if(critical&&card.hp<8)result-=(8-card.hp)**2*(own?1.5:1.1);
   for(const m of card.modifiers||[]){if(m.kind==='element'&&(!own||m.amount<0||!card.rested&&!card.attacked||m.expires==='never')){const attacks=[...(d.attacks||[]),...(card.skills||[]).map(definition)];if(attacks.some(a=>(a.affinity||d.affinity)===m.affinity))result+=m.amount*.7;}else if(m.kind==='element-resistance'||m.kind==='element-defense'&&m.amount<0){const opponent=game.players[own?1-owner:owner],threat=opponent.characters.some(c=>[...(definition(c).attacks||[]),...(c.skills||[]).map(definition)].some(a=>(a.affinity||definition(c).affinity)===m.affinity));result+=m.amount*(threat?.6:.05);}}
   result+=Object.values(d.production||{}).reduce((n,v)=>n+v,0)*4;
   result+=(card.equipment||[]).reduce((total,item)=>total+3+cardAbilities(definition(item)).length*.35+(definition(item).onHit||[]).length*.5,0);const copies=new Map();
   for(const skill of card.skills||[]){const attack=definition(skill),count=(copies.get(skill.id)||0)+1;copies.set(skill.id,count);result+=(4+Math.max(0,(attack.bonus||0))*.5+(attack.onHit||[]).length)/count+(attack.awakening?8:0);}
   for(const status of card.statuses||[]){const info=statusCodex[status.id];if(info?.stats)continue;result+=info?.kind==='neutral'?0:info?.kind==='buff'?(status.id==='crit'?2:(status.amount||1)*.8):status.id==='charged'?-(status.amount||0)*.7:['frozen','blind'].includes(status.id)?-(4+live.atk*.3*threat):status.id==='midnight-frost'?-(2+live.def*.3):-(status.amount||1)*1.2;}
   if(d.type==='character'&&canBlock(card))result+=card.minion?.4:.25+live.def*.15;
   if(card.rested)result+=(d.restDP||0)*7;
   if(!card.attacked&&!card.rested&&!statusPrevents(card,'attack')&&characterAttacks(card).length)result+=Math.max(0,...characterAttacks(card).map(a=>attackPower(player,card,a.d)))*.3;
  }
  const points=dp(player);result+=points>=8?(points-7)*(points-7)*1.8:0;
  // Moving useful equipment into the armory is a free preparation step, not a lost card.
  const equipmentPotential=id=>player.characters.some(c=>c.hp>0&&!c.equipment.some(e=>definition(e).subtype===catalog[id]?.subtype));
  result+=(own?player.hand.reduce((n,id)=>n+(catalog[id]?.type==='equipment'?1.1:1+cardUtility(id,player)*.18),0):player.hand.length*2)+player.armory.reduce((n,item)=>n+1.1+(equipmentPotential(item.id)?.25:0),0)+player.deck.length*.03;
  if(!own)result+=Object.values(player.mana).reduce((n,v)=>n+v,0)*.25;
  if(own){const colors=new Set(player.hand.flatMap(id=>Object.keys(catalog[id]?.cost||{})));for(const [color,n]of Object.entries(player.mana))result+=n*(color==='colorless'?.45:colors.has(color)?.9:.5);}
  return result;
 };
 return value(game.players[owner],true)-value(game.players[1-owner],false);
}

function chooseReaction(game,owner){
 let best=null,bestGain=0;const baseline=boardValue(game,owner),player=game.players[owner],risk=incomingRisk(game,owner);
 for(const ticket of game.pendingReactions||[]){if(ticket.owner!==owner)continue;const d=reactionDetails(game,ticket.id);if(!d?.state.enabled)continue;
  const targets=d.targets.length?d.targets.slice(0,6):[null],variants=choiceVariants(d.choices,player,{limit:6});
  for(const target of targets)for(const choices of variants){
   const options={targetUid:target?.uid||'',choices,payment:preferredPayment(player.mana,d.ability.cost||{})},action={kind:'reaction',uid:ticket.sourceUid,reactionId:ticket.id,options};
   try{const copy=simulationCopy(game);applyAIAction(copy,action);const gain=boardValue(copy,owner)-baseline+risk-incomingRisk(copy,owner);if(gain>bestGain){best=action;bestGain=gain;}}catch{}
  }
 }
 return best;
}

function incomingRisk(game,owner){
 if(!game.pending||owner!==1-game.active)return 0;
 const card=aiDefender(game);if(!card)return 0;const damage=damagePreview(game,card),critical=card.leader||definition(card).type==='district';
 return damage*(critical?2:1)+(damage>=card.hp?(critical?10000:20):0);
}
