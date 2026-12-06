import test from 'node:test';
import assert from 'node:assert/strict';
import {deckPresets,catalog} from '../webpages/apps/tcg/shared/cards.js';
import {createGame,attack,defend,legalTargets,endTurn,play,activateAbility,activateReaction,reactionDetails,damagePreview} from '../webpages/apps/tcg/game/engine.js';
const fresh=()=>createGame(deckPresets,()=>.4);
const rich=p=>p.mana={colorless:30,light:30,water:30,fire:30,wind:30,shadow:30};
const strike=(g,c)=>{c.skills.push({id:'skill-radiance',uid:'fixture-'+c.uid,abilityUses:{}});attack(g,c.uid,c.skills.at(-1).uid);};
test('attacking rests immediately; rested blockers need an exception and ready blockers can block repeatedly',()=>{
 const g=fresh(),a=g.players[0].characters[0],b=g.players[1].characters[0];strike(g,a);assert.equal(a.rested,true);b.rested=true;assert.ok(!legalTargets(g).includes(b));b.rested=false;assert.ok(legalTargets(g).includes(b));defend(g,b.uid);assert.equal(b.rested,false);rich(g.players[0]);g.players[0].hand=['lux'];play(g,0);strike(g,g.players[0].characters.at(-1));assert.ok(legalTargets(g).includes(b),'A ready blocker may receive another attack');defend(g,b.uid);assert.throws(()=>attack(g,a.uid,a.skills[0].uid),/cannot attack/);
 g.active=1;strike(g,b);assert.ok(legalTargets(g).includes(a),'Avery explicitly blocks while resting');defend(g,g.players[0].district.uid);endTurn(g);assert.equal(a.rested,false);
});
test('incoming paid reductions are optional, spend only on confirmation and expire after defense',()=>{
 const original=catalog.kaden.abilities;catalog.kaden.abilities=[...original,{id:'test-guard',trigger:'on-incoming-attack',target:'self',cost:{water:1},effects:[{type:'reduce-damage',amount:2}],limit:'none'}];
 try{const g=fresh();rich(g.players[1]);strike(g,g.players[0].characters[0]);const mana=g.players[1].mana.water,ticket=g.pendingReactions.find(t=>t.abilityId==='test-guard'),before=damagePreview(g,g.players[1].district);assert.ok(ticket);assert.equal(g.players[1].mana.water,mana);activateReaction(g,ticket.id);assert.equal(g.players[1].mana.water,mana-1);assert.equal(damagePreview(g,g.players[1].district),Math.max(0,before-2));defend(g,g.players[1].district.uid);assert.equal(reactionDetails(g,ticket.id),null);}finally{catalog.kaden.abilities=original;}
});
test('printed attacks and skills have meaningful positive bonuses and Raymond is Water',()=>{
 for(const d of Object.values(catalog)){if(d.type==='skill')assert.notEqual(d.bonus,0,d.name);for(const a of d.attacks||[])assert.notEqual(a.bonus,0,d.name);}
 const raymond=Object.values(catalog).find(d=>d.name.toLowerCase().startsWith('raymond'));assert.equal(raymond.affinity,'water');assert.ok(raymond.cost.water);
});

test('paid turn-end effects wait for a choice and cannot spend mana automatically',()=>{
 const previous=catalog.avery.abilities;catalog.avery.abilities=[{id:'test-end',trigger:'turn-end',target:'self',cost:{light:1},effects:[{type:'draw',amount:1}],limit:'turn'}];
 try{const g=fresh(),p=g.players[0];rich(p);const hand=p.hand.length,light=p.mana.light;endTurn(g);assert.equal(g.active,0);assert.equal(g.endRequested,true);assert.equal(p.hand.length,hand);assert.equal(p.mana.light,light);activateReaction(g,g.pendingReactions[0].id);assert.equal(p.hand.length,hand+1);assert.equal(p.mana.light,light-1);endTurn(g);assert.equal(g.active,1);assert.equal(g.pendingReactions.length,0);}finally{catalog.avery.abilities=previous;}
});
