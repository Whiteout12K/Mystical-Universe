// Full online matches through the authoritative room code: every move is a server
// command, both players' views are projected after each move, and hidden cards stay hidden.
import test from 'node:test';
import assert from 'node:assert/strict';
import {deckPresets} from '../webpages/apps/tcg/shared/cards.js';
import {chooseAIAction} from '../webpages/apps/tcg/game/ai.js';
import {decisionOwner} from '../webpages/apps/tcg/game/automation.js';
import {reactionDetails} from '../webpages/apps/tcg/game/engine.js';
import {newRoom,setParticipant,applyRoomCommand,projectGame,roomView} from '../workers/tcg-rooms/src/game-room.js';
const host=['guest:'+'a'.repeat(64)],guest=['guest:'+'b'.repeat(64)];
let serial=0;
const send=(room,seat,action)=>applyRoomCommand(room,seat,{id:'cmd-'+(++serial),revision:room.revision,action}).room;
function started(first,second){let room=setParticipant(newRoom('ABCD23',host),guest).room;[first,second].forEach((deck,seat)=>{room=send(room,seat,{kind:'configure',name:'Seat '+seat,deck});room=send(room,seat,{kind:'ready',ready:true});});return room;}
test('online matches between the preset decks finish using only accepted server commands',()=>{
 const pairs=[[deckPresets[0],deckPresets[1]],[deckPresets[1],deckPresets[0]]],problems=[];let finished=0,total=0,moves=0;
 for(const [a,b]of pairs)for(let round=0;round<4;round++){
  let room=started(a,b),steps=0;const used=new Map();total++;
  while(room.status==='playing'&&steps++<700){
   const game=room.game,seat=decisionOwner(game),key=game.turn+':'+seat;if(!used.has(key))used.set(key,new Set());
   const action=chooseAIAction(game,{used:used.get(key),difficulty:'standard'});if(!action){problems.push('no action at turn '+game.turn);break;}
   if(action.key)used.get(key).add(action.key);
   try{room=send(room,seat,{...action,...action.options});moves++;}catch(error){problems.push('turn '+game.turn+' '+action.kind+': '+error.message);break;}
   for(const viewer of [0,1]){const view=projectGame(room.game,viewer);assert(view.players[1-viewer].hand.every(card=>card===null),'opponent hand hidden');const other=view.players[1-viewer];assert(roomView(room,viewer).players[1-viewer].config===undefined,'opponent deck list stays private');assert(!Array.isArray(other.deck)||other.deck.every(card=>card===null),'opponent deck order stays private');}
  }
  if(room.status==='ended')finished++;
 }
 assert.deepEqual(problems,[],'server rejected a move the computer player chose');
 assert(finished>=total-1,'most matches finish ('+finished+'/'+total+')');
 assert(moves>40);
});
