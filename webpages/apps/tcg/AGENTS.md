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

## Checking your work

Run from the repository root.

```sh
# Core regression set: these files pass in full (as of 2026-12-10).
node --test tests/test-tcg-live-cards.mjs tests/test-tcg-online-matches.mjs tests/test-tcg-online.mjs \
  tests/test-tcg-ai.mjs tests/test-tcg-interactions.mjs tests/test-tcg-quality-of-life.mjs \
  tests/test-tcg-mana-payment.mjs tests/test-tcg-status-abilities.mjs tests/test-tcg-configurable-reactions.mjs \
  tests/test-tcg-future-effects.mjs tests/test-tcg-ui-modules.mjs tests/test-tcg-website.mjs
```

- `test-tcg-live-cards.mjs` checks every current card: the file passes the editor's save checks, every card prints readable text, every usable ability and attack resolves, every named effect is explained, preset decks are legal and full games finish. It reads the live data, so it keeps working as cards change.
- `test-tcg-online-matches.mjs` plays 8 full matches through the online server's commands and checks hidden information after every move.
- Some older files (`test-tcg.mjs`, `test-tcg-complex.mjs`, `test-tcg-editor.mjs` and others) assert card wording or numbers the owner has since changed, so they have known failures. Do not "fix" them by editing cards. Compare their failure count before and after your change; it must not go up.
- For UI changes, load `index.html#play`, `gallery.html`, `card_maker.html` and a solo match at desktop size and at 390×844. Check the browser console shows no errors (the `/api/*` 404s from a plain static server are expected locally).

## Working on the owner's computer

The owner's copy lives in Google Drive (`My Drive/Mystical-Universe`). Before writing a file there, compare it with the version you started from. If it differs, the owner edited it: merge your change into their version instead of replacing it. Sync only the files you changed.
