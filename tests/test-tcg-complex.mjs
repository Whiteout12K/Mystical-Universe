import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,defaultDeck} from '../webpages/apps/tcg/shared/cards.js';
import {createGame,play,pay,equip,attack,defend,endTurn,stats,rest,summonBlessing,activateAbility,abilityState,abilityTargets,abilityChoices,summonCandidates,damagePreview,legalTargets} from '../webpages/apps/tcg/game/engine.js';
import {addStatus,shieldValue} from '../webpages/apps/tcg/shared/modifiers.js';

const mana=()=>Object.fromEntries(['colorless','light','shadow','fire','water','wind','earth'].map(k=>[k,100]));
function duel(leader='avery',other='kaden'){
 const config=[leader,other].map((id,i)=>{const deck=defaultDeck();if(!deck.includes(id))deck[0]=id;return {name:'Player '+(i+1),leader:id,district:i?'agency':'regnum',deck};});
 const g=createGame(config,()=>.4);g.players[0].mana=mana();return g;
}
function cast(g,id,options={}){
 const p=g.players[g.active];p.mana=mana();p.hand.push(id);play(g,p.hand.length-1,options.targetUid,options);
 return [...p.characters,...p.locations,...p.armory,...p.characters.flatMap(c=>c.skills)].findLast(c=>c.id===id);
}
function gear(g,id,host){const item=cast(g,id);equip(g,item.uid,host.uid);return item;}
// Combat-only fixtures seed attachments; attachment legality has its own matrix tests.
function strike(g,host,id='skill-gale',options){const p=g.players[g.active];p.mana=mana();assert(pay(p.mana,catalog[id].cost));const skill={id,uid:'combat-fixture-'+host.uid+'-'+host.skills.length,abilityUses:{},summonWindow:true};host.skills.push(skill);attack(g,host.uid,skill.uid,options);return skill;}


test('lethal Burn ends the game before mana production or drawing and stops a multi-target attack on victory',()=>{
 const g=duel(),enemy=g.players[1],before=enemy.deck.length;enemy.characters[0].hp=2;addStatus(enemy.characters[0],{id:'burn',amount:3,turns:2},g.players[0].characters[0]);enemy.mana={water:90};const logged=g.log.length;endTurn(g);assert.equal(g.winner,0);assert.equal(enemy.deck.length,before);assert.ok(!g.log.slice(logged).some(l=>/produces/.test(l.message||'')),'no turn-start mana production after the lethal tick');assert.equal(enemy.mana.water>=90,false,'last turn’s mana is gone');assert.match(g.log.at(-1).message,/wins/);
 const h=duel('pyrus');h.players[1].district.hp=1;attack(h,h.players[0].characters[0].uid,'card:inferno-raine');defend(h,h.players[1].district.uid);assert.equal(h.winner,0);assert.equal(h.pending,null);
});

test('Frozen prevents attacks and abilities for the next owned turn; River cleanses and heals',()=>{
 const g=duel('kaden'),host=g.players[0].characters[0],victim=g.players[1].characters[0];activateAbility(g,host.uid,'ice-lock',{targetUid:victim.uid});endTurn(g);assert(victim.statuses.some(s=>s.id==='frozen'));assert.throws(()=>rest(g,victim.uid),/Frozen/);assert.throws(()=>attack(g,victim.uid),/cannot attack/);
 const river=cast(g,'river');victim.hp=3;addStatus(victim,{id:'burn',amount:3,turns:2},host);activateAbility(g,river.uid,'purifying-flow',{targetUid:victim.uid});assert.deepEqual(victim.statuses,[]);assert.equal(victim.hp,5);assert(!victim.attacked);endTurn(g);endTurn(g);assert(!victim.attacked);assert.equal(victim.statuses.length,0);
});

test('invalid repeated searches and multi-card chosen discards reject the entire activation',()=>{
 const d=catalog.ted,old=d.abilities;try{
  d.abilities=[{id:'double',trigger:'activated',cost:{earth:2},effects:[{type:'draw',amount:1},{type:'search',filter:{type:'equipment'}},{type:'search',filter:{type:'equipment'}}]}];
  const g=duel('ted'),p=g.players[0],host=p.characters[0];p.deck=['weapon-sword'];const before=JSON.stringify(p);assert.throws(()=>activateAbility(g,host.uid,'double',{choices:{1:'weapon-sword',2:'weapon-sword'}}),/available/);assert.equal(JSON.stringify(p),before);
  d.abilities=[{id:'bad-discard',trigger:'activated',cost:{earth:2},effects:[{type:'draw',amount:1},{type:'discard',amount:2}]}];assert.throws(()=>activateAbility(g,host.uid,'bad-discard',{choices:{1:'0'}}),/one card/);assert.equal(JSON.stringify(p),before);
 }finally{d.abilities=old;}
});

