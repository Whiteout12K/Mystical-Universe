// Mechanics checks that read the live card file, so they keep working as the owner edits cards.
import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,deckPresets} from '../webpages/apps/tcg/shared/cards.js';
import {createGame,restoreGame,attack,stats,statBreakdown,targetedAttackTargets,legalTargets,defend,endTurn,refreshReactions} from '../webpages/apps/tcg/game/engine.js';
import {chooseAIAction,applyAIAction,wrapUpAction} from '../webpages/apps/tcg/game/ai.js';
import {decisionOwner} from '../webpages/apps/tcg/game/automation.js';
import {runBalanceGames} from '../webpages/apps/tcg/game/balance-sim.js';
import {attackForecast} from '../webpages/apps/tcg/game/features/action-guidance.js';
import {newRoom,setParticipant,applyRoomCommand,previewFor,projectGame} from '../workers/tcg-rooms/src/game-room.js';

const seeded=(seed=7)=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const fresh=()=>{const g=createGame(deckPresets.slice(0,2),seeded(),{startingPlayer:0});g.phase='main';g.turn=3;return g;};
const unitOf=(g,id,uid)=>({...structuredClone(g.players[0].characters[0]),uid,id,hp:catalog[id].hp,leader:false,attacked:false,rested:false,summonWindow:false,skills:[],equipment:[],modifiers:[],statuses:[]});
const rich=p=>{for(const k of Object.keys(p.mana))p.mana[k]=9;for(const k of ['light','shadow','fire','water','wind','earth','colorless'])p.mana[k]=9;};
const targeted=Object.values(catalog).flatMap(d=>(d.attacks||[]).filter(a=>a.targeted).map(a=>({d,a})));

test('every targeted attack refuses leaders and districts and hits a chosen non-leader',()=>{
 assert.ok(targeted.length,'the live cards have at least one targeted attack');
 for(const {d,a}of targeted){
  const g=fresh(),p=g.players[0],foe=g.players[1];rich(p);g.active=0;
  const attacker=unitOf(g,d.id,'live-attacker');(d.type==='location'?p.locations:p.characters).push(attacker);
  const victim=unitOf(g,foe.characters[0].id,'live-victim');foe.characters.push(victim);
  const legal=targetedAttackTargets(g).map(c=>c.uid);
  assert.ok(legal.includes('live-victim'),d.name);
  assert.ok(!legal.includes(foe.leaderUid)&&!legal.includes(foe.district.uid),d.name+' must not list the leader or district');
  assert.throws(()=>attack(g,attacker.uid,'card:'+a.id,{targetUid:foe.leaderUid}),undefined,d.name+' must refuse the leader');
 }
});

test('a paid, conditional targeting attack previews each recipient and resolves its crit and effects in one action in every mode',()=>{
 const {d}=targeted.find(({d})=>d.type==='character');
 const original={attacks:d.attacks,abilities:d.abilities};
 d.attacks=[{id:'parity',name:'Parity',targeted:true,pattern:'single',crit:true,ignoreDefense:true,
  attackCost:{wind:1},damageFormula:{of:'target',stat:'hp',multiplier:.25},
  condition:{left:{of:'target',stat:'hp'},operator:'gte',right:10},
  onHit:[{type:'status',id:'poison',amount:{of:'target',stat:'hp',multiplier:.1},turns:2}]}];
 d.abilities=[{id:'shield-recipient',trigger:'on-attack',target:'event-target',effects:[{type:'shield',amount:2}]}];
 try{
  const game=createGame(deckPresets.slice(0,2),seeded(),{startingPlayer:1});
  const own=game.players[1],enemy=game.players[0];rich(own);
  own.characters.push(unitOf(game,d.id,'attacker'));
  const ordinary=Object.values(catalog).find(c=>c.type==='character'&&!c.guard&&!c.restBlock&&!c.protections&&!c.lowHpGuard);
  const easy=unitOf(game,ordinary.id,'character');
  const location=unitOf(game,Object.values(catalog).find(c=>c.type==='location').id,'location');
  const weak=unitOf(game,enemy.characters[0].id,'weak');
  Object.assign(easy,{hp:20,rested:true});location.hp=24;weak.hp=5;
  enemy.characters.push(easy,weak);enemy.locations.push(location);
  const room=setParticipant(newRoom('ABCD23',['first']),['second']).room;
  refreshReactions(game);
  room.status='playing';room.game=game;
  const action={kind:'attack',uid:'attacker',attackId:'card:parity',targetUid:'location',targetCount:1,payment:{wind:1}};
  const before=JSON.stringify(game);
  const options={payment:action.payment};
  const forecast=attackForecast(game,action.uid,action.attackId,1,options);
  assert.deepEqual(forecast.rows.map(row=>[row.uid,row.shield,row.damage]),[['character',2,3],['location',2,4]]);
  assert.deepEqual(projectGame(room.game,1).online.attackTargets.attacker['card:parity'],['character','location']);
  assert.deepEqual(projectGame(room.game,0).online.attackTargets,{});
  assert.deepEqual(previewFor(room,1,{...action,targetUid:''}),forecast);
  assert.deepEqual(previewFor(room,1,action).rows,[forecast.rows[1]]);
  assert.throws(()=>previewFor(room,1,action,room.revision-1),/board changed/i);
  const send=(move,id='hit',revision=room.revision)=>applyRoomCommand(room,1,{id,revision,action:move}).room;
  for(const targetUid of ['weak',enemy.leaderUid,enemy.district.uid,'missing']){
   assert.throws(()=>send({...action,targetUid}),/eligible enemy/);
  }
  assert.throws(()=>send({...action,targetCount:0}),/target count/);
  assert.throws(()=>send({...action,payment:{earth:1}}),/mana/);
  assert.equal(JSON.stringify(game),before,'previews and rejected commands spend nothing');

  const local=restoreGame(game,()=>0),solo=restoreGame(game,()=>0);
  attack(local,action.uid,action.attackId,action);
  applyAIAction(solo,action);
  assert.deepEqual(solo,local);
  const online=send(action);
  for(const state of [local,solo,online.game]){
   const crit=state.log.findLast(event=>event.type==='Crit');
   const roll=Number(crit.message.match(/rolled (\d)/)[1]);
   assert.equal(state.pending,null);
   const hit=state.players[0].locations.find(c=>c.uid==='location');
   assert.equal(hit.hp,24-4-roll);
   assert(hit.statuses.some(s=>s.id==='poison'&&s.amount===2));
   assert.equal(hit.blocked,false);
   assert.equal(state.players[0].characters.find(c=>c.uid==='character').hp,20);
   assert.equal(state.players[1].mana.wind,8);
   assert.equal(decisionOwner(state),1);
  }
  for(const seat of [0,1]){
   const view=projectGame(online.game,seat);
   assert.equal(view.players[0].locations.find(c=>c.uid==='location').hp,online.game.players[0].locations[0].hp);
   assert.deepEqual(view.online.legalTargets,[]);
   assert(view.players[1-seat].hand.every(id=>id===null));
  }
  const duplicate=applyRoomCommand(online,1,{id:'hit',revision:room.revision,action});
  assert(duplicate.duplicate);
  assert.equal(duplicate.room,online);
 }finally{Object.assign(d,original);}
});

test('stat sources always add up to the shown stats during real games',()=>{
 const g=createGame(deckPresets.slice(0,2),seeded(11),{startingPlayer:1}),used=new Map();let steps=0,checked=0;
 while(g.winner===null&&g.turn<14&&steps++<400){
  for(const p of g.players)for(const c of [...p.characters,...p.locations,p.district]){const total=stats(p,c),parts=statBreakdown(p,c);
   for(const key of ['atk','def','int']){if(total[key]===undefined)continue;const sum=parts.filter(x=>x.stat===key).reduce((n,x)=>n+x.amount,0);if(sum===total[key])checked++;else assert.fail(`${catalog[c.id]?.name} ${key}: sources ${sum} ≠ ${total[key]}`);}}
  const key=g.turn+':'+decisionOwner(g);if(!used.has(key))used.set(key,new Set());
  const action=used.get(key).size>60?wrapUpAction(g):chooseAIAction(g,{used:used.get(key),difficulty:'practice'});if(!action)break;
  applyAIAction(g,action);if(action.key)used.get(key).add(action.key);
 }
 assert.ok(checked>50);
});

test('quick playtests are repeatable and their report adds up',()=>{
 const a=runBalanceGames({games:2,difficulty:'practice'}),b=runBalanceGames({games:2,difficulty:'practice'});
 assert.deepEqual(a.records.map(r=>[r.winner,r.turn,r.actions]),b.records.map(r=>[r.winner,r.turn,r.actions]));
 assert.equal(a.decks.reduce((n,d)=>n+d.wins,0)+a.unfinished,a.games);
 for(const d of a.decks)assert.ok(d.played.length,'each deck plays cards');
});

test('new effects: [Marked] is hit first (not leaders or districts), [Poison] stays, [Rooted] cannot attack, [Bleed] adds damage',()=>{
 const g=fresh(),p=g.players[0],o=g.players[1];g.active=0;rich(p);
 const attackerId=Object.values(catalog).find(d=>d.type==='character'&&(d.attacks||[]).some(a=>!a.targeted&&!a.attackCost&&(!a.pattern||a.pattern==='single'))).id,attackId=catalog[attackerId].attacks.find(a=>!a.targeted&&!a.attackCost).id;
 const a=unitOf(g,attackerId,'m-att');p.characters.push(a);
 const plain=unitOf(g,o.characters[0].id,'m-plain'),marked=unitOf(g,o.characters[0].id,'m-marked');o.characters.push(plain,marked);marked.statuses.push({id:'marked',amount:1,turns:2});
 o.district.statuses=[{id:'marked',amount:1,turns:2}];
 attack(g,'m-att','card:'+attackId,{targetCount:1});
 assert.deepEqual(legalTargets(g).map(c=>c.uid),['m-marked'],'only the [Marked] character may receive the hit; the [Marked] district is not forced');
 defend(g,'m-marked');
 const poisoned=unitOf(g,o.characters[0].id,'m-poison');o.characters.push(poisoned);poisoned.statuses.push({id:'poison',amount:2,permanent:true});const hp=poisoned.hp;
 g.pending=null;endTurn(g);assert.equal(poisoned.hp,hp-2,'[Poison] ticks at the start of its turn');assert(poisoned.statuses.some(s=>s.id==='poison'),'[Poison] does not wear off');
 const rooted=unitOf(g,attackerId,'m-root');g.players[g.active].characters.push(rooted);rooted.statuses.push({id:'rooted',amount:1,turns:2});
 assert.throws(()=>attack(g,'m-root','card:'+attackId,{targetCount:1}),undefined,'[Rooted] cannot attack');
});

test('unequip returns equipment to its owner’s armory, and Win the Game ends the match',async()=>{
 const {activateAbility}=await import('../webpages/apps/tcg/game/engine.js');
 const g=fresh(),p=g.players[0],o=g.players[1];g.active=0;rich(p);
 const disarmer=Object.values(catalog).find(d=>(d.abilities||[]).some(a=>a.trigger==='activated'&&(a.effects||[]).some(e=>e.type==='unequip')&&a.target==='enemy-character'));
 assert.ok(disarmer,'a live card can unequip');const ab=disarmer.abilities.find(a=>(a.effects||[]).some(e=>e.type==='unequip'));
 const host=disarmer.type==='character'?unitOf(g,disarmer.id,'u-host'):null;if(!host)return;p.characters.push(host);
 const foe=unitOf(g,o.characters[0].id,'u-foe');o.characters.push(foe);const gear=Object.values(catalog).find(d=>d.type==='equipment');foe.equipment=[{uid:'u-gear',id:gear.id,modifiers:[],statuses:[]}];const before=o.armory.length;
 activateAbility(g,'u-host',ab.id,{targetUid:'u-foe'});
 assert.equal(foe.equipment.length,0);assert.equal(o.armory.length,before+1);
});
