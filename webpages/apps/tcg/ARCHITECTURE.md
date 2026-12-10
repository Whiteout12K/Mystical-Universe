# Card game architecture

How the parts of `webpages/apps/tcg/` fit together. Start with [AGENTS.md](AGENTS.md) for the ground rules.

## Pages and entry modules

No build step: each page loads one or two ES modules, which import everything else by relative path.

| Page | Entry module | Purpose |
| --- | --- | --- |
| `index.html` | `public-gallery.js`, `game/play.js` | Landing page and mode menu (`#play`): solo, shared-screen, online, saved decks, settings |
| `play.html` | `game/play.js` | The match itself. A new tab opened by the menu; without a launch it redirects to the menu |
| `gallery.html` | `public-gallery.js` | Searchable card gallery. Filters and the open card are kept in the URL (`?q=`, `?character=`, `?type=`, `?card=`) |
| `card_maker.html` | `editor/boot.js` → `editor/app.js` | Card editor; loads only for the owner's account or offline |
| `../../game-hub.html` | `public-gallery.js` | Featured cards on the game hub |
| `../../game-c.html` | `character-preview.js` | A character's cards on their page, loaded when shown |

## Folders

```
tcg-cards.json   all cards, preset decks and named-effect overrides (the source of truth)
shared/          data-only rules, card rendering and wording; used by every page and the server
game/            rules engine, computer player, match screen, animations
game/features/   optional match features (settings, saves, replay, guidance, panels)
game/online/     multiplayer client: room API, reconnects, engine bridge
editor/          card editor
```

The online server lives outside this folder: `workers/tcg-rooms/src/game-room.js` imports `game/engine.js` and runs the same rules.

## Card data

`tcg-cards.json` has four keys:

- `cards`: printed card records keyed by archive ID. Each has printed fields (`name`, `rarity`, `art`, `stats`, `additional` paragraphs) and a `game` object with the mechanics: `id`, `type`, `affinity`, `cost`, `abilities`, `attacks` and others. See [ABILITIES.md](ABILITIES.md).
- `decks`: the two preset decks.
- `statusDefinitions`: owner-made named effects and overrides of built-in ones (description, colour, duration, stacking, and abilities that run while the effect is active).
- `default_card`: the card the editor opens first.

`shared/cards.js` turns the file into `catalog` (keyed by `game.id`), which every page reads. JSON is imported directly with `import data from '../tcg-cards.json' with {type:'json'}`.

Named effects such as [Burn], [Frozen] and [Charged] are built into `shared/status-codex.js`. `statusDefinitions` in the card file can change them or add new ones. The engine reads the merged result through `statusCodex`, `statusRules` and `statusPrevents`.

## Game state

`createGame(decks)` in `game/engine.js` returns a plain JSON object, so it can be saved, cloned and sent over the network.

```
game: players[2], active, turn, phase, pending, winner, log, triggerEvents, metrics, ...
player: name, leaderUid, district, characters[], locations[], spells[], armory[], hand[], deck[], discard[], exile[], ruins[], mana{}
unit (a card in play): uid, id, hp, leader, rested, attacked, blocked, skills[], equipment[], modifiers[], statuses[], abilityUses{}
```

- `hand`, `deck` and `discard` hold card IDs; cards in play are units with a unique `uid`.
- `definition(unit)` returns the card's rules (cached), and `stats(player,unit)` its current stats with every bonus applied.
- `pending` holds an attack waiting for the defender. `responseOwner`/`pendingReactions` hold optional reactions waiting for a player.
- `restoreGame` repairs a saved game: UID counter, event references. Any new state stored outside these objects needs a restore step there.

## Rules engine (`game/engine.js`)

Every player action is one exported function that checks legality, applies the change and records log entries:

`play`, `equip`, `attack`, `defend`, `activateAbility`, `activateReaction`, `endTurn`, `resolveOpening`, `rollCritical`, `resolveAreaAttack`, `discardSpell`.

Read-only helpers tell the interface what is legal: `legalTargets`, `abilityState`, `abilityTargets`, `abilityChoices`, `attachmentChoices`, `summonCandidates`, `reactionDetails`, `damagePreview`, `characterAttacks`.

**Effects.** `activateAbility` validates each step of an ability, then runs it. The `effect.type` branches start around the `type==='mana'` line. The list of effect types, their labels and default fields is `shared/effects.js`.

**Triggers.** Automatic abilities fire through `dispatch(game,trigger,event)`. It collects every matching ability on the field, plus the abilities of active named effects (`statusListeners`), and runs them through `runListener`. An event queue stops loops: at most 128 events per chain. Trigger names are listed in `shared/rules.js` (`automaticTriggers`). Filters (element, source, minimum damage, "only if it has [effect]") are in `shared/trigger-filters.js`.

**Conditions and formulas** are data, evaluated by `shared/rules.js` (`all`/`any`/`not`, comparisons, stat formulas). There is no `eval`.

## Computer player (`game/ai.js`)

`chooseAIAction(game,{difficulty})` lists every legal action for the player whose decision it is, plays each one on `simulationCopy(game)`, and scores the result. Difficulty presets (`aiLevels` in `game/features/settings.js`) set how many actions are evaluated and whether follow-up moves are considered. `ai-choices.js` picks targets and card choices; `automation.js` decides whose decision it is (`decisionOwner`). `applyAIAction` performs the chosen action through the normal engine functions.

`simulationCopy` drops the log and animation events before cloning; copying the full log used to take most of the AI's time.

## Match screen (`game/play.js`)

- `render()` rebuilds the board from the game state after every change (about 13 ms). Cards are positioned by `table-motion.js`, which remembers where each card was dragged.
- Action menus are built lazily: each card registers a factory in `actionFactories`, called only when the card is opened. `attackSection`, `appendAbilities` and `appendArmoryEquip` build the menus.
- Paid actions go through one mana screen (`choosePayment`, backed by `shared/mana-payment.js`).
- `previewAttack` shows the attack forecast from `game/features/action-guidance.js`, which runs the real attack on a copy.
- Animations and feedback are separate modules: `field-motion.js`, `draw-motion.js`, `damage-feedback.js`, `battle-feedback.js`, `status-hud.js`, `move-cues.js`.
- Shared-screen games use `handoff` to hide the next player's hand. Solo games call `scheduleAI`.
- Optional features (`game/features/`) plug in through `initializeFeatures`. Settings defaults live only in `game/features/settings.js`.
- Keyboard: `game/features/keyboard.js` handles arrow-key card selection; `endTurnShortcut` in `play.js` handles E twice to end the turn. Both follow the "Keyboard shortcuts" setting.

## Multiplayer

```
browser play.js ──> game/online/engine-bridge.js ──(command)──> /api/tcg (Pages Function) ──> MatchRoom Durable Object
                                                                                              └─ game-room.js applyRoomCommand → game/engine.js
browser <──── projected view for this seat (own hand, public board, legal-action metadata) ─────┘
```

- `engine-bridge.js` re-exports the engine. When a match is online, each action function sends a command instead of changing the local state, and the read helpers answer from server-provided metadata.
- `applyRoomCommand` checks the seat, turn and revision, then calls the same engine function. Command kinds: `play`, `equip`, `attack`, `defend`, `ability`, `reaction`, `skip-reactions`, `roll-crit`, `resolve-area`, `discard-spell`, `opening`, `end`, `forfeit`, plus the lobby's `configure` and `ready`.
- `projectGame(game,seat)` builds each player's view. It removes the opponent's hand and deck order and adds the legal options for the player's own cards.

## Card editor (`editor/`)

- `app.js`: document state, undo/redo (50 revisions), save review, library list, preview.
- `fields.js`: the ability editor (When does it happen? / What does it cost? / Who does it affect? / What happens?) and attack panels.
- `effect-manager.js`: the Effects & Abilities manager for named effects.
- `model.js`: templates and compact serialisation; `validation.js`: diagnostics shown while editing.
- `storage.js`: saves the file through the browser's folder permission, or downloads it.

Shortcuts: Ctrl/Cmd+S save, Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z or Y redo.

## Styles

Each page links only the stylesheets it uses. Card faces: `shared/card-face.css`, `shared/formatter.css`, `shared/text-aura.css`. Match: `game/game.css`, `battle.css`, `menu.css`, `tools.css`, `theme.css`, then `game/features/*.css`. `field-polish.css` loads last. Public pages: `site.css`. Editor: `editor/editor.css`. Layer order for overlays is listed in [FEATURES.md](FEATURES.md#field-overlays-and-match-results).
