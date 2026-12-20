import test from 'node:test';
import assert from 'node:assert/strict';
import {deckPresets,catalog} from '../webpages/apps/tcg/shared/cards.js';
import {createGame,restoreGame,attack,defend,defenseOptions,blockCost,legalTargets,endTurn,play,activateAbility,activateReaction,reactionDetails,damagePreview} from '../webpages/apps/tcg/game/engine.js';
import {newRoom,setParticipant,applyRoomCommand,projectGame} from '../workers/tcg-rooms/src/game-room.js';
const fresh=()=>createGame(deckPresets.slice(0,2),()=>.4);
const rich=p=>p.mana={colorless:30,light:30,water:30,fire:30,wind:30,shadow:30};
const strike=(g,c)=>{c.skills.push({id:'skill-radiance',uid:'fixture-'+c.uid,abilityUses:{}});attack(g,c.uid,c.skills.at(-1).uid);};
test('attacking rests immediately; rested blockers need an exception and ready blockers can block repeatedly',()=>{
 const g=fresh(),a=g.players[0].characters[0],b=g.players[1].characters[0];g.players[1].mana={colorless:1};strike(g,a);assert.equal(a.rested,true);b.rested=true;assert.ok(!legalTargets(g).includes(b));b.rested=false;assert.ok(legalTargets(g).includes(b));defend(g,b.uid);assert.equal(b.rested,false);rich(g.players[0]);g.players[0].hand=['lux'];play(g,0);strike(g,g.players[0].characters.at(-1));assert.ok(legalTargets(g).includes(b),'A ready blocker may receive another attack');defend(g,b.uid);assert.throws(()=>attack(g,a.uid,a.skills[0].uid),/cannot attack/);
 g.active=1;strike(g,b);assert.ok(legalTargets(g).includes(a),'Avery explicitly blocks while resting');defend(g,g.players[0].district.uid);endTurn(g);assert.equal(a.rested,false);
});

test('repeat defense prices are per card, payable with any mana, and apply in online rooms',()=>{
 const initial=fresh(),p=initial.players[1],card=p.characters[0],ally={...structuredClone(card),uid:'second-copy',leader:false};
 card.hp=40;ally.hp=40;p.characters.push(ally);p.mana={water:2,wind:1};
 const room=setParticipant(newRoom('ABCD23',['host']),['guest']).room;
 room.status='playing';room.game=initial;
 let online=room,local=restoreGame(initial);
 const open=g=>{const attacker=g.players[0].characters[0];attacker.attacked=false;attacker.rested=false;strike(g,attacker);};
 function block(uid,amount,blockPayment,id){
  open(local);open(online.game);
  const expected=local.players[1].characters.find(c=>c.uid===uid);
  assert.equal(blockCost(local,expected),amount);
  const preview=projectGame(online.game,1).online.defense.find(choice=>choice.uid===uid);
  assert.deepEqual(preview,{uid,cost:amount,forced:false});
  const send=payment=>applyRoomCommand(online,1,{id,revision:online.revision,action:{kind:'defend',uid,blockPayment:payment}}).room;
  const before=JSON.stringify(online);
  assert.throws(()=>send({water:amount+1}),/valid mana payment/);
  assert.equal(JSON.stringify(online),before);
  online=send(blockPayment);
  defend(local,uid,{blockPayment});
  assert.deepEqual(local.players[1].mana,online.game.players[1].mana);
  assert.equal(blockCost(local,expected),amount+1);
  assert.equal(blockCost(online.game,online.game.players[1].characters.find(c=>c.uid===uid)),amount+1);
 }
 block(card.uid,0,{},'first');
 block(card.uid,1,{wind:1},'second');
 block(ally.uid,0,{},'other');
 block(card.uid,2,{water:2},'third');
 assert.deepEqual(local.players[1].mana,{water:0,wind:0});
 local=restoreGame(JSON.parse(JSON.stringify(local)));
 assert.equal(blockCost(local,local.players[1].characters[0]),3);
 endTurn(local);endTurn(local);
 assert.equal(blockCost(local,local.players[1].characters[0]),0);
});

test('a multi-hit attack cannot reuse a blocker and reaches the district when no block is affordable',()=>{
 const g=fresh(),own=g.players[0],enemy=g.players[1],leader=enemy.characters[0],attacker=own.characters[0];
 enemy.mana={};enemy.district.blockTurn=g.turn;enemy.district.blocksThisTurn=1;
 strike(g,attacker);g.pending.remaining=2;
 defend(g,leader.uid);
 assert(!legalTargets(g).includes(leader));
 assert.deepEqual(defenseOptions(g).map(({card,cost,forced})=>[card.uid,cost,forced]),[[enemy.district.uid,0,true]]);
 const hp=enemy.district.hp;
 defend(g,enemy.district.uid);
 assert.equal(enemy.district.blocksThisTurn,1);
 assert(enemy.district.hp<hp);
 assert.equal(g.pending,null);
});
test('incoming paid reductions are optional, spend only on confirmation and expire after defense',()=>{
 const original=catalog.kaden.abilities;catalog.kaden.abilities=[...original,{id:'test-guard',trigger:'on-incoming-attack',target:'self',cost:{water:1},effects:[{type:'reduce-damage',amount:2}],limit:'none'}];
 try{const g=fresh();rich(g.players[1]);strike(g,g.players[0].characters[0]);const mana=g.players[1].mana.water,ticket=g.pendingReactions.find(t=>t.abilityId==='test-guard'),before=damagePreview(g,g.players[1].district);assert.ok(ticket);assert.equal(g.players[1].mana.water,mana);activateReaction(g,ticket.id);assert.equal(g.players[1].mana.water,mana-1);assert.equal(damagePreview(g,g.players[1].district),Math.max(0,before-2));defend(g,g.players[1].district.uid);assert.equal(reactionDetails(g,ticket.id),null);}finally{catalog.kaden.abilities=original;}
});

test('paid turn-end effects wait for a choice and cannot spend mana automatically',()=>{
 const previous=catalog.avery.abilities;catalog.avery.abilities=[{id:'test-end',trigger:'turn-end',target:'self',cost:{light:1},effects:[{type:'draw',amount:1}],limit:'turn'}];
 try{const g=fresh(),p=g.players[0];rich(p);const hand=p.hand.length,light=p.mana.light;endTurn(g);assert.equal(g.active,0);assert.equal(g.endRequested,true);assert.equal(p.hand.length,hand);assert.equal(p.mana.light,light);activateReaction(g,g.pendingReactions[0].id);assert.equal(p.hand.length,hand+1);assert.equal(p.mana.light,light-1);endTurn(g);assert.equal(g.active,1);assert.equal(g.pendingReactions.length,0);}finally{catalog.avery.abilities=previous;}
});
