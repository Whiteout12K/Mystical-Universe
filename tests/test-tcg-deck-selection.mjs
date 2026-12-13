import test from 'node:test';import assert from 'node:assert/strict';
import {catalog,deckPresets} from '../webpages/apps/tcg/shared/cards.js';
import {deckSections,drawCopies,deckCompletionError,setDeckRole} from '../webpages/apps/tcg/game/deck-selection.js';
test('leader and district lead the deck while exactly 38 cards remain in the draw pile',()=>{
 const deck=structuredClone(deckPresets[0]),parts=deckSections(deck);assert.equal(parts.leader,deck.leader);assert.equal(parts.district,deck.district);assert.equal(parts.draw.length,38);assert.equal(parts.draw.length+2,40);assert.equal(parts.draw.filter(id=>id===deck.leader).length,0);assert.equal(drawCopies(deck,deck.leader),0);
 const one=deck.deck.indexOf(deck.leader);deck.deck.splice(one,1);assert.equal(drawCopies(deck,deck.leader),0);assert.equal(deckSections(deck).draw.length,38);
});
test('both card roles must be chosen before completion, and role selection preserves the total',()=>{
 const {leader,district}=deckPresets[0];
 const deck={...structuredClone(deckPresets[0]),leader:'',district:''};
 const alternate=deck.deck.find(id=>id!==leader&&catalog[id].type==='character');
 const leaderCopies=drawCopies(deck,leader),alternateCopies=drawCopies(deck,alternate);
 assert.match(deckCompletionError(deck),/Leader/);
 setDeckRole(deck,leader);assert.match(deckCompletionError(deck),/District/);
 setDeckRole(deck,district);assert.equal(deckCompletionError(deck),'');assert.equal(deck.deck.length,39);
 setDeckRole(deck,alternate);assert.equal(deck.deck.length,39);
 assert.equal(drawCopies(deck,leader),leaderCopies);assert.equal(drawCopies(deck,alternate),alternateCopies-1);
});
test('setting a new leader needs a draw slot, and invalid role assignments never mutate the deck',()=>{
 const deck=structuredClone(deckPresets[0]),before=JSON.stringify(deck);
 const alternate=Object.values(catalog).find(card=>card.type==='character'&&!deck.deck.includes(card.id)).id;
 const skill=Object.values(catalog).find(card=>card.type==='skill').id;
 assert.throws(()=>setDeckRole(deck,alternate),/make room/);assert.equal(JSON.stringify(deck),before);
 assert.throws(()=>setDeckRole(deck,skill),/Only Characters/);assert.equal(JSON.stringify(deck),before);
 deck.deck.splice(deck.deck.findIndex(id=>id!==deck.leader),1);setDeckRole(deck,alternate);
 assert.equal(deck.leader,alternate);assert(deck.deck.includes(alternate));
 assert.equal(deck.deck.length,39);assert.equal(drawCopies(deck,alternate),0);
});
