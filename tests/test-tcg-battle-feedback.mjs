import test from 'node:test';
import assert from 'node:assert/strict';
import {attackPhaseText} from '../webpages/apps/tcg/game/battle-feedback.js';
test('attack phase tells each side whether to block, wait, or resolve a reaction',()=>{
 const game={active:0,players:[{name:'Avery'},{name:'Kaden'}],responseOwner:null,pending:{remaining:1,power:7}};
 assert.match(attackPhaseText(game,0),/Waiting for Kaden/);assert.match(attackPhaseText(game,1),/Choose 1 blocker.*7 incoming ATK/);
 game.responseOwner=0;assert.match(attackPhaseText(game,0),/your optional reactions/);assert.match(attackPhaseText(game,1),/Waiting for Avery.*reactions/);
 game.pending=null;assert.equal(attackPhaseText(game,0),'');
});
