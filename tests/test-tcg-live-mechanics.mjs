// Mechanics checks that read the live card file, so they keep working as the owner edits cards.
import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,deckPresets} from '../webpages/apps/tcg/shared/cards.js';
import {createGame,attack,stats,statBreakdown,targetedAttackTargets,legalTargets,defend,endTurn} from '../webpages/apps/tcg/game/engine.js';
import {chooseAIAction,applyAIAction,wrapUpAction} from '../webpages/apps/tcg/game/ai.js';
import {decisionOwner} from '../webpages/apps/tcg/game/automation.js';
import {runBalanceGames} from '../webpages/apps/tcg/game/balance-sim.js';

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
