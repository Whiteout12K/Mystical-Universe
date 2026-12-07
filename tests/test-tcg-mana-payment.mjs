import test from 'node:test';
import assert from 'node:assert/strict';
import {paymentPlan,preferredPayment} from '../webpages/apps/tcg/shared/mana-payment.js';
import {createGame,play,equip,activateAbility} from '../webpages/apps/tcg/game/engine.js';
import {effectDefinitions,effectTypes,effectTemplate,effectGroups} from '../webpages/apps/tcg/shared/effects.js';
import {effectOptions} from '../webpages/apps/tcg/shared/rules.js';
import {automatedPlayer,decisionOwner} from '../webpages/apps/tcg/game/automation.js';
const game=()=>createGame([{leader:'avery',district:'regnum'},{leader:'kaden',district:'agency'}],()=>.4);
test('exact mana allocation preserves chosen colors and cannot substitute for required elements',()=>{
 const pool={colorless:1,water:3,light:2};assert.deepEqual(paymentPlan(pool,{water:1,colorless:2},{water:3}).remaining,{colorless:1,water:0,light:2});
 for(const chosen of [{light:3},{water:1},{water:4},{water:1.5,light:1.5},{water:-1,light:4},{water:1,light:1,other:1}])assert.equal(paymentPlan(pool,{water:1,colorless:2},chosen),null);
 assert.deepEqual(pool,{colorless:1,water:3,light:2});
 assert.deepEqual(preferredPayment({water:2,light:2},{colorless:2},[{light:2}]),{water:2});
});
test('card play and equipment commit the selected mana atomically',()=>{
 const g=game(),p=g.players[0];p.hand=['site-water'];p.mana={water:3,light:3};
 const before=structuredClone(g);assert.throws(()=>play(g,0,'',{payment:{water:99}}));assert.deepEqual(g,before);
 const cost=Object.values((cardCost('site-water'))).reduce((a,b)=>a+b,0);play(g,0,'',{payment:{water:cost}});assert.equal(p.mana.light,3);assert.equal(p.mana.water,3-cost);
 p.hand=['artifact-aegis'];play(g,0);p.mana={earth:4,light:4};const price=cardCost('artifact-aegis'),payment={earth:price.earth||0,light:(price.colorless||0)+(price.light||0)};equip(g,p.armory[0].uid,p.characters[0].uid,{payment});assert.equal(p.characters[0].equipment.length,1);
});
import {catalog} from '../webpages/apps/tcg/shared/cards.js';
const cardCost=id=>catalog[id].cost;
test('invalid ability payment spends nothing and does not consume the ability',()=>{
 const g=game(),p=g.players[0];p.characters[0].summonWindow=true;p.mana={light:2};
 const before=structuredClone(g);assert.throws(()=>activateAbility(g,p.characters[0].uid,'channel',{payment:{light:1}}));assert.deepEqual(g,before);
});
test('one effect registry supplies every editor type, family and independent template',()=>{
 assert.deepEqual(effectOptions,effectTypes);assert.equal(new Set(effectGroups.flatMap(g=>g.items)).size,effectTypes.length);
 for(const type of effectTypes){assert.ok(effectDefinitions[type].label);const template=effectTemplate(type);assert.equal(template.type,type);assert.deepEqual(Object.keys(template).filter(k=>k!=='type').sort(),effectDefinitions[type].fields.filter(k=>!['type','target'].includes(k)).sort());}
 const a=effectTemplate('mana');a.amounts.colorless=20;assert.equal(effectTemplate('mana').amounts.colorless,1);
});
test('Auto follows the decision owner, persists against AI, and never takes the other local player',()=>{
 const g=game(),autoPlayers=new Set([0]);assert.equal(automatedPlayer(g,{autoPlayers}),0);g.active=1;assert.equal(automatedPlayer(g,{autoPlayers}),null);assert.equal(automatedPlayer(g,{autoPlayers,ai:true}),1);
 g.pending={};assert.equal(decisionOwner(g),0);assert.equal(automatedPlayer(g,{autoPlayers,ai:true}),0);g.pending=null;g.active=0;assert.equal(automatedPlayer(g,{autoPlayers,ai:true}),0);
 autoPlayers.clear();assert.equal(automatedPlayer(g,{autoPlayers,ai:true}),null);g.winner=0;assert.equal(automatedPlayer(g,{autoPlayers,ai:true}),null);
});

test('paid abilities honor allocation and reject invalid payment before consuming a use',()=>{
 const original=catalog.avery.abilities;catalog.avery.abilities=[...original,{id:'payment-check',trigger:'activated',cost:{colorless:1,light:1},effects:[{type:'shield',amount:2}]}];
 try{const g=game(),p=g.players[0],host=p.characters[0];p.mana={light:3,water:3};const before=structuredClone(g);
  assert.throws(()=>activateAbility(g,host.uid,'payment-check',{payment:{water:2}}));assert.deepEqual(g,before);
  activateAbility(g,host.uid,'payment-check',{payment:{light:2}});assert.deepEqual(p.mana,{light:1,water:3});assert.equal(host.abilityUses['payment-check'],g.turn);
 }finally{catalog.avery.abilities=original;}
});
