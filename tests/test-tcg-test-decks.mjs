import test from 'node:test';import assert from 'node:assert/strict';
import {cardDatabase,catalog,deckPresets,defaultDeck} from '../webpages/apps/tcg/shared/cards.js';
import {validateDeck,createGame,play,activateAbility,attack,defend,definition,endTurn,damagePreview,activateReaction} from '../webpages/apps/tcg/game/engine.js';
import {deckFromTemplate,deckSections} from '../webpages/apps/tcg/game/deck-selection.js';
import {canAttachSkill} from '../webpages/apps/tcg/shared/mana-identity.js';
import {validateDatabase} from '../webpages/apps/tcg/editor/model.js';
const fresh=(reverse=false)=>createGame(reverse?[deckPresets[1],deckPresets[0]]:deckPresets,()=>.4);
const rich=p=>p.mana={colorless:20,light:20,water:20,fire:20,wind:20,shadow:20};
test('exactly two independent 40-card templates obey copy limits and their own element pools',()=>{
 assert.equal(deckPresets.length,2);validateDatabase(cardDatabase);
 for(const [i,template]of deckPresets.entries()){
  assert.equal(validateDeck(template.deck,template.leader),'');assert.equal(deckSections(template).draw.length,38);assert.equal(template.deck.filter(id=>id===template.leader).length,1);
  const allowed=new Set(['colorless',...(i?['water','wind','shadow']:['light','water','fire'])]);
  const skills=[...new Set(template.deck)].map(id=>catalog[id]).filter(c=>c.type==='skill');
  for(const id of new Set(template.deck)){const card=catalog[id];for(const color of Object.keys(card.cost||{}))assert.ok(allowed.has(color),card.name+' has an off-pool cost');if(card.type==='character')assert.ok(skills.some(s=>canAttachSkill(s,card)),card.name+' needs a compatible attack skill');}
  const draft=deckFromTemplate(template);draft.deck.pop();draft.name='Changed';assert.equal(template.deck.length,39);assert.notEqual(template.name,'Changed');assert.equal(draft.leader,template.leader);assert.equal(draft.district,template.district);
 }
 assert.ok(validateDeck(defaultDeck('kaden'),'kaden')==='');assert.ok(validateDeck(defaultDeck('ted'),'ted')==='');
});
test('Avery heals an ally, creates Light and draws on each allied attack while resting',()=>{
 const g=fresh(),p=g.players[0];rich(p);p.hand=['lux'];play(g,0);const lux=p.characters.find(c=>c.id==='lux');lux.hp=3;p.characters[0].hp=8;
 activateAbility(g,lux.uid,'afterimage');const bodies=p.characters.filter(c=>c.minion);assert.equal(bodies.length,2);assert.equal(definition(bodies[0]).atk,1);
 const light=p.mana.light;activateAbility(g,p.leaderUid,'channel',{targetUid:lux.uid});assert.equal(lux.hp,5);assert.equal(p.characters[0].hp,10);assert.equal(p.mana.light,light+2);
 const hand=p.hand.length;attack(g,bodies[0].uid,'card:minion-strike',{targetCount:1});assert.equal(p.hand.length,hand);activateReaction(g,g.pendingReactions[0].id);assert.equal(p.hand.length,hand+1);defend(g,g.players[1].district.uid);
 attack(g,bodies[1].uid,'card:minion-strike',{targetCount:1});assert.equal(p.hand.length,hand+1);activateReaction(g,g.pendingReactions[0].id);assert.equal(p.hand.length,hand+2);
});
test('constructs are tanky blockers with no printed attack',()=>{
 const g=fresh(true),p=g.players[0];rich(p);activateAbility(g,p.leaderUid,'frostwork');const body=p.characters.find(c=>c.minion),d=definition(body);
 assert.equal(body.hp,5);assert.equal(d.def,2);assert.equal(d.atk,0);assert.equal(d.attacks.length,0);assert.equal(p.deck.length,30);
});
test('Kiara spreads damage and charge, then Kaden detonates it with a Water attack',()=>{
 const g=fresh(true),p=g.players[0],enemy=g.players[1].characters[0];rich(p);p.hand=['kiara','skill-frost'];play(g,0);const kiara=p.characters.find(c=>c.id==='kiara');play(g,0,p.leaderUid);
 const hp=enemy.hp;for(let n=0;n<3;n++){if(n)g.turn++;rich(p);kiara.attacked=false;kiara.rested=false;activateAbility(g,kiara.uid,'electrostasis-pulse');}
 assert.equal(enemy.hp,hp-3);assert.equal(enemy.statuses.find(s=>s.id==='charged').amount,5);
 const skill=p.characters[0].skills[0];attack(g,p.leaderUid,skill.uid,{targetCount:1});const damage=damagePreview(g,enemy);assert.ok(damage>=5);defend(g,enemy.uid);assert.ok(!enemy.statuses.some(s=>s.id==='charged'));
});
test('one Location from hand per turn is enforced before spending mana and resets next turn',()=>{
 const g=fresh(),p=g.players[0];rich(p);p.hand=['site-light','site-water'];play(g,0);const before=structuredClone(g);assert.throws(()=>play(g,0),/one Location/);assert.deepEqual(g,before);
 endTurn(g);endTurn(g);play(g,0);assert.equal(p.locations.length,2);
});
