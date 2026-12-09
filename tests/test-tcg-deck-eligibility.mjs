import test from 'node:test';
import assert from 'node:assert/strict';
import {deckPresets} from '../webpages/apps/tcg/shared/cards.js';
import {createGame} from '../webpages/apps/tcg/game/engine.js';
import {deckCompletionError} from '../webpages/apps/tcg/game/deck-selection.js';
import {inspectDeck} from '../webpages/apps/tcg/game/features/deck-insights.js';
import {saveDeck, readDecks} from '../webpages/apps/tcg/game/deck-tools.js';
import {validateOnlineDeck, exportDeckCode, importDeckCode} from '../webpages/apps/tcg/shared/deck-code.js';
import {tcgDecksError} from '../data/tcg-decks.mjs';
const unrelated = () => ({...structuredClone(deckPresets[0]), id: 'unrelated', name: 'No synergy required', deck: deckPresets[0].deck.map(id => id === 'skill-dazzling-flare' ? 'skill-shadow' : id)});

test('a 40-card deck is playable without compatible skills or matching mana sources', () => {
  const deck = unrelated(), report = inspectDeck(deck);
  assert.deepEqual(report.errors, []);
  assert(report.warnings.some(w => /cannot attach/.test(w)));
  assert(report.warnings.some(w => /No printed shadow/.test(w)));
  assert.equal(deckCompletionError(deck), '');
  const game = createGame([deck, deckPresets[1]], () => .4);
  assert.equal(game.players[0].characters.filter(c => c.leader).length, 1);
  assert.equal(game.players[0].hand.length + game.players[0].deck.length + 2, 40);
});

test('unsynergistic decks within the copy limit save, reload, export and validate online', () => {
  const data = new Map(), storage = {getItem: k => data.get(k), setItem: (k,v) => data.set(k,v)};
  const saved = saveDeck(storage, unrelated(), {name: 'Unrelated'});
  assert.equal(tcgDecksError([saved]), '');
  assert.deepEqual(readDecks(storage)[0], saved);
  assert.deepEqual(importDeckCode(exportDeckCode(saved)), validateOnlineDeck(saved));
});

test('count, leader, district and actual library cards remain required', () => {
  for (const change of [d => d.deck.pop(), d => d.deck.push('lux'), d => d.leader = '', d => d.leader = 'kaden', d => d.district = '', d => d.district = 'avery', d => d.deck[1] = 'regnum', d => d.deck[1] = 'not-a-card']) {
    const deck = unrelated(); change(deck);
    assert(deckCompletionError(deck));
    assert.throws(() => validateOnlineDeck(deck));
  }
});

test('more than two copies fail local, profile and online validation', () => {
  const deck = unrelated(); deck.deck.splice(1, 3, 'skill-shadow', 'skill-shadow', 'skill-shadow');
  assert.match(deckCompletionError(deck), /two copies/);
  assert.match(tcgDecksError([deck]), /twice/);
  assert.throws(() => validateOnlineDeck(deck), /two copies/);
});

test('both current presets have 40 cards, a leader and a district locally and online', () => {
  assert.equal(deckPresets.length, 2);
  for (const preset of deckPresets) {
    assert.equal(preset.deck.length + 1, 40);
    assert.equal(deckCompletionError(preset), '');
    assert.deepEqual(inspectDeck(preset).errors, []);
    assert.equal(validateOnlineDeck(preset).district, preset.district);
  }
});
