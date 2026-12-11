# Card game: start here

Guidance for AI models and other contributors working in `webpages/apps/tcg/`. Read this page first, then the guide for your task:

| Task | Read |
| --- | --- |
| Understand how the code fits together | [ARCHITECTURE.md](ARCHITECTURE.md) |
| Add a card, effect, trigger, attack, setting or online command | [RECIPES.md](RECIPES.md) |
| Card schema, ability/effect JSON, editor save workflow | [ABILITIES.md](ABILITIES.md) |
| Play-screen features, settings, saves, replay, layout rules | [FEATURES.md](FEATURES.md) |
| Named effects, statuses, attack patterns, Mage/Sage | [CODEX.md](CODEX.md) |
| Elements, sub-elements, reactions, awakening | [ELEMENTS.md](ELEMENTS.md), [ADVANCED-ELEMENTS.md](ADVANCED-ELEMENTS.md) |
| Extra costs, constructs | [ADDITIONAL-COSTS.md](ADDITIONAL-COSTS.md) |
| Deck balance and synergy packages | [BALANCE.md](BALANCE.md), [SYNERGIES.md](SYNERGIES.md) |
| Online room server | [workers/tcg-rooms/README.md](../../../workers/tcg-rooms/README.md) |


**How the game plays:** read [HOW-TO-PLAY.md](HOW-TO-PLAY.md) first. It is generated from `game/how-to-play.js` (the in-game guide) with `node scripts/tcg-how-to-play.mjs`; update the module whenever a rule changes so players and future work stay in step.

**New cards always go in the gallery:** every card you add (including districts made for a deck) must be a full entry in `tcg-cards.json` with a `game` block and a gallery number that continues the existing order. The gallery, card editor and deck builder all read that file, so such a card shows everywhere automatically. Never make deck-only or hidden cards, and never remove cards the user has kept.
## Rules that always apply

1. **The owner edits cards by hand all the time.** `tcg-cards.json` is the source of truth and changes often. Never overwrite it, or any other file, with an older copy. Never hard-code card names, numbers or wording in code or tests. Read the live data instead (see `tests/test-tcg-live-cards.mjs`).
2. **One rules engine.** All game rules live in `game/engine.js` plus the data-only helpers in `shared/`. The play screen, the computer player, attack previews and the online server all call the same functions. A preview runs the real function on `simulationCopy(game)`. Never write a second damage or legality formula in UI code.
3. **Effects are data, never prose.** Card behaviour comes from `game.abilities`, `game.attacks` and the other `game` fields. Printed wording is generated from the same data. Never infer mechanics from text.
4. **Multiplayer must keep working.** Any new player action must also exist as a server command (see [RECIPES.md](RECIPES.md#add-a-player-action)). The browser must never receive the opponent's hand or deck order.
5. **Keep it lightweight.** No bundler, framework or build step: plain ES modules loaded by relative imports. `_headers` turns off caching, so do not add `?v=` query tags or import maps. Reuse the shared helpers below instead of writing new copies.
6. **Git:** work on `main`, no branches, no force push (repository `AGENTS.md`). Commit or push only when asked.

## Shared helpers to reuse

| Need | Use |
| --- | --- |
| Create an element or button | `el`, `button` from `shared/dom.js` |
| Element list (colorless, light, shadow, fire, water, wind, earth) | `elements`, `elementsColorlessLast` from `shared/elements.js` |
| Capitalise effect names, escape text for a RegExp | `nameCase`, `escapeRegExp` from `shared/name-case.js` |
| Every attack a character can use | `characterAttacks(card)` from `game/engine.js` |
| Can this card attack, use abilities or block right now? | `statusPrevents(card,action)` from `shared/status-codex.js`, with action `'attack'`, `'abilities'` or `'block'` |
| Card definition for a live card | `definition(card)` from `game/engine.js` |
| Format rules text, mana, [Effects] | `shared/formatter.js` |
| Generated wording for effects and triggers | `shared/effect-text.js`, `shared/ability-explain.js` |
| Cheap copy of a game for "what if" simulation | `simulationCopy(game)` from `game/engine.js` |
| Where a card's ATK/DEF/INT come from (printed, effects, equipment, auras, district) | `statBreakdown(player,card)` from `game/engine.js`: a list of `{stat,amount,source}` that always adds up to `stats(player,card)` |
| Legal targets of a targeted attack (never leaders or districts) | `targetedAttackTargets(game)` from `game/engine.js` |
| End a turn that has run too long, legally | `wrapUpAction(game)` from `game/ai.js` (discards an unresolved Mage spell first, then ends the turn) |
| AI-vs-AI games and a report (wins, how games ended, cards/attacks/abilities used) | `runBalanceGames` / `playOneGame` from `game/balance-sim.js` |
| Swap in a draft card library without reloading (workers, scripts) | `useCardDatabase(source)` from `shared/cards.js` |

## Checking your work

Run from the repository root.

```sh
# Every card-game test file passes (as of 2026-12-10). Quick core set:
node --test tests/test-tcg-live-cards.mjs tests/test-tcg-live-mechanics.mjs tests/test-tcg-online-matches.mjs \
  tests/test-tcg-online.mjs tests/test-tcg-ai.mjs tests/test-tcg-interactions.mjs tests/test-tcg-quality-of-life.mjs
# Everything (a few minutes):
node --test tests/test-tcg*.mjs
# Balance: 2 games per seed, each deck going first once; prints how games ended and what each deck used.
node scripts/tcg-balance-audit.mjs /tmp/audit.json standard 2
```

- `test-tcg-live-cards.mjs` checks every current card: the file passes the editor's save checks, every card prints readable text, every usable ability and attack resolves, every named effect is explained, preset decks are legal and full games finish. It reads the live data, so it keeps working as cards change.
- `test-tcg-online-matches.mjs` plays 8 full matches through the online server's commands and checks hidden information after every move.
- `test-tcg-live-mechanics.mjs` checks targeted attacks against every live card that has one, that stat sources add up during real games, and that quick playtests repeat exactly.
- Tests that pinned old card wording or numbers were removed on 2026-12-10. New tests must read the live cards (find cards by their data, such as "has a targeted attack", never by name). If a test fails because the owner changed a card, change the test, never the card.
- For UI changes, load `index.html#play`, `gallery.html`, `card_maker.html` and a solo match at desktop size and at 390×844. Check the browser console shows no errors (the `/api/*` 404s from a plain static server are expected locally).

## Working on the owner's computer

The owner's copy lives in Google Drive (`My Drive/Mystical-Universe`). Before writing a file there, compare it with the version you started from. If it differs, the owner edited it: merge your change into their version instead of replacing it. Sync only the files you changed.
