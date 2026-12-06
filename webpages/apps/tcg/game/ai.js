import {aiLevels} from './features/settings.js';
import {choiceVariants,cardUtility} from './ai-choices.js';
import {preferredPayment} from '../shared/mana-payment.js';
import {shieldValue} from '../shared/modifiers.js';
import {catalog} from '../shared/cards.js';
import {cardAbilities,attachmentAbility} from '../shared/abilities.js';
import {canAttachSkill} from '../shared/mana-identity.js';
import {definition,stats,pay,dp,canBlock,play,equip,attack,defend,legalTargets,damagePreview,abilityState,abilityTargets,abilityChoices,attachmentChoices,activateAbility,summonCandidates,endTurn,resolveOpening,reactionDetails,activateReaction} from './engine.js';

// A small local rules-based opponent. Decisions use its own cards and public fields.
// Validate a bounded set of candidates on copies before committing one live action.
export function aiDefender(game){
 const owner=game.players[1-game.active];
 return legalTargets(game).map(card=>{
  const damage=damagePreview(game,card),critical=card.leader||definition(card).type==='district';
  return{card,score:damage+damage/Math.max(1,card.hp)*5+(damage>=card.hp?(critical?10000:card.minion?3:20+stats(owner,card).atk*2+(card.equipment||[]).length*6):0)+(critical?3:0)};
 }).sort((a,b)=>a.score-b.score)[0]?.card;
}
export function applyAIAction(game,action){
 if(action.kind==='reaction')activateReaction(game,action.reactionId,action.options);
 else if(action.kind==='skip-reactions'){game.pendingReactions=(game.pendingReactions||[]).filter(r=>r.owner!==action.owner);game.responseOwner=null;}
 else if(action.kind==='play')play(game,action.index,action.targetUid,{sacrificeUid:action.sacrificeUid,payment:action.payment});
 else if(action.kind==='equip')equip(game,action.uid,action.targetUid,{payment:action.payment});
 else if(action.kind==='ability')activateAbility(game,action.uid,action.abilityId,action.options);
 else if(action.kind==='attack')attack(game,action.uid,action.attackId,{targetCount:action.targetCount});
 else if(action.kind==='defend')defend(game,action.uid,{drawOnBlock:action.drawOnBlock});
 else if(action.kind==='opening')resolveOpening(game,action.indexes);
 else if(action.kind==='end')endTurn(game);
}
export function chooseAIAction(game,{used=new Set(),difficulty='standard',lookahead=aiLevels[difficulty]?.lookahead??true,limit=aiLevels[difficulty]?.limit??24}={}){
 if(game.winner!==null)return null;
 if(game.phase==='opening')return{kind:'opening',indexes:[]};
 const responder=game.responseOwner??(game.pending?1-game.active:game.active),reaction=chooseReaction(game,responder);if(reaction)return reaction;if(game.responseOwner!==undefined&&game.responseOwner!==null)return{kind:'skip-reactions',owner:responder};
 if(game.endRequested)return{kind:'end'};
 if(game.pending){const card=aiDefender(game);return card?{kind:'defend',uid:card.uid,drawOnBlock:definition(card).type==='character'&&game.players[1-game.active].characters.some(c=>c.uid!==card.uid&&c.rested&&definition(c).allyBlockDraw)&&pay(game.players[1-game.active].mana,{light:1},false)}:null;}
 const p=game.players[game.active],candidates=[];
 const signature=JSON.stringify([p.mana,p.hand,p.characters.map(c=>[c.uid,c.hp,c.rested,c.attacked,c.modifiers,c.statuses]),game.players[1-game.active].characters.map(c=>[c.uid,c.hp,c.modifiers,c.statuses])]);
 const reserve=p.hand.map(id=>catalog[id]?.cost).filter(Boolean);
 const add=(action,score,key,cost={})=>{key+=':'+signature;if(used.has(key))return;const payment=preferredPayment(p.mana,cost,reserve);if(!payment)return;if(action.kind==='ability')action.options={...action.options,payment};else action.payment=payment;candidates.push({...action,score,key});};
 for(const [index,id]of p.hand.entries()){
  const d=catalog[id];if(!d)continue;
  const sacrifices=summonCandidates(game,id).filter(c=>!c.leader);
  if(d.summonRequirement&&!sacrifices.length)continue;
  const targets=d.type==='skill'?p.characters.filter(c=>canAttachSkill(d,definition(c))).sort((a,b)=>stats(p,b).atk-stats(p,a).atk):[null];
  if(d.type==='equipment'||pay(p.mana,d.cost,false))for(const target of targets)for(const sacrifice of sacrifices.length?sacrifices.slice(0,4):[null])add({kind:'play',index,targetUid:target?.uid,sacrificeUid:sacrifice?.uid},d.type==='location'?90+(d.dp||0)*4:d.type==='character'?65+(d.atk||0):d.type==='skill'?55:20,'play:'+id+':'+p.hand.length,d.type==='equipment'?{}:d.cost);
  for(const {source,host,ability}of attachmentChoices(game,d))for(const choices of choiceVariants(abilityChoices(game,source.uid,ability),p))add({kind:'ability',uid:source.uid,abilityId:ability.id,options:{handIndex:index,choices}},85,'gift:'+source.uid+':'+ability.id+':'+JSON.stringify(choices),ability.cost);
 }
 for(const item of p.armory)for(const target of p.characters)if(pay(p.mana,definition(item).cost,false))add({kind:'equip',uid:item.uid,targetUid:target.uid},50+stats(p,target).atk,'equip:'+item.uid,definition(item).cost);
 const entries=[p.district,...p.characters,...p.locations].flatMap(host=>[{source:host,host},...[...(host.skills||[]),...(host.equipment||[])].map(source=>({source,host}))]);
 for(const {source,host}of entries)for(const ability of cardAbilities(definition(source))){
  if(attachmentAbility(ability)||!abilityState(game,source,ability).enabled)continue;
  const effects=ability.effects||[],targets=abilityTargets(game,source.uid,ability);
  const healing=effects.some(e=>e.type==='heal'),enemy=(ability.target||'').startsWith('enemy');
  targets.sort((a,b)=>enemy?(Number(b.leader)-Number(a.leader)||a.hp-b.hp):healing?(definition(b).hp-b.hp)-(definition(a).hp-a.hp):stats(p,b).atk-stats(p,a).atk);
  if(healing&&!effects.some(e=>e.type!=='heal')&&!(targets.length?targets:[host]).some(c=>c.hp<definition(c).hp))continue;
  const variants=choiceVariants(abilityChoices(game,source.uid,ability),p);
  const canAttack=!host.attacked&&!host.rested&&((definition(host).attacks||[]).length||(host.skills||[]).length);
  const score=effects.some(e=>e.type==='damage')?100:effects.some(e=>e.type==='mana')?(ability.exhaust&&canAttack?30:82):75;
  for(const target of targets.length?targets:[null])for(const choices of variants)add({kind:'ability',uid:source.uid,abilityId:ability.id,options:{targetUid:target?.uid||'',choices}},score,'ability:'+source.uid+':'+ability.id+':'+(target?.uid||'')+':'+JSON.stringify(choices),ability.cost);
 }
 for(const card of p.characters)if(!card.attacked&&!card.rested){
  const attacks=[...(definition(card).attacks||[]).map(d=>({id:'card:'+d.id,d})),...card.skills.map(s=>({id:s.uid,d:definition(s)}))];
  for(const {id,d}of attacks)add({kind:'attack',uid:card.uid,attackId:id,targetCount:d.maxTargets||1},40+stats(p,card).atk+(d.bonus||0),'attack:'+card.uid);
 }
 candidates.sort((a,b)=>b.score-a.score);
 const owner=game.active,baseline=boardValue(game,owner),ranked=[];
 const groups=new Map();for(const candidate of candidates){if(!groups.has(candidate.kind))groups.set(candidate.kind,[]);groups.get(candidate.kind).push(candidate);}const evaluations=[];while(evaluations.length<160&&[...groups.values()].some(group=>group.length))for(const group of groups.values())if(group.length)evaluations.push(group.shift());
 for(const candidate of evaluations.slice(0,160)){
  try{
   const copy=structuredClone({...game,log:game.log.slice(-32),triggerEvents:game.triggerEvents.slice(-16)});applyAIAction(copy,candidate);settleAttack(copy);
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
 ranked.sort((a,b)=>b.score-a.score);
 const positive=ranked.filter(entry=>entry.value>0.01);const best=difficulty==='practice'&&positive.length>1?positive[1]:positive[0];return best?{...best.candidate,gain:best.gain,previewFaces:best.copy.players.flatMap(p=>[p.district,...p.characters,...p.locations,...p.armory].map(definition))}:{kind:'end'};
}
function settleAttack(game){let count=0;while(game.pending&&game.winner===null&&count++<24){const target=aiDefender(game);if(!target)break;defend(game,target.uid);}}
function boardValue(game,owner){
 if(game.winner!==null)return game.winner===owner?1e6:-1e6;
 const recentThreats=new Map();for(const event of game.log.slice(-20))if(event.player===1-owner&&event.type==='Attack'&&event.sourceUid)recentThreats.set(event.sourceUid,(recentThreats.get(event.sourceUid)||0)+1);
 const value=(player,own)=>{
  const units=[player.district,...player.characters,...player.locations];let result=0;
  for(const card of units){const d=definition(card),live=stats(player,card),critical=card.leader||d.type==='district';
   result+=Math.max(0,card.hp)*(card.leader?2:d.type==='district'?.7:.35)+shieldValue(card)*.3;
   if(card.hp<=0)continue;
   const threat=own?1:1+Math.min(3,recentThreats.get(card.uid)||0)*.2;
   result+=(critical?10:3)+live.atk*.9*threat+live.def*.7+live.int*.25+(d.dp||0)*8;
   if(card.leader&&card.hp<6)result-=(6-card.hp)*2;
   result+=Object.values(d.production||{}).reduce((n,v)=>n+v,0)*4;
   result+=(card.equipment||[]).length*3;const copies=new Map();
   for(const skill of card.skills||[]){const attack=definition(skill),count=(copies.get(skill.id)||0)+1;copies.set(skill.id,count);result+=(4+Math.max(0,(attack.bonus||0))*.5+(attack.onHit||[]).length)/count;}
   for(const status of card.statuses||[])result+=status.id==='charged'?-(status.amount||0)*.7:status.id==='frozen'?-(4+live.atk*.3*threat):-(status.amount||1)*1.2;
   if(d.type==='character'&&canBlock(card))result+=card.minion?.4:.25+live.def*.15;
   if(card.rested)result+=(d.restDP||0)*7;
   if(!card.attacked&&!(card.statuses||[]).some(s=>s.id==='frozen')&&((d.attacks||[]).length||(card.skills||[]).length))result+=live.atk*.12;
  }
  const points=dp(player);result+=points>=8?(points-7)*(points-7)*1.8:0;
  result+=(own?player.hand.reduce((n,id)=>n+1+cardUtility(id,player)*.18,0):player.hand.length*2)+player.armory.length*.8+player.deck.length*.03;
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
   try{const copy=structuredClone(game);applyAIAction(copy,action);const gain=boardValue(copy,owner)-baseline+risk-incomingRisk(copy,owner);if(gain>bestGain){best=action;bestGain=gain;}}catch{}
  }
 }
 return best;
}

function incomingRisk(game,owner){
 if(!game.pending||owner!==1-game.active)return 0;
 const card=aiDefender(game);if(!card)return 0;const damage=damagePreview(game,card),critical=card.leader||definition(card).type==='district';
 return damage*(critical?2:1)+(damage>=card.hp?(critical?10000:20):0);
}
