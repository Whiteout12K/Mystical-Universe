import test from 'node:test';import assert from 'node:assert/strict';
import {cardDatabase,catalog,deckPresets,defaultDeck} from '../webpages/apps/tcg/shared/cards.js';
import {validateDeck,createGame,play,activateAbility,attack,defend,definition,endTurn,damagePreview,activateReaction} from '../webpages/apps/tcg/game/engine.js';
import {deckFromTemplate,deckSections} from '../webpages/apps/tcg/game/deck-selection.js';
import {canAttachSkill} from '../webpages/apps/tcg/shared/mana-identity.js';
import {validateDatabase} from '../webpages/apps/tcg/editor/model.js';
const fresh=(reverse=false)=>createGame(reverse?[deckPresets[1],deckPresets[0]]:deckPresets.slice(0,2),()=>.4);
const rich=p=>p.mana={colorless:20,light:20,water:20,fire:20,wind:20,shadow:20};

test('one Location from hand per turn is enforced before spending mana and resets next turn',()=>{
 const g=fresh(),p=g.players[0];rich(p);p.hand=['site-light','site-water'];play(g,0);const before=structuredClone(g);assert.throws(()=>play(g,0),/one Location/);assert.deepEqual(g,before);
 endTurn(g);endTurn(g);play(g,0);assert.equal(p.locations.length,2);
});
