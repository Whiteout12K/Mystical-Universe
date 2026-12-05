import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../webpages/apps/tcg/shared/cards.js';
import {createGame,attack,defend,damagePreview,activateAbility,endTurn,stats} from '../webpages/apps/tcg/game/engine.js';
import {addStatus,statusLabels} from '../webpages/apps/tcg/shared/modifiers.js';
const fresh=(leader='kiara')=>createGame([{leader,district:'regnum'},{leader:'kaden',district:'agency'}],()=>.4);
test('Kiara has no printed attack and her unnamed pulse builds persistent capped charge',()=>{
 const g=fresh(),p=g.players[0],kiara=p.characters[0],target=g.players[1].characters[0];
 assert.deepEqual(catalog.kiara.cost,{colorless:1,wind:2,shadow:1});assert.equal(catalog.kiara.attacks?.length||0,0);assert(!catalog.kiara.abilities[0].name);
 p.mana={wind:2};activateAbility(g,kiara.uid,'electrostasis-pulse');assert.equal(target.statuses[0].amount,2);
 addStatus(target,{id:'charged',amount:9,turns:1},kiara);assert.equal(target.statuses[0].amount,5);endTurn(g);assert(target.statuses.some(s=>s.id==='charged'&&s.amount===5));assert(statusLabels(target).includes('Charged 5/5'));
});
test('five Charged stacks add exactly five to Water attack preview and resolution, then clear',()=>{
 const g=fresh('kaden'),source=g.players[0].characters[0],target=g.players[1].district;
 const original=catalog.kaden.attacks;catalog.kaden.attacks=[{id:'test-water',name:'Water',affinity:'water',bonus:0}];
 try{addStatus(target,{id:'charged',amount:5,turns:1},source);attack(g,source.uid,'card:test-water');const expected=Math.max(0,g.pending.power+5-stats(g.players[1],target).def),before=target.hp;assert.equal(damagePreview(g,target),expected);defend(g,target.uid);assert.equal(before-target.hp,expected);assert(!target.statuses.some(s=>s.id==='charged'));}finally{catalog.kaden.attacks=original;}
});
test('Kiara pulse deals damage and applies Charged instead of Electrocute',()=>{
 const g=fresh(),p=g.players[0],kiara=p.characters[0],target=g.players[1].characters[0],before=target.hp;p.mana={wind:2};activateAbility(g,kiara.uid,'electrostasis-pulse');assert.equal(target.hp,before-2);assert(kiara.rested);assert.equal(target.statuses[0].id,'charged');assert.equal(target.statuses[0].amount,2);assert(!target.statuses.some(s=>s.id==='electrocute'));endTurn(g);assert.equal(target.hp,before-2);
});
test('Water converts Electrocute to Frozen only after dealing damage',()=>{
 const g=fresh('kaden'),source=g.players[0].characters[0],target=g.players[1].district,original=catalog.kaden.attacks;catalog.kaden.attacks=[{id:'test-water',name:'Water',affinity:'water',bonus:0}];
 try{addStatus(target,{id:'electrocute',amount:1,turns:2},source);attack(g,source.uid,'card:test-water');defend(g,target.uid);assert(!target.statuses.some(s=>s.id==='electrocute'));assert(target.statuses.some(s=>s.id==='frozen'&&s.turns===1));}finally{catalog.kaden.attacks=original;}
});
test('Soul Corridor recovers a real discarded character, heals and respects its turn limit',()=>{
 const g=fresh(),p=g.players[0],kiara=p.characters[0];kiara.hp-=3;p.discard=['ted'];p.mana={shadow:4};activateAbility(g,kiara.uid,'soul-corridor',{choices:{0:'ted'}});assert(p.hand.includes('ted'));assert.deepEqual(p.discard,[]);assert.equal(kiara.hp,catalog.kiara.hp-1);assert.equal(p.mana.shadow,2);assert.throws(()=>activateAbility(g,kiara.uid,'soul-corridor',{choices:{0:'ted'}}));
});
