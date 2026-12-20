import {setSkillMode,validateDatabase} from '../webpages/apps/tcg/editor/model.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {catalog,deckPresets} from '../webpages/apps/tcg/shared/cards.js';
import {statusIds,statusCodex,hasStatus,statusIdFromName} from '../webpages/apps/tcg/shared/status-codex.js';
import {effectTemplate} from '../webpages/apps/tcg/shared/effects.js';
import {effectText} from '../webpages/apps/tcg/shared/effect-text.js';
import {addStatus} from '../webpages/apps/tcg/shared/modifiers.js';
import {isSpell} from '../webpages/apps/tcg/shared/spells.js';
import {createGame,restoreGame,play,equip,activateAbility,abilityTargets,attack,defend,damagePreview,legalTargets,rollCritical,resolveAreaAttack,discardSpell,endTurn,stats,canBlock,attackPower} from '../webpages/apps/tcg/game/engine.js';
import {decisionOwner} from '../webpages/apps/tcg/game/automation.js';
import {inspectDeck} from '../webpages/apps/tcg/game/features/deck-insights.js';
const fresh=()=>{const g=createGame(deckPresets.slice(0,2),()=>.4);for(const p of g.players)p.mana={colorless:100,light:100,shadow:100,water:100,fire:100,wind:100,earth:100};return g;};
function cast(g,id,target){const p=g.players[g.active];p.hand.push(id);play(g,p.hand.length-1,target);return isSpell(catalog[id])?p.spells.at(-1):p.characters.at(-1);}
function attach(g,id,c=g.players[g.active].characters[0]){cast(g,id,c.uid);return c.skills.at(-1);}
function resolveMage(g,id,target){const spell=cast(g,id);activateAbility(g,spell.uid,catalog[id].abilities[0].id,{targetUid:target});return spell;}


test('Blind prevents attacks without freezing activated abilities or blocking',()=>{const g=fresh(),c=g.players[0].characters[0],s=attach(g,'skill-frost');addStatus(c,{id:'blind',amount:0,turns:1},c);assert.throws(()=>attack(g,c.uid,s.uid),/cannot attack/);assert(canBlock(c));activateAbility(g,c.uid,'channel');assert(c.rested);});
test('HP Increase expands current and maximum health, then clamps when it expires',()=>{const g=fresh(),c=g.players[0].characters[0],base=c.hp;addStatus(c,{id:'hp-increase',amount:4,turns:1},c);assert.equal(c.hp,base+4);endTurn(g);endTurn(g);assert.equal(c.hp,base+4);endTurn(g);assert.equal(c.hp,base);});
test('Infinity Beans preserves bean durations while their per-turn effects still run',()=>{const g=fresh(),c=g.players[0].characters[0];c.hp=8;for(const [id,amount]of [['infinity-beans',1],['vert',2],['bleu',2]])addStatus(c,{id,amount,turns:1},c);const before=stats(g.players[0],c).def;endTurn(g);endTurn(g);assert.equal(c.hp,11);assert(hasStatus(c,'vert'));assert.equal(c.statuses.find(s=>s.id==='vert').turns,1);assert.equal(stats(g.players[0],c).def,before);});
test('Crit is rolled once on screen/action and one server-side result increases damage',()=>{const g=fresh(),c=g.players[0].characters[0],s=attach(g,'skill-frost');addStatus(c,{id:'crit',amount:0,turns:1},c);attack(g,c.uid,s.uid);const power=g.pending.power;assert.equal(decisionOwner(g),0);assert.throws(()=>defend(g,g.players[1].district.uid),/die/);assert.equal(rollCritical(g),3);assert.equal(g.pending.power,power+3);assert.equal(decisionOwner(g),1);assert.throws(()=>rollCritical(g));const damage=damagePreview(g,g.players[1].district),hp=g.players[1].district.hp;defend(g,g.players[1].district.uid);assert.equal(hp-g.players[1].district.hp,damage);});
test('Black Ice boosts Water and inflicts Midnight Frost that prevents blocking',()=>{const g=fresh(),c=g.players[0].characters[0],s=attach(g,'skill-frost'),target=g.players[1].characters[0];target.hp=30;addStatus(c,{id:'black-ice',amount:1,turns:1},c);attack(g,c.uid,s.uid);defend(g,target.uid);assert(hasStatus(target,'midnight-frost'));assert.equal(canBlock(target),false);});
test('Mage spells pay once, do not attach, resolve once and go to discard',()=>{const g=fresh(),p=g.players[0],mana=p.mana.wind,spell=cast(g,'mage-scholars-horizon'),hand=p.hand.length;assert.equal(p.mana.wind,mana-2);assert.equal(p.characters[0].skills.length,0);assert.throws(()=>endTurn(g),/Mage/);activateAbility(g,spell.uid,'resolve');assert.equal(p.hand.length,hand+5);assert.equal(p.spells.length,0);assert.equal(p.discard.filter(id=>id==='mage-scholars-horizon').length,1);assert.throws(()=>activateAbility(g,spell.uid,'resolve'));});
test('an unresolved Mage can be discarded without a refund or soft lock',()=>{const g=fresh(),p=g.players[0],spell=cast(g,'mage-soul-sever'),mana=p.mana.shadow;discardSpell(g,spell.uid);assert.equal(p.mana.shadow,mana);assert.equal(p.spells.length,0);endTurn(g);});
test('Complete Recall returns character, skills and equipment together without duplication',()=>{const g=fresh();g.active=1;const enemy=g.players[1],c=cast(g,'river');attach(g,'skill-frost',c);cast(g,'weapon-sword');equip(g,enemy.armory.at(-1).uid,c.uid);const hand=enemy.hand.length;g.active=0;resolveMage(g,'mage-complete-recall',c.uid);assert.equal(enemy.hand.length,hand+3);for(const id of ['river','skill-frost','weapon-sword'])assert(enemy.hand.includes(id));assert(!enemy.characters.includes(c));assert.equal(enemy.armory.length,0);assert(!enemy.discard.includes('river'));});
test('destroy/exile cannot target leaders, and invalid choices do not spend or consume the Mage',()=>{const g=fresh(),spell=cast(g,'mage-soul-sever'),before=structuredClone(g);assert.throws(()=>activateAbility(g,spell.uid,'resolve',{targetUid:g.players[1].leaderUid}));assert.deepEqual(g,before);});
test('Sages apply a shared aura to both players and survive a save/restore',()=>{const g=fresh();const spell=cast(g,'skill-riptide-sigil');for(const p of g.players){const c=p.characters[0];assert.equal(attackPower(p,c,{affinity:'water',bonus:0}),stats(p,c).atk+1);}const restored=restoreGame(g,()=>.4);assert.equal(restored.players[0].spells[0].uid,spell.uid);assert(restored.players.every(p=>p.globalAuras.length===1));});
test('own DEF and target DEF attack formulas are used in forecast and resolution',()=>{for(const id of ['skill-deflecting-edge','skill-mirror-verdict']){const g=fresh();if(id==='skill-mirror-verdict'){g.active=1;}const p=g.players[g.active],c=p.characters[0];if(id==='skill-mirror-verdict'){const char=cast(g,'charlotte');const s=attach(g,id,char);attack(g,char.uid,s.uid);const target=g.players[0].characters[0];assert.equal(damagePreview(g,target),stats(g.players[0],target).def);}else{const s=attach(g,id,c);attack(g,c.uid,s.uid);const target=g.players[1].district;assert.equal(damagePreview(g,target),Math.max(0,stats(p,c).def-catalog.agency.def));}}});
test('escalating attacks start at one and grow for the same character',()=>{const g=fresh(),c=cast(g,'pyrus'),s=attach(g,'skill-ascending-flame',c),before=attackPower(g.players[0],c,catalog['skill-ascending-flame']);attack(g,c.uid,s.uid);defend(g,g.players[1].district.uid);assert.equal(before,1);assert.equal(attackPower(g.players[0],c,catalog['skill-ascending-flame']),2);});
test('random AoE hits distinct characters and cannot be redirected to a blocker',()=>{const g=fresh();g.active=1;cast(g,'river');cast(g,'lucy');g.active=0;const c=cast(g,'lucy'),s=attach(g,'skill-chaos-bloom',c);attack(g,c.uid,s.uid,{targetCount:2});assert.equal(g.pending.areaTargets.length,2);assert.equal(new Set(g.pending.areaTargets).size,2);assert.throws(()=>defend(g,g.pending.areaTargets[0]),/area attack/);const targets=g.players[1].characters.filter(c=>g.pending.areaTargets.includes(c.uid)),hp=targets.map(c=>c.hp);resolveAreaAttack(g);assert.equal(g.pending,null);assert(targets.every((c,i)=>c.hp<=hp[i]));});
test('entire-board attacks hit both fields while statless Sages remain between them',()=>{const g=fresh(),sage=cast(g,'skill-riptide-sigil'),c=g.players[0].characters[0],s=attach(g,'skill-world-ripple',c),hp=g.players.map(p=>p.characters[0].hp);attack(g,c.uid,s.uid);resolveAreaAttack(g);assert(g.players.every((p,i)=>p.characters[0].hp<hp[i]));assert(g.players[0].spells.includes(sage));assert(g.players.every(p=>p.globalAuras.length===1));assert.equal(canBlock(sage),false);});
test('updated templates remain legal with forty cards and at most two copies',()=>{for(const d of deckPresets){assert.equal(d.deck.length,39);assert.deepEqual(inspectDeck(d).errors,[]);}});

test('Scorch ticks rise from one to two to three and then expire',()=>{const g=fresh(),target=g.players[1].characters[0],source=g.players[0].characters[0];target.hp=40;addStatus(target,{id:'scorch',amount:1,turns:3},source);for(const damage of [1,2,3]){const hp=target.hp;endTurn(g);assert.equal(hp-target.hp,damage);endTurn(g);}assert(!hasStatus(target,'scorch'));});
test('negative Sage bonuses affect matching attacks on both sides but never make damage negative',()=>{const g=fresh();cast(g,'sage-zero-hour');for(const p of g.players){const c=p.characters[0];assert.equal(attackPower(p,c,{affinity:'wind',bonus:0}),Math.max(0,stats(p,c).atk-1));assert.equal(attackPower(p,c,{affinity:'fire',bonus:0}),stats(p,c).atk);}});

test('spell removal defeats a Sage and refreshes both players’ auras',()=>{const g=fresh();g.active=1;const sage=cast(g,'skill-riptide-sigil');g.active=0;resolveMage(g,'mage-soul-sever',sage.uid);assert.equal(g.players[1].spells.length,0);assert(g.players.every(p=>p.globalAuras.length===0));});

test('display names resolve to the same semantic formatter status IDs',()=>{for(const id of statusIds){assert.equal(statusIdFromName(statusCodex[id].name),id);}assert.equal(statusIdFromName("Angel's Touch"),'angel-touch');});

test('mode changes create a usable Mage or Sage without leftover attack settings',()=>{const card=structuredClone(catalog['skill-dazzling-flare'].print),art=card.art;setSkillMode(card,'mage');assert.equal(card.game.spellMode,'mage');assert(card.game.abilities.length);assert(!card.game.onHit);assert.equal(card.art,art);assert(card.additional.some(p=>p.abilityIds?.length));setSkillMode(card,'sage');assert(card.game.sageAura);assert(card.additional.some(p=>p.ruleTags?.includes('Shared Aura')));setSkillMode(card,'');assert(!card.game.spellMode);assert(!card.game.sageAura);assert(card.additional.some(p=>p.ruleTag==='Attack'));});

test('Dispel can choose and remove an attached skill without leaving an active orphan',()=>{
 const g=fresh();g.active=1;const host=g.players[1].characters[0],skill=attach(g,'skill-frost',host);g.active=0;
 const mage=cast(g,'mage-dispel-convergence'),ability=catalog[mage.id].abilities[0];
 assert(abilityTargets(g,mage.uid,ability).some(c=>c.uid===skill.uid));
 activateAbility(g,mage.uid,'resolve',{targetUid:skill.uid});
 assert(!host.skills.includes(skill));assert(g.players[1].discard.includes(skill.id));assert(g.players[0].discard.includes(mage.id));
});
test('spell paragraphs retain all rules with only one Mage or Sage heading',()=>{
 for(const d of Object.values(catalog).filter(c=>isSpell(c))){
 const generated=d.print.additional.filter(r=>r.generated);assert.equal(generated.length,1,d.name);
 assert(!generated[0].text.includes('>On Play<'));assert(!generated[0].text.includes('unless Indestructible'));
 assert.equal((generated[0].text.match(/class="box box1"/g)||[]).length,1,d.name);
 }
});
