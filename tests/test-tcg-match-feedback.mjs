import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,play,activateAbility,attack,defend,damagePreview,stats} from '../webpages/apps/tcg/game/engine.js';
import {deckPresets,catalog} from '../webpages/apps/tcg/shared/cards.js';
import {canAttachSkill} from '../webpages/apps/tcg/shared/mana-identity.js';
import {statusLabels} from '../webpages/apps/tcg/shared/modifiers.js';
import {isAttackSkill} from '../webpages/apps/tcg/shared/spells.js';
import {matchFeedback} from '../webpages/apps/tcg/game/features/match-feedback.js';
import {projectGame} from '../workers/tcg-rooms/src/game-room.js';
const fresh=()=>{const g=createGame(deckPresets.slice(0,2),()=>.4);g.players[0].mana={water:30,light:30,colorless:30};return g;};
test('feedback records actual HP lost rather than overkill and counts draws and attacks',()=>{
 // A Mage spell that only draws (read from the live cards) feeds the draw counter.
 const drawSpell=Object.values(catalog).find(d=>d.spellMode==='mage'&&(d.abilities||[]).length===1&&d.abilities[0].effects.every(e=>e.type==='draw')),amount=drawSpell.abilities[0].effects.reduce((n,e)=>n+e.amount,0);
 const g=fresh(),p=g.players[0],host=p.characters[0];
 const strike=Object.values(catalog).find(card=>
  isAttackSkill(card)&&card.pattern==='single'&&!card.targeted&&!card.crit&&
  !card.damageFormula&&!card.scaling&&!card.fixedDamage&&canAttachSkill(card,catalog[host.id]));
 for(const k of ['colorless','light','water','wind','fire','earth','shadow'])p.mana[k]=9;
 p.hand=[strike.id,drawSpell.id];play(g,0,host.uid);play(g,0);
 const mage=p.spells[0];activateAbility(g,mage.uid,drawSpell.abilities[0].id,{});assert.equal(g.metrics[0].drawn,Math.min(amount,31));
 const opponent=g.players[1],target=opponent.district;target.hp=1;
 host.tempAtk=stats(opponent,target).def+5;
 attack(g,host.uid,host.skills[0].uid);assert(damagePreview(g,target)>target.hp);defend(g,target.uid);
 const feedback=matchFeedback(g);assert.equal(feedback.players[1].damageTaken,1);assert.equal(feedback.players[0].attacks,1);assert.equal(feedback.complete,true);assert(!('metrics' in projectGame({...g,winner:null},0)));assert(projectGame(g,0).metrics);
});
test('status badges distinguish durations from permanent and discharge effects',()=>{
 const c={statuses:[{id:'frozen',amount:0,turns:2},{id:'marked',amount:1,turns:1},{id:'charged',amount:3,turns:1},{id:'infinity-beans',amount:1,turns:1},{id:'vert',amount:1,turns:2}]};const labels=statusLabels(c);assert(labels.some(s=>s.includes('[Frozen]')&&s.includes('2 Turns')));assert(labels.some(s=>s.includes('[Marked]')&&s.includes('1 Turn')));assert(labels.some(s=>s.includes('[Charged]')&&s.includes('Until discharge')));assert(labels.some(s=>s.includes('[Infinity Beans]')&&s.includes('Permanent')));assert(labels.some(s=>s.includes('[Vert Bean]')&&s.includes('While Infinity Beans')));
});
