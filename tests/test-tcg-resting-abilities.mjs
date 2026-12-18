// Regression: Avery attacks with his awakening skill's printed attack, then uses Gladius Lucis's
// activated ability while resting (it has no resting restriction), is readied, and attacks again.
// Runs through the online room code, which also covers solo play (same engine).
import test from 'node:test';
import assert from 'node:assert/strict';
import {deckPresets,catalog} from '../webpages/apps/tcg/shared/cards.js';
import {newRoom,setParticipant,applyRoomCommand,projectGame} from '../workers/tcg-rooms/src/game-room.js';
const host=['guest:'+'a'.repeat(64)],guest=['guest:'+'b'.repeat(64)];let serial=0;
const send=(room,seat,action)=>applyRoomCommand(room,seat,{id:'r'+(++serial),revision:room.revision,action}).room;
const awakening=Object.values(catalog).find(d=>d.awakening?.characterId==='avery'&&(d.attacks||[]).length);
const lucis=catalog['weapon-lucis'],mend=lucis?.abilities?.find(a=>a.trigger==='activated'&&!a.exhaust&&a.resting!=='never');
test('a resting character can use unrestricted activated abilities, and awakening attacks work online',{skip:!awakening||!mend},()=>{
 let room=setParticipant(newRoom('ABCD23',host),guest).room;
 [deckPresets[0],deckPresets[1]].forEach((deck,seat)=>{room=send(room,seat,{kind:'configure',name:'S'+seat,deck});room=send(room,seat,{kind:'ready',ready:true});});
 const G=room.game,seat=G.players.findIndex(p=>p.characters.some(c=>c.id==='avery'));assert(seat>=0,'Avery leads a preset');
 Object.assign(G,{active:seat,phase:'play',pending:null,responseOwner:null});
 const p=G.players[seat],avery=p.characters.find(c=>c.id==='avery');p.mana={light:9,colorless:9,water:9,fire:9,wind:9,earth:9,shadow:9};
 p.hand.unshift(awakening.id);avery.equipment.push({id:'weapon-lucis',uid:'w-lucis'});
 room=send(room,seat,{kind:'play',index:0,targetUid:avery.uid});
 const skill=projectGame(room.game,seat).players[seat].characters.find(c=>c.id==='avery').skills.find(s=>s.id===awakening.id);
 const beam='item:'+skill.uid+':'+awakening.attacks[0].id;
 room=send(room,seat,{kind:'attack',uid:avery.uid,attackId:beam,targetCount:1});assert(room.game.pending,'awakening attack declared');
 room=send(room,1-seat,{kind:'defend',uid:projectGame(room.game,1-seat).online.legalTargets[0]});
 while(room.game.responseOwner!==null)room=send(room,room.game.responseOwner,{kind:'skip-reactions'});
 assert(!room.game.log.some(e=>/could not resolve/.test(e.message||'')),'every triggered effect resolved');
 let view=projectGame(room.game,seat);assert(view.players[seat].characters.find(c=>c.id==='avery').rested,'Avery rests after attacking');
 const state=view.online.abilities['w-lucis'][mend.id];assert(state.state.enabled,'usable while resting: '+state.state.reason);
 const choices=Object.fromEntries(state.choices.map(c=>[c.key,avery.uid]));
 room=send(room,seat,{kind:'ability',uid:'w-lucis',abilityId:mend.id,payment:{light:1},choices});
 view=projectGame(room.game,seat);assert.equal(view.players[seat].characters.find(c=>c.id==='avery').rested,false,'readied');
 room=send(room,seat,{kind:'attack',uid:avery.uid,attackId:beam,targetCount:1});assert(room.game.pending,'can attack again after being readied');
});
