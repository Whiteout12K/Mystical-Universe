import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../webpages/apps/tcg/shared/cards.js';
import {createGame,attack,defend,damagePreview,activateAbility,endTurn,stats} from '../webpages/apps/tcg/game/engine.js';
import {addStatus,statusLabels} from '../webpages/apps/tcg/shared/modifiers.js';
const fresh=(leader='kiara')=>createGame([{leader,district:'regnum'},{leader:'kaden',district:'agency'}],()=>.4);

test('five Charged stacks add exactly five to Water attack preview and resolution, then clear',()=>{
 const g=fresh('kaden'),source=g.players[0].characters[0],target=g.players[1].district;
 const original=catalog.kaden.attacks;catalog.kaden.attacks=[{id:'test-water',name:'Water',affinity:'water',bonus:0}];
 try{addStatus(target,{id:'charged',amount:5,turns:1},source);attack(g,source.uid,'card:test-water');const expected=Math.max(0,g.pending.power+5-stats(g.players[1],target).def),before=target.hp;assert.equal(damagePreview(g,target),expected);defend(g,target.uid);assert.equal(before-target.hp,expected);assert(!target.statuses.some(s=>s.id==='charged'));}finally{catalog.kaden.attacks=original;}
});

test('Water converts Electrocute to Frozen only after dealing damage',()=>{
 const g=fresh('kaden'),source=g.players[0].characters[0],target=g.players[1].district,original=catalog.kaden.attacks;catalog.kaden.attacks=[{id:'test-water',name:'Water',affinity:'water',bonus:0}];
 try{addStatus(target,{id:'electrocute',amount:1,turns:2},source);attack(g,source.uid,'card:test-water');defend(g,target.uid);assert(!target.statuses.some(s=>s.id==='electrocute'));assert(target.statuses.some(s=>s.id==='frozen'&&s.turns===1));}finally{catalog.kaden.attacks=original;}
});

