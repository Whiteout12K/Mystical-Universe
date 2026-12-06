import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog, deckPresets} from '../webpages/apps/tcg/shared/cards.js';
import {
  createGame,
  restoreGame,
  play,
  attack,
  damagePreview,
  legalTargets,
  activateReaction,
} from '../webpages/apps/tcg/game/engine.js';
import {
  normalizeSettings,
  featureLimits,
} from '../webpages/apps/tcg/game/features/settings.js';
import {
  handAvailability,
  suggestedPayment,
  attackForecast,
  pendingEffects,
} from '../webpages/apps/tcg/game/features/action-guidance.js';
import {arrowCardIndex} from '../webpages/apps/tcg/game/features/keyboard.js';
import {
  createMatchSession,
  validSession,
} from '../webpages/apps/tcg/game/features/match-session.js';
import {
  inspectDeck,
  deckSuggestions,
} from '../webpages/apps/tcg/game/features/deck-insights.js';
import {effectDiagnostics} from '../webpages/apps/tcg/editor/validation.js';
import {
  practiceConfigs,
  preparePractice,
  practiceScenarios,
} from '../webpages/apps/tcg/game/features/practice.js';
import {
  recordBalance,
  readBalance,
  balanceSummary,
} from '../webpages/apps/tcg/game/features/balance.js';
import {chooseAIAction, applyAIAction} from '../webpages/apps/tcg/game/ai.js';
const configs = () => practiceConfigs();
const make = () => createGame(configs(), () => 0.37);
const storage = () => {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) || null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
};

test('settings reject unknown values and preserve only valid distinct mana preferences', () => {
  const s = normalizeSettings({
    autosave: false,
    aiDifficulty: 'unsafe',
    preserveMana: ['light', 'bogus', 'light'],
    confirmBlocks: 'no',
  });
  assert.equal(s.autosave, false);
  assert.equal(s.confirmBlocks, true);
  assert.equal(s.aiDifficulty, 'standard');
  assert.deepEqual(s.preserveMana, ['light']);
});
test('mana suggestions preserve requested elements but never evade mandatory costs', () => {
  const p = {hand: [], mana: {light: 2, water: 2, colorless: 1}},
    s = normalizeSettings({preserveMana: ['light']});
  assert.deepEqual(suggestedPayment(p, {colorless: 3}, s), {
    colorless: 1,
    water: 2,
  });
  assert.deepEqual(suggestedPayment(p, {light: 1, colorless: 1}, s), {
    light: 1,
    colorless: 1,
  });
});
test('playability explains insufficient mana and incompatible identities without mutating the game', () => {
  const g = make(),
    p = g.players[0];
  p.hand = ['skill-frost'];
  p.mana = {};
  assert.match(handAvailability(g, 0).reason, /mana/);
  p.mana = {water: 3, colorless: 3};
  assert.equal(handAvailability(g, 0).enabled, true);
  p.hand = ['skill-gale'];
  assert.equal(handAvailability(g, 0).enabled, false);
  const before = JSON.stringify(g);
  handAvailability(g, 0);
  assert.equal(JSON.stringify(g), before);
});
test('attack preview uses actual shields, defenses and Charged reactions without spending an attack', () => {
  const g = preparePractice(make(), 'reactions'),
    p = g.players[0],
    c = p.characters[0],
    before = JSON.stringify(g),
    id = c.skills[0].uid,
    forecast = attackForecast(g, c.uid, id);
  assert.equal(JSON.stringify(g), before);
  assert.equal(c.rested, false);
  const copy = structuredClone(g);
  attack(copy, c.uid, id, {targetCount: 1});
  for (const row of forecast.rows) {
    const target = legalTargets(copy).find((c) => c.uid === row.uid);
    assert.equal(row.damage, damagePreview(copy, target));
  }
  assert.ok(forecast.rows.some((r) => r.reaction.includes('Charged')));
});
test('deck diagnostics explain missing roles, incompatible skills and composition; suggestions are compatible', () => {
  for (const deck of deckPresets) {
    const report = inspectDeck(deck);
    assert.deepEqual(report.errors, [], deck.name);
    assert.equal(report.total, 40);
    assert.equal(
      report.curve.reduce((a, b) => a + b, 0),
      38,
    );
    const suggestions = deckSuggestions(deck);
    assert.ok(suggestions.length);
    assert.ok(suggestions.every((s) => s.reason && s.score > 0));
  }
  const bad = structuredClone(deckPresets[0]);
  bad.leader = '';
  assert.match(inspectDeck(bad).errors[0], /Leader/);
});
test('effect diagnostics catch impossible targets, unknown conditions and unclear durations', () => {
  const issues = effectDiagnostics({
    game: {
      type: 'character',
      abilities: [
        {
          id: 'a',
          trigger: 'activated',
          target: 'event-target',
          effects: [{type: 'shield', amount: 2}],
        },
        {
          id: 'b',
          trigger: 'activated',
          target: 'district',
          effects: [{type: 'return-hand'}],
        },
      ],
    },
  });
  assert.ok(
    issues.some((i) => i.level === 'error' && /Event Target/.test(i.message)),
  );
  assert.ok(issues.some((i) => /duration/.test(i.message)));
  assert.ok(issues.some((i) => /cannot return/.test(i.message)));
});
test('arrow navigation wraps, supports Home and End, and handles an empty zone', () => {
  assert.equal(arrowCardIndex(-1, 3, 'ArrowLeft'), 2);
  assert.equal(arrowCardIndex(-1, 3, 'ArrowRight'), 0);
  assert.equal(arrowCardIndex(0, 3, 'ArrowLeft'), 2);
  assert.equal(arrowCardIndex(2, 3, 'ArrowRight'), 0);
  assert.equal(arrowCardIndex(1, 3, 'Home'), 0);
  assert.equal(arrowCardIndex(0, 3, 'End'), 2);
  assert.equal(arrowCardIndex(0, 0, 'ArrowRight'), -1);
});
test('autosave round-trips full state, keeps public replay snapshots and respects disabled storage', () => {
  const store = storage(),
    session = createMatchSession({storage: store}),
    g = make();
  session.begin(configs(), {});
  session.capture(g);
  session.flush();
  const saved = session.read();
  assert.ok(validSession(saved));
  assert.deepEqual(saved.game, g);
  assert.equal(saved.frames[0].players[0].hand, undefined);
  assert.equal(saved.frames[0].players[0].handCount, 7);
  const restored = restoreGame(session.restore(saved));
  restored.players[0].hand = ['pyrus'];
  restored.players[0].mana = {fire: 3, colorless: 3};
  play(restored, 0);
  const uids = restored.players.flatMap((p) =>
    [p.district, ...p.characters].map((c) => c.uid),
  );
  assert.equal(new Set(uids).size, uids.length);
  const old = store.getItem('ml-tcg-match-v1:guest');
  g.turn++;
  session.capture(g, {persist: false});
  assert.equal(session.flush(), false);
  assert.equal(store.getItem('ml-tcg-match-v1:guest'), old);
  session.dispose();
});
test('save failures remain nonfatal and replay memory is bounded', () => {
  const notices = [],
    session = createMatchSession({
      storage: {
        getItem: () => null,
        setItem() {
          throw Error('Quota');
        },
      },
      onStatus: (m) => notices.push(m),
    }),
    g = make();
  session.begin(configs(), {});
  for (let i = 0; i < featureLimits.replayFrames + 8; i++) {
    g.turn++;
    session.capture(g, {label: 'step'});
  }
  assert.equal(session.record.frames.length, featureLimits.replayFrames);
  assert.equal(session.flush(), false);
  assert.match(notices.at(-1), /unavailable/);
  session.remove();
});
test('every practice board is valid, and all three AI levels produce legal nonmutating decisions', () => {
  for (const scenario of practiceScenarios) {
    const g = preparePractice(make(), scenario.id);
    assert.equal(g.players[0].characters[0].rested, false);
    for (const difficulty of ['practice', 'standard', 'tactician']) {
      const before = JSON.stringify(g),
        action = chooseAIAction(g, {difficulty});
      assert.equal(JSON.stringify(g), before);
      assert.ok(action);
      applyAIAction(structuredClone(g), action);
    }
  }
});
test('balance records each finished match once and excludes practice games', () => {
  const store = storage(),
    session = createMatchSession({storage: store}),
    g = make();
  session.begin(configs(), {ai: true});
  g.winner = 0;
  session.capture(g, {persist: false});
  assert.equal(recordBalance(store, 'guest', session.record), true);
  assert.equal(recordBalance(store, 'guest', session.record), false);
  const rows = readBalance(store, 'guest'),
    summary = balanceSummary(rows);
  assert.equal(summary.matches, 1);
  assert.equal(
    summary.decks.reduce((n, d) => n + d.wins, 0),
    1,
  );
  session.begin(configs(), {practice: 'blocking'});
  session.capture(g, {persist: false});
  assert.equal(recordBalance(store, 'guest', session.record), false);
  session.dispose();
});
test('pending effects expose duration ownership and status stacks without mutation', () => {
  const g = make(),
    c = g.players[0].characters[0];
  c.modifiers = [{kind: 'stats', stats: {atk: 2}, owner: 0, expires: 'start'}];
  c.statuses = [{id: 'charged', amount: 3, turns: 1}];
  const before = JSON.stringify(g),
    rows = pendingEffects(g);
  assert.ok(rows.some((r) => r.description.includes('Start of')));
  assert.ok(rows.some((r) => r.description.includes('[charged]')));
  assert.equal(JSON.stringify(g), before);
});

test('restoring a saved reaction reconnects its event target to the live board', () => {
  const g = make(),
    p = g.players[0],
    c = p.characters[0];
  g.pendingReactions = [
    {id: 'saved-event', event: {card: c, target: c}, owner: 0},
  ];
  const restored = restoreGame(JSON.parse(JSON.stringify(g)));
  assert.equal(
    restored.pendingReactions[0].event.card,
    restored.players[0].characters[0],
  );
  assert.equal(
    restored.pendingReactions[0].event.target,
    restored.players[0].characters[0],
  );
});
test('a newer saved match cannot be overwritten by a stale tab', () => {
  const store = storage(),
    old = createMatchSession({storage: store}),
    newer = createMatchSession({storage: store}),
    g = make();
  old.begin(configs(), {}, 'old');
  old.capture(g);
  old.flush();
  newer.begin(configs(), {}, 'new');
  newer.record.startedAt = old.record.startedAt + 1;
  newer.capture(g);
  newer.flush();
  g.turn++;
  old.capture(g);
  assert.equal(old.flush(), false);
  assert.equal(newer.read().id, 'new');
  old.dispose();
  newer.dispose();
});

test('touch scrubbing locks one inspected card, cancellation clears it, and disposal releases gestures', async () => {
  const previous = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  try {
    const {fanHand, releaseHands} = await import(
      '../webpages/apps/tcg/game/hand-fan.js?touch-test'
    );
    const inspected = [],
      listeners = new Map();
    const cards = [0, 1].map((index) => {
      const classes = new Set();
      return {
        offsetWidth: 60,
        offsetHeight: 90,
        style: {setProperty() {}},
        classList: {
          add: (c) => classes.add(c),
          remove: (c) => classes.delete(c),
          contains: (c) => classes.has(c),
        },
        getBoundingClientRect: () => ({left: index * 100, width: 60}),
        dispatchEvent: (e) => inspected.push([index, e.type]),
      };
    });
    const row = {
      clientWidth: 240,
      querySelectorAll: () => cards,
      addEventListener: (name, fn) => listeners.set(name, fn),
      removeEventListener: (name) => listeners.delete(name),
      setPointerCapture() {},
      hasPointerCapture: () => true,
      releasePointerCapture() {},
    };
    const event = (type, x) => ({
      type,
      pointerType: 'touch',
      isPrimary: true,
      pointerId: 1,
      clientX: x,
      clientY: 0,
      target: {closest: () => null},
    });
    fanHand(row, {lock: true});
    listeners.get('pointerdown')(event('pointerdown', 20));
    listeners.get('pointermove')(event('pointermove', 125));
    listeners.get('pointerup')(event('pointerup', 125));
    assert.deepEqual(inspected, [[1, 'tcg-inspect']]);
    assert.equal(cards[1].classList.contains('tcg-hand-raised'), true);
    assert.equal(cards[0].classList.contains('tcg-hand-raised'), false);
    listeners.get('pointerdown')(event('pointerdown', 20));
    listeners.get('pointercancel')(event('pointercancel', 20));
    assert.equal(cards[0].classList.contains('tcg-hand-raised'), false);
    assert.equal(inspected.length, 1);
    releaseHands();
    assert.equal(listeners.size, 0);
    fanHand(row, {lock: false});
    listeners.get('pointerdown')(event('pointerdown', 20));
    listeners.get('pointerup')(event('pointerup', 20));
    assert.equal(cards[0].classList.contains('tcg-hand-raised'), false);
    releaseHands();
  } finally {
    if (previous === undefined) delete globalThis.ResizeObserver;
    else globalThis.ResizeObserver = previous;
  }
});

test('two resumed copies cannot silently overwrite each other’s saved progress', () => {
  const store = storage(),
    first = createMatchSession({storage: store}),
    second = createMatchSession({storage: store}),
    g = make();
  first.begin(configs(), {});
  first.capture(g);
  first.flush();
  second.restore(first.read());
  g.turn++;
  second.capture(g);
  assert.equal(second.flush(), true);
  g.turn++;
  first.capture(g);
  assert.equal(first.flush(), false);
  assert.equal(second.read().game.turn, g.turn - 1);
  first.dispose();
  second.dispose();
});

test('damaged or obsolete saves are rejected instead of entering a broken match', () => {
  const session = createMatchSession({storage: storage()});
  session.begin(configs(), {});
  session.capture(make(), {persist: false});
  const value = structuredClone(session.record);
  value.game.players[0] = null;
  assert.equal(validSession(value), false);
  const obsolete = structuredClone(session.record);
  obsolete.library = 'old';
  assert.equal(validSession(obsolete), false);
  session.dispose();
});

test('default targets are visible and ready, while sacrifices require an explicit dropdown choice', async () => {
  const {defaultChoice, choicesReady} = await import(
    '../webpages/apps/tcg/game/features/action-flow.js'
  );
  const options = [
      ['a', 'Avery'],
      ['b', 'Kiara'],
    ],
    initial = defaultChoice(options);
  assert.deepEqual(initial, {value: 'a', confirmed: true, text: 'Avery'});
  assert.equal(
    choicesReady([
      {...initial, options: options.map(([value, text]) => ({value, text}))},
    ]),
    true,
  );
  assert.equal(
    defaultChoice(options, {requireExplicit: true}).confirmed,
    false,
  );
  assert.equal(
    choicesReady([
      {value: 'missing', confirmed: true, options: [{value: 'a'}]},
    ]),
    false,
  );
});
test('all paid actions open mana selection, including costs without Colorless', async () => {
  const {needsManaChoice} = await import(
    '../webpages/apps/tcg/game/features/action-flow.js'
  );
  assert.equal(needsManaChoice({light: 1}), true);
  assert.equal(needsManaChoice({colorless: 2}), true);
  assert.equal(needsManaChoice({light: 0}), false);
  assert.equal(needsManaChoice(), false);
  assert.equal(normalizeSettings({confirmActions: false}).confirmBlocks, false);
});
