import {createGame,restoreGame,play,equip,attack,defend,rollCritical,resolveAreaAttack,discardSpell,endTurn,resolveOpening,activateAbility,activateReaction,definition,abilityState,abilityTargets,abilityChoices,attachmentChoices,summonCandidates,reactionDetails,refreshReactions,legalTargets,defenseOptions,attackImpactPreview,characterAttacks,targetedAttackTargets} from '../../../webpages/apps/tcg/game/engine.js';
import {cardAbilities} from '../../../webpages/apps/tcg/shared/abilities.js';
import {catalog,deckPresets} from '../../../webpages/apps/tcg/shared/cards.js';
import {validateOnlineDeck} from '../../../webpages/apps/tcg/shared/deck-code.js';
import {handAvailability,attackForecast} from '../../../webpages/apps/tcg/game/features/action-guidance.js';
import {replayFrame,librarySignature} from '../../../webpages/apps/tcg/game/features/match-session.js';
import {decisionOwner} from '../../../webpages/apps/tcg/game/automation.js';
import {onlineLimits,protocolVersion,secureRandom} from '../../../webpages/apps/tcg/game/online/protocol.js';

export {refreshReactions};
function attackOptions(action){
 return {targetCount:action.targetCount??1,overcharge:action.overcharge??false,payment:action.payment,targetUid:action.targetUid};
}
export function participantSeat(room,keys){return room.players.findIndex(p=>p&&p.keys.some(k=>keys.includes(k)));}
export function newRoom(code,keys,now=Date.now()){
 return {version:protocolVersion,library:librarySignature(),code,revision:0,status:'waiting',players:[{keys,name:'Guest',config:null,ready:false},null],createdAt:now,expiresAt:now+onlineLimits.roomLifetimeMs,bothAwayAt:now,game:null,lastCommands:[[],[]],lastFrame:0};
}
export function setParticipant(room,keys){
 const copy=structuredClone(room);let seat=participantSeat(copy,keys);
 if(seat<0){if(copy.status!=='waiting'||copy.players[1])throw Error('This room already has two players.');seat=1;copy.players[1]={keys,name:'Guest',config:null,ready:false};copy.revision++;}
 else copy.players[seat].keys=[...new Set([...copy.players[seat].keys,...keys])].slice(-4);
 return {room:copy,seat};
}
export function applyRoomCommand(room,seat,message,now=Date.now()){
 if(![0,1].includes(seat)||!room.players[seat])throw Error('Join this room first.');
 if(!message||typeof message.id!=='string'||message.id.length>80||!Number.isInteger(message.revision))throw Error('Invalid command.');
 if(room.lastCommands[seat].includes(message.id))return {room,duplicate:true};
 // Lobby choices affect only their own seat and can safely arrive together.
 const independentLobby=room.status==='waiting'&&['configure','ready'].includes(message.action?.kind)&&message.revision>=0&&message.revision<=room.revision;
 if(message.revision!==room.revision&&!independentLobby)throw Error('The board changed. Your view has been refreshed; choose the move again.');
 if(room.status==='ended')throw Error('This match has ended.');
 const copy=structuredClone(room),p=copy.players[seat],a=message.action||{};
 if(a.kind==='configure'){
  if(copy.status!=='waiting')throw Error('Decks are locked after the match starts.');
  p.name=String(a.name||'Guest').trim().slice(0,28)||'Guest';const preset=deckPresets.find(deck=>deck.id===a.presetId);
  if(a.presetId&&!preset)throw Error('That starter deck has changed. Choose a deck again.');
  p.config=validateOnlineDeck(preset||a.deck);p.presetId=preset?.id||null;p.ready=false;
 }else if(a.kind==='ready'){
  if(copy.status!=='waiting'||!p.config)throw Error('Choose a valid deck first.');p.ready=!!a.ready;
  if(copy.players.every(p=>p?.ready&&p.config)){
   const configs=copy.players.map(p=>{
    const preset=deckPresets.find(deck=>deck.id===p.presetId);
    if(p.presetId&&!preset)throw Error('A starter deck has changed. Choose a deck again.');
    return {...validateOnlineDeck(preset||p.config),name:p.name};
   });
   copy.game=createGame(configs,secureRandom,{mulligan:false,startingPlayer:Math.floor(secureRandom()*2)});refreshReactions(copy.game);copy.status='playing';
  }
 }else{
  if(copy.status!=='playing'||!copy.game)throw Error('Both players must choose a deck and be ready.');
  const game=restoreGame(copy.game,secureRandom);
  if(a.kind==='forfeit'){game.winner=1-seat;game.log.push({id:(game.logSerial||game.log.at(-1)?.id||0)+1,type:'Victory',turn:game.turn,active:game.active,player:1-seat,message:game.players[seat].name+' conceded. '+game.players[1-seat].name+' wins.'});}
  else{
   refreshReactions(game);if(decisionOwner(game)!==seat)throw Error('Wait for your turn or response window.');
   if(game.responseOwner!==null&&!['reaction','skip-reactions'].includes(a.kind))throw Error('Resolve or skip your optional reactions first.');
   if(a.kind==='play')play(game,a.index,a.targetUid,{sacrificeUid:a.sacrificeUid,payment:a.payment});
   else if(a.kind==='equip')equip(game,a.uid,a.targetUid,{payment:a.payment});
   else if(a.kind==='attack')attack(game,a.uid,a.attackId,attackOptions(a));
   else if(a.kind==='roll-crit')rollCritical(game);
   else if(a.kind==='resolve-area')resolveAreaAttack(game);
   else if(a.kind==='discard-spell')discardSpell(game,a.uid);
   else if(a.kind==='defend')defend(game,a.uid,{drawOnBlock:!!a.drawOnBlock,payment:a.payment,blockPayment:a.blockPayment});
   else if(a.kind==='ability')activateAbility(game,a.uid,a.abilityId,{targetUid:a.targetUid,handIndex:a.handIndex,choices:a.choices,payment:a.payment});
   else if(a.kind==='reaction'){const details=reactionDetails(game,a.reactionId);if(details?.ticket.owner!==seat)throw Error('This is not your reaction.');activateReaction(game,a.reactionId,{targetUid:a.targetUid,handIndex:a.handIndex,choices:a.choices,payment:a.payment});}
   else if(a.kind==='skip-reactions'){game.pendingReactions=(game.pendingReactions||[]).filter(r=>r.owner!==seat);game.responseOwner=null;}
   else if(a.kind==='opening')resolveOpening(game,a.indexes);
   else if(a.kind==='end')endTurn(game);
   else throw Error('Unknown game action.');
  }
  refreshReactions(game);if(game.log.length>onlineLimits.maxLogEvents){game.log=game.log.slice(-onlineLimits.maxLogEvents);game.logTrimmed=true;}copy.game=game;if(game.winner!==null)copy.status='ended';
 }
 copy.revision++;copy.updatedAt=now;copy.lastCommands[seat].push(message.id);copy.lastCommands[seat]=copy.lastCommands[seat].slice(-32);if(copy.status==='ended')copy.endedAt=now;
 return {room:copy,duplicate:false};
}
export function cleanPublicUnit(unit){if(!unit)return null;const result=structuredClone(unit);delete result.materialId;result.skills=(unit.skills||[]).map(cleanPublicUnit);result.equipment=(unit.equipment||[]).map(cleanPublicUnit);return result;}
export function publicFrame(game,label){const frame=replayFrame(game,label);for(const p of frame.players){p.district=cleanPublicUnit(p.district);for(const key of ['characters','locations','armory','spells'])p[key]=(p[key]||[]).map(cleanPublicUnit);}if(frame.pending?.attackerSnapshot)frame.pending.attackerSnapshot=cleanPublicUnit(frame.pending.attackerSnapshot);return frame;}
export function publicLog(entries,seat){return entries.map(entry=>{const e={...entry};if(e.player!==seat&&typeof e.message==='string')e.message=e.message.replace(/searches for .+? into hand/g,'searches the deck and adds a card to hand');return e;});}
function choiceDescriptors(choices){return choices.map(c=>({...c,options:[...c.options].sort((a,b)=>String(a[1]).localeCompare(String(b[1]))||String(a[0]).localeCompare(String(b[0])))}));}
export function projectGame(source,seat){
 const game=restoreGame(source,secureRandom),originalActive=game.active,canAct=game.phase==='play'&&game.active===seat&&!game.pending&&game.responseOwner===null&&game.winner===null;
 const p=game.players[seat],targets=legalTargets(game);
 const meta={seat,canAct,abilities:{},reactions:{},summons:{},attachments:{},attackTargets:{},hands:p.hand.map((_,i)=>handAvailability(game,i,seat)),legalTargets:targets.map(c=>c.uid),damage:{},
  defense: defenseOptions(game).map(({card,cost,forced})=>({uid:card.uid,cost,forced}))};
 const impacts=new Map(targets.map(card=>[card.uid,attackImpactPreview(game,card)]));
 for(const [uid,impact]of impacts)meta.damage[uid]=impact.damage;
 for(const option of meta.defense)option.shieldSpent=impacts.get(option.uid)?.shieldSpent||0;
 const publicPlayers=game.players.map((p,i)=>({...p,district:cleanPublicUnit(p.district),characters:p.characters.map(cleanPublicUnit),locations:p.locations.map(cleanPublicUnit),armory:p.armory.map(cleanPublicUnit),spells:(p.spells||[]).map(cleanPublicUnit),hand:i===seat?[...p.hand]:Array(p.hand.length).fill(null),deck:i===seat?[...p.deck].sort():Array(p.deck.length).fill(null)}));
 for(const ticket of game.pendingReactions||[])if(ticket.owner===seat){const d=reactionDetails(game,ticket.id);if(d)meta.reactions[ticket.id]={sourceUid:d.entry.source.uid,hostUid:d.entry.host.uid,ability:d.ability,state:d.state,targetUids:d.targets.map(c=>c.uid),choices:choiceDescriptors(d.choices)};}
 game.active=seat;
 const hosts=[p.district,...p.characters,...p.locations,...(p.spells||[])];
 if(canAct)for(const host of [...p.characters,...p.locations])for(const {id,d} of characterAttacks(host)){
  if(!d.targeted)continue;
  meta.attackTargets[host.uid]||={};
  meta.attackTargets[host.uid][id]=targetedAttackTargets(game,host,d).map(c=>c.uid);
 }
 if(canAct)for(const host of hosts)for(const source of [host,...(host.skills||[]),...(host.equipment||[])])for(const ability of cardAbilities(definition(source))){
  if(!['activated','on-summon','on-play'].includes(ability.trigger))continue;
  const state=abilityState(game,source,ability);
  meta.abilities[source.uid]||={};meta.abilities[source.uid][ability.id]={state,targetUids:state.enabled?abilityTargets(game,source.uid,ability).map(c=>c.uid):[],choices:state.enabled?choiceDescriptors(abilityChoices(game,source.uid,ability)):[]};
 }
 for(const id of new Set(p.hand)){meta.summons[id]=canAct?summonCandidates(game,id).map(c=>c.uid):[];meta.attachments[id]=canAct?attachmentChoices(game,catalog[id]).map(e=>({sourceUid:e.source.uid,hostUid:e.host.uid,ability:e.ability})):[];}
 game.active=originalActive;
 const pendingReactions=(game.pendingReactions||[]).filter(r=>r.owner===seat).map(r=>({...r,event:r.event?{owner:r.event.owner,amount:r.event.amount,card:cleanPublicUnit(r.event.card),target:cleanPublicUnit(r.event.target)}:{}}));
 return {players:publicPlayers,...(game.winner!==null?{metrics:game.metrics,metricsComplete:game.metricsComplete}:{}),active:game.active,startingPlayer:game.startingPlayer,phase:game.phase,openingPlayer:game.openingPlayer,openingComplete:game.openingComplete,turn:game.turn,pending:game.pending?{...game.pending,attackerSnapshot:cleanPublicUnit(game.pending.attackerSnapshot)}:null,winner:game.winner,log:publicLog(game.log.slice(-100),seat),logSerial:game.logSerial,logTrimmed:game.logTrimmed,pendingReactions,responseOwner:game.responseOwner,endRequested:game.endRequested,triggerSerial:game.triggerSerial,triggerEvents:game.triggerEvents,online:meta};
}
export function roomView(room,seat,connections=[false,false]){
 return {version:protocolVersion,code:room.code,revision:room.revision,status:room.status,seat,players:room.players.map((p,i)=>p?{name:p.name,ready:p.ready,configured:!!p.config,deckName:p.config?.name||'',connected:connections[i],...(i===seat?{config:p.config}:{})}:null),bothAwayAt:room.bothAwayAt,abandonMs:onlineLimits.abandonMs,endedReason:room.endedReason||'',game:room.game?projectGame(room.game,seat):null};
}
export function previewFor(room,seat,a,revision=room.revision){
 if(revision!==room.revision)throw Error('The board changed. Choose the attack again.');
 if(!room.game||room.status!=='playing'||room.game.active!==seat||decisionOwner(room.game)!==seat)throw Error('Wait for your attack window.');
 const {targetCount,...options}=attackOptions(a);
 return attackForecast(room.game,a.uid,a.attackId,targetCount,options);
}
