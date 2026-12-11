import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {catalog,deckPresets} from '../webpages/apps/tcg/shared/cards.js';
import {createGame,play,attack,defend,activateAbility,attackPower,damagePreview,endTurn,statusLabels,activateReaction} from '../webpages/apps/tcg/game/engine.js';
import {elementBonus,addModifier} from '../webpages/apps/tcg/shared/modifiers.js';
import {elementEffectTypes,hasCardEffect,elementTakenBonus,elementResistance} from '../webpages/apps/tcg/shared/element-effects.js';
import {effectTemplate} from '../webpages/apps/tcg/shared/effects.js';
import {effectText} from '../webpages/apps/tcg/shared/effect-text.js';
import {inspectDeck} from '../webpages/apps/tcg/game/features/deck-insights.js';
import {effectDiagnostics} from '../webpages/apps/tcg/editor/validation.js';

function fixture(effects,run,{target='self'}={}) {
 const original=catalog.avery.abilities;
 catalog.avery.abilities=[{id:'fixture',trigger:'activated',target,limit:'turn',cost:{light:1},effects}];
 try {
  const g=createGame(deckPresets.slice(0,2),()=>.4),p=g.players[0],c=p.characters[0];p.mana={light:20,water:20,wind:20,fire:20,shadow:20,colorless:20};
  p.hand=['skill-frost'];play(g,0,c.uid);run(g,p,c);
 }finally{catalog.avery.abilities=original;}
}
const effect=(type,affinity='water',amount=2,duration='next-turn')=>({type,affinity,amount,duration});

test('every element effect has editor defaults and complete generated wording',()=>{
 for(const type of elementEffectTypes){const e=effectTemplate(type);assert(e.affinity);assert(Number.isInteger(e.amount));assert.match(effectText(e),/damage/);assert.match(effectText(e),/\[/);}
});
test('element boost and weakening change only matching attacks and clamp at zero',()=>{
 fixture([effect('element-buff'),effect('element-weaken','fire',20)],(g,p,c)=>{
  const water={affinity:'water',bonus:1},fire={affinity:'fire',bonus:1},light={affinity:'light',bonus:1},before=attackPower(p,c,water),unchanged=attackPower(p,c,light);
  activateAbility(g,c.uid,'fixture');assert.equal(attackPower(p,c,water),before+2);assert.equal(attackPower(p,c,fire),0);assert.equal(attackPower(p,c,light),unchanged);
  assert(statusLabels(c).some(l=>/Water Boost/.test(l)));assert(statusLabels(c).some(l=>/Fire Weakened/.test(l)));
 });
});
test('matching vulnerability affect both forecast and actual attack damage',()=>{
 for(const [type,delta]of [['element-vulnerable',2]]){
  let baseline;
  fixture([], (g,p,c)=>{attack(g,c.uid,c.skills[0].uid);baseline=damagePreview(g,g.players[1].district);});
  fixture([effect(type)],(g,p,c)=>{const target=g.players[1].district;activateAbility(g,c.uid,'fixture',{targetUid:target.uid});attack(g,c.uid,c.skills[0].uid);const preview=damagePreview(g,target),hp=target.hp;assert.equal(preview,Math.max(0,baseline+delta));defend(g,target.uid);assert.equal(hp-target.hp,preview);},{target:'enemy'});
 }
});
test('a different element ignores vulnerability',()=>{
 fixture([effect('element-vulnerable','shadow')],(g,p,c)=>{const target=g.players[1].district;activateAbility(g,c.uid,'fixture',{targetUid:target.uid});attack(g,c.uid,c.skills[0].uid);const expected=attackPower(p,c,catalog['skill-frost'])-catalog.agency.def;assert.equal(damagePreview(g,target),expected);},{target:'enemy'});
});
test('end-of-turn and next-turn durations expire at the correct boundary',()=>{
 fixture([effect('element-buff','water',2,'turn'),effect('element-buff','water',3,'next-turn')],(g,p,c)=>{activateAbility(g,c.uid,'fixture');assert.equal(elementBonus(c,'water'),5);endTurn(g);assert.equal(elementBonus(c,'water'),3);endTurn(g);assert.equal(elementBonus(c,'water'),0);});
});
test('cleanse removes new debuffs while retaining helpful buffs and shields',()=>{
 fixture([{type:'cleanse'}],(g,p,c)=>{for(const modifier of [{kind:'element',affinity:'water',amount:-2},{kind:'element-defense',affinity:'fire',amount:-2},{kind:'stats',stats:{atk:-2},label:'Weakened'},{kind:'element',affinity:'water',amount:2},{kind:'element-defense',affinity:'fire',amount:2},{kind:'shield',amount:2}])addModifier(c,modifier,0,'next-turn');c.statuses=[{id:'charged',amount:3,turns:1}];activateAbility(g,c.uid,'fixture');assert.equal(c.statuses.length,0);assert.equal(c.modifiers.length,3);assert(c.modifiers.every(m=>m.amount>0));});
});
test('invalid element and negative authored amounts fail before spending mana',()=>{
 for(const e of [effect('element-vulnerable','not-an-element'),effect('element-weaken','water',-1)])fixture([e],(g,p,c)=>{const before=structuredClone(g);assert.throws(()=>activateAbility(g,c.uid,'fixture'));assert.deepEqual(g,before);});
});
test('named stat buffs are visible in status labels',()=>{
 fixture([{type:'buff',stats:{atk:1,def:1},label:'Enlightened',duration:'next-turn'}],(g,p,c)=>{activateAbility(g,c.uid,'fixture');assert(statusLabels(c).some(l=>l.includes('[Enlightened]')&&l.includes('+1 ATK')));});
});
test('new skills have valid rules and existing artwork; both presets remain legal',()=>{
 for(const id of ['skill-dawn-accord','skill-riptide-sigil']){const c=catalog[id];assert(c);assert(existsSync(new URL('..'+c.image,import.meta.url)),c.image);assert.deepEqual(effectDiagnostics(c.print).filter(d=>d.level==='error'),[]);}
 for(const d of deckPresets){assert.deepEqual(inspectDeck(d).errors,[]);assert.equal(d.deck.length+1,40);}
 assert(deckPresets[1].deck.includes('alteria'));
 for(const id of ['lucy','charlotte','raymond','river','carla','ted','amos'])assert(catalog[id].abilities.length>=2,id);
});

test('Raymond offers an optional paid reaction with a chosen allied recipient',()=>{
 const g=createGame(deckPresets.slice(0,2),()=>.4),p=g.players[0],enemy=g.players[1];
 p.mana={water:20,colorless:20};p.hand=['raymond'];play(g,0);const raymond=p.characters.at(-1),ally=p.characters[0];
 g.active=1;enemy.mana={water:20,colorless:20};enemy.hand=['skill-frost'];play(g,0,enemy.leaderUid);attack(g,enemy.leaderUid,enemy.characters[0].skills[0].uid);
 const ticket=g.pendingReactions.find(r=>r.sourceUid===raymond.uid&&r.abilityId==='thermal-guard');assert(ticket);assert.equal(ally.modifiers.length,0);const mana=p.mana.water;
 activateReaction(g,ticket.id,{targetUid:ally.uid});assert.equal(p.mana.water,mana-1);assert(!ally.modifiers.some(m=>m.kind==='element-defense'&&m.amount>0));assert(ally.modifiers.some(m=>m.kind==='shield'&&m.amount===catalog.raymond.abilities.find(a=>a.id==='thermal-guard').effects[0].amount));
});

test('conditions recognize both named buffs and elemental modifiers without inventing statuses',()=>{
 const card={statuses:[{id:'charged'}],modifiers:[{kind:'stats',stats:{atk:1},label:'Enlightened'},{kind:'element',affinity:'water',amount:-2},{kind:'element-defense',affinity:'fire',amount:2}]};
 assert(hasCardEffect(card,'charged'));assert(hasCardEffect(card,'enlightened'));assert(hasCardEffect(card,'weakened'));assert(!hasCardEffect(card,'resistance'));assert(!hasCardEffect(card,'vulnerable'));assert(!hasCardEffect(null,'weakened'));
});

test('removed resistance cannot be created and saved resistance modifiers have no effect or label',()=>{
 assert(!elementEffectTypes.includes('element-resist'));assert.throws(()=>effectTemplate('element-resist'));
 const c={modifiers:[{kind:'element-defense',affinity:'water',amount:5}]};assert.deepEqual(statusLabels(c),[]);assert.equal(elementTakenBonus(c,'water'),0);
});

test('Element Resistance reduces matching attack forecasts and actual hits only',()=>{
 for(const [affinity,amount]of [['water',2],['fire',2],['water',99]]){
  let base;fixture([], (g,p,c)=>{attack(g,c.uid,c.skills[0].uid);base=damagePreview(g,g.players[1].district);});
  fixture([effect('element-resistance',affinity,amount)],(g,p,c)=>{const t=g.players[1].district;activateAbility(g,c.uid,'fixture',{targetUid:t.uid});assert(hasCardEffect(t,'element-resistance'));assert(statusLabels(t).some(s=>s.includes('[Element Resistance]')));attack(g,c.uid,c.skills[0].uid);const expected=Math.max(0,base-(affinity==='water'?amount:0));assert.equal(damagePreview(g,t),expected);const hp=t.hp;defend(g,t.uid);assert.equal(hp-t.hp,expected);},{target:'enemy'});
 }
});
test('Element Resistance also reduces elemental ability damage and expires normally',()=>{
 fixture([effect('element-resistance','water',2),{type:'damage',affinity:'water',amount:3},{type:'damage',affinity:'fire',amount:3}],(g,p,c)=>{const t=g.players[1].district,hp=t.hp;activateAbility(g,c.uid,'fixture',{targetUid:t.uid});assert.equal(hp-t.hp,4);assert.equal(elementResistance(t,'water'),2);endTurn(g);endTurn(g);assert.equal(elementResistance(t,'water'),0);},{target:'enemy'});
});
