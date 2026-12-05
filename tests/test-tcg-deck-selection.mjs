import test from 'node:test';import assert from 'node:assert/strict';
import {deckPresets} from '../webpages/apps/tcg/shared/cards.js';
import {deckSections,drawCopies,deckCompletionError,setDeckRole} from '../webpages/apps/tcg/game/deck-selection.js';
test('leader and district lead the deck while exactly 38 cards remain in the draw pile',()=>{
 const deck=structuredClone(deckPresets[0]),parts=deckSections(deck);assert.equal(parts.leader,deck.leader);assert.equal(parts.district,deck.district);assert.equal(parts.draw.length,38);assert.equal(parts.draw.length+2,40);assert.equal(parts.draw.filter(id=>id===deck.leader).length,1);assert.equal(drawCopies(deck,deck.leader),1);
 const one=deck.deck.indexOf(deck.leader);deck.deck.splice(one,1);assert.equal(drawCopies(deck,deck.leader),0);assert.equal(deckSections(deck).draw.length,37);
});
test('both card roles must be chosen before completion, and role selection preserves the total',()=>{
 const deck={...structuredClone(deckPresets[0]),leader:'',district:''};assert.match(deckCompletionError(deck),/Leader/);setDeckRole(deck,'avery');assert.match(deckCompletionError(deck),/District/);setDeckRole(deck,'regnum');assert.equal(deckCompletionError(deck),'');assert.equal(deck.deck.length,39);
 setDeckRole(deck,'kaden');assert.equal(deck.deck.length,39);assert.equal(drawCopies(deck,'avery'),2);assert.equal(drawCopies(deck,'kaden'),1);
});
test('setting a new leader needs a draw slot, and invalid role assignments never mutate the deck',()=>{
 const deck=structuredClone(deckPresets[0]),before=JSON.stringify(deck);assert.throws(()=>setDeckRole(deck,'carla'),/make room/);assert.equal(JSON.stringify(deck),before);assert.throws(()=>setDeckRole(deck,'skill-frost'),/Only Characters/);assert.equal(JSON.stringify(deck),before);
 deck.deck.pop();setDeckRole(deck,'carla');assert.equal(deck.leader,'carla');assert(deck.deck.includes('carla'));assert.equal(deck.deck.length,39);assert.equal(drawCopies(deck,'carla'),0);
});
