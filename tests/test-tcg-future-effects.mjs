import test from 'node:test';import assert from 'node:assert/strict';
import {catalog,deckPresets,cardDatabase} from '../webpages/apps/tcg/shared/cards.js';
import {createGame,play,equip,attack,defend,endTurn,stats,activateAbility,abilityChoices,abilityState,activateReaction} from '../webpages/apps/tcg/game/engine.js';
import {effectTypes,effectTemplate} from '../webpages/apps/tcg/shared/effects.js';
import {effectText} from '../webpages/apps/tcg/shared/effect-text.js';
import {abilityText} from '../webpages/apps/tcg/shared/abilities.js';
import {characterCards,characterTag,galleryURL} from '../webpages/apps/tcg/shared/character-tags.js';
import {choiceVariants} from '../webpages/apps/tcg/game/ai-choices.js';
import {chooseAIAction} from '../webpages/apps/tcg/game/ai.js';
import {emphasizeCard} from '../webpages/apps/tcg/game/card-feedback.js';
const fresh=()=>createGame(deckPresets.slice(0,2),()=>.4),rich=p=>p.mana={colorless:30,light:30,water:30,wind:30,shadow:30,fire:30};
function withAbility(ability,fn){const before=catalog.avery.abilities;catalog.avery.abilities=[ability];try{fn();}finally{catalog.avery.abilities=before;}}
test('all registered effects have generated display text',()=>{for(const type of effectTypes)assert.ok(effectText(effectTemplate(type)).length>4,type);});
test('discard activation validates all cards before spending or drawing and removes distinct original indexes',()=>{
 withAbility({id:'cycle',trigger:'activated',target:'self',cost:{light:1},discardCost:{amount:2,filter:{}},effects:[{type:'draw',amount:3}]},()=>{
  const g=fresh(),p=g.players[0];rich(p);p.hand=['skill-frost','ted','skill-gale'];const before=structuredClone(g),uid=p.leaderUid;
  assert.throws(()=>activateAbility(g,uid,'cycle',{choices:{'discard:0':'0','discard:1':'0'}}),/distinct/);assert.deepEqual(g,before);
  const variants=choiceVariants(abilityChoices(g,uid,catalog.avery.abilities[0]),p);assert.ok(variants.every(v=>v['discard:0']!==v['discard:1']));
  activateAbility(g,uid,'cycle',{choices:{'discard:0':'0','discard:1':'2'}});assert.deepEqual(p.discard.slice(-2),['skill-gale','skill-frost']);assert.equal(p.hand[0],'ted');assert.equal(p.hand.length,4);assert.equal(p.mana.light,29);
 });
});
test('filtered discard costs accept only the configured card type and generate their wording',()=>{
 const ability={id:'spell',trigger:'activated',target:'self',discardCost:{amount:1,filter:{type:'skill'}},effects:[{type:'draw',amount:2}]};withAbility(ability,()=>{
  const g=fresh(),p=g.players[0];p.hand=['ted'];assert.equal(abilityState(g,p.characters[0],ability).enabled,false);p.hand.push('skill-gale');assert.deepEqual(abilityChoices(g,p.leaderUid,ability)[0].options,[['1',catalog['skill-gale'].name]]);assert.match(abilityText(ability),/Discard 1 skill card/);
 });
});
test('discard-only triggered effects remain optional until explicitly selected',()=>{
 const a={id:'trigger-cost',trigger:'on-rest',target:'self',limit:'turn',discardCost:{amount:1,filter:{}},effects:[{type:'draw',amount:2}]};withAbility(a,()=>{const g=fresh(),p=g.players[0];p.hand=['skill-frost'];p.characters[0].skills.push({id:'skill-frost',uid:'fixture',abilityUses:{}});attack(g,p.leaderUid,'fixture');assert.equal(p.hand.length,1);activateReaction(g,g.pendingReactions[0].id,{choices:{'discard:0':'0'}});assert.equal(p.hand.length,2);assert.equal(p.discard.at(-1),'skill-frost');});
});
test('weapons scale after attack through the ordinary effect engine, with a ceiling',()=>{
 const g=fresh(),p=g.players[0],host=p.characters[0];rich(p);p.hand=['weapon-sword','skill-radiance'];play(g,0);equip(g,p.armory[0].uid,host.uid);play(g,0,host.uid);const before=stats(p,host).atk;attack(g,host.uid,host.skills[0].uid);assert.equal(stats(p,host).atk,before);defend(g,g.players[1].district.uid);assert.equal(stats(p,host).atk,Math.min(12,before+3));endTurn(g);endTurn(g);host.tempStats={atk:20};const high=stats(p,host).atk;attack(g,host.uid,host.skills[0].uid);defend(g,g.players[1].district.uid);assert.equal(stats(p,host).atk,high);
});
test('feedback leases keep stacked cards foregrounded until all overlapping cues finish',()=>{
 const classes=new Set(),card={classList:{add:x=>classes.add(x),remove:x=>classes.delete(x)}};const a=emphasizeCard(card),b=emphasizeCard(card);a();assert.ok(classes.has('tcg-feedback-focus'));b();assert.equal(classes.size,0);
});
test('card associations sort and filter complete character galleries, including forms',()=>{
 // Original characters made in the editor may have no site character yet; links that exist must be valid.
 for(const id of new Set(deckPresets.flatMap(d=>[d.district,...d.deck])))assert.ok(catalog[id].characterTags.every(t=>/^C\d+$/.test(t)),catalog[id].name);
 assert.equal(characterTag('c10b'),'C10');const cards=characterCards(Object.values(catalog),'C10');assert.ok(cards.some(c=>c.id==='kiara'));assert.ok(cards.every(c=>c.characterTags.includes('C10')));assert.match(galleryURL('C10','kiara'),/character=C10&card=kiara/);
});
test('AI takes an immediate winning attack before investing in future resources',()=>{
 const g=fresh(),p=g.players[0],enemy=g.players[1];rich(p);p.hand=[];p.characters[0].skills.push({id:'skill-radiance',uid:'win',abilityUses:{}});enemy.characters[0].rested=true;enemy.district.hp=1;assert.equal(chooseAIAction(g).kind,'attack');
});
test('discard costs and free attachments reserve different cards and retain the correct hand index',()=>{
 const ability={id:'discard-attach',trigger:'activated',target:'self',discardCost:{amount:1,filter:{}},effects:[{type:'attach',cardTypes:['skill']}]};withAbility(ability,()=>{
  const g=fresh(),p=g.players[0];p.hand=['ted','skill-frost'];const before=structuredClone(g);assert.throws(()=>activateAbility(g,p.leaderUid,ability.id,{handIndex:1,choices:{'discard:0':'1'}}),/cannot also/);assert.deepEqual(g,before);activateAbility(g,p.leaderUid,ability.id,{handIndex:1,choices:{'discard:0':'0'}});assert.equal(p.characters[0].skills.at(-1).id,'skill-frost');assert.equal(p.discard.at(-1),'ted');assert.equal(p.hand.length,0);
 });
});
