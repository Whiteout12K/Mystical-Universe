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

**Resting.** An ability's `resting` field is `'only'` (works only while its card rests) or `'never'` (stops while resting). Left out, resting does not matter. `abilityState` gives the reason when it blocks the ability; automatic and optional reactions check the same rule.

**Auras.** A card ability with trigger `while-active` and a `stat-aura` step changes the stats of matching cards for as long as the card is in play. `stats()` adds them through `addAuraStats`; nothing is stored on the cards, so auras disappear the moment their source leaves play.

**Targeted attacks.** `characterAttacks` lists the available attack sources. `targetedAttackTargets(game, attacker, attackDefinition)` applies field eligibility and card-specific conditions. The same `attack()` call validates the target UID, collects payment, rolls any [Crit], and resolves damage and hit effects. Forecasts simulate each eligible target on its own copy and stop before damage. Online rooms send eligible target UIDs for the active player and check both forecasts and moves against the room revision.

**Blocking.** `defenseOptions` returns the ready, affordable blockers. The current-turn block count is recorded on each instance as `blockTurn` and `blocksThisTurn`, survives a Ready effect, and sets the next Colorless cost. `defend` validates payment before changing the board. If no eligible card can block, the district takes a direct hit without block triggers. One attack still tracks far-side recipients in `pending.usedTargets`.

**Forced first hit ([Marked]).** `defenseOptions` restricts the first recipient to `must-be-hit-first` characters and locations until one takes the hit (`pending.markedHit`). If none can block, one of those cards takes a direct hit instead. `targetedAttackTargets` also honors [Marked].

**Silence and Rooted.** `dispatch` skips abilities of a card whose statuses prevent `triggers`, and `addAuraStats` skips its auras; `abilityState` refuses rest costs when `rest` is prevented. Status-held abilities (such as [Poison] ticks) still run on a silenced card.

**Attack elements.** Every attack shows its element: `attackElement(card,attack)` in the engine and `attackElementTag` / `attackText(attack,cardAffinity)` in `shared/abilities.js` give the sub-element, else the attack's element, else the card's. Card text reads "Deal [Water] ATK + 1"; attack buttons, previews, move cues, block prompts and the log carry the same tag.

**Reactions held by other cards.** `triggerScope: 'ally'` lets a card react when an ally is the event card, for example a location that reacts to elemental hits on your characters. Built-in element reactions are data in `shared/element-reactions.js`: Lightning is a Wind hit on a [Charged] enemy and removes 1 stack; Glass is a Wind hit on a card with [Water Aura]. "Remove named effects" steps can remove a set number of `stacks` instead of the whole effect.

**Stat sources.** `stats(player,card,parts)` can record every bonus as `{stat,amount,source}`; `statBreakdown` returns that list plus the parts of maximum HP (printed, temporary HP, effects, buffs). Buffs store the name of the card and ability that granted them in `source`, so new bonus types must pass a readable source too. The expanded card view shows one pill per changed stat ("+3 HP", "−1 INT"; `statChanges` in `play.js`, rendered by `mountStatus` with `statChanges`/`onStat`), and tapping a pill opens every source (`showStatSources`). Field pills stay compact and are not clickable.

**Conditions and formulas** are data, evaluated by `shared/rules.js` (`all`/`any`/`not`, comparisons, stat formulas). There is no `eval`.

## Computer player (`game/ai.js`)

`chooseAIAction(game,{difficulty})` lists every legal action for the player whose decision it is, plays each one on `simulationCopy(game)`, and scores the result. Difficulty presets (`aiLevels` in `game/features/settings.js`) set how many actions are evaluated and whether follow-up moves are considered. `ai-choices.js` picks targets and card choices; `automation.js` decides whose decision it is (`decisionOwner`). `applyAIAction` performs the chosen action through the normal engine functions.

`simulationCopy` drops the log and animation events before cloning; copying the full log used to take most of the AI's time.

No turn may stall: after 64 decisions in one turn, the match screen, the stress harness and `game/balance-sim.js` all switch to `wrapUpAction(game)`. Any new kind of pending choice must give the computer player a legal way out.

**Balance runs.** `game/balance-sim.js` plays seeded AI-vs-AI games (it also seeds `Math.random` during each game, so a run repeats exactly) and reports wins, how each game ended, finishing moves, and the cards, attacks, abilities, chosen reactions and automatic triggers each deck used. `scripts/tcg-balance-audit.mjs` prints it; the editor's Quick Playtest runs it in `game/balance-worker.js` on the draft library.

## Match screen (`game/play.js`)

- `render()` redraws the screen from the game state after every change. Cards are positioned by `table-motion.js`, which remembers where each card was dragged.
- **Board reuse (automatic).** Every redraw builds each player's board off-screen (`placeBoard`). `boardFingerprint` splits the build into a skeleton (the board with each field card as a placeholder) and one fingerprint per field card; it ignores drag layering, the entrance fade and keyboard serials, and compares attributes in sorted order. If the skeleton and the live game, player and spell objects match the board on screen, the on-screen board is kept and only field cards whose fingerprint or game object changed are swapped in; kept cards get the fresh build's lazy menus. Otherwise the board is replaced. Anything a card shows is in the markup, so new cards, effects or display features need no extra code. Kept boards are re-registered by `rewireBoard`; `movable()` is safe to call again. Undo, a new match and online updates replace the game objects, so those always rebuild.
- **Other redraw speed-ups.** `formatText` (shared/formatter.js) formats each distinct text once and copies it afterwards (`clearFormatCache()` if effect definitions change while a page is open); card faces were already cached per card. The game page deletes Bootstrap's `legend+*` rule (`dropSiblingRule`), which otherwise made the browser restyle every card whenever the table's children changed. `tableClass()` resets the table's classes without removing ones that are re-added. `warmMatchCards()` prepares every card in the match while the browser is idle at the start of a game. Each duel opens in a new tab, which loads the card file fresh, so a new game always uses the latest cards.
- **End Turn** (in Board State) needs two taps: the first turns it a muted amber and keeps the label "End Turn" (class `tcg-turn-armed`, 5 seconds); E twice does the same.
- **Undo (solo vs computer only).** Player actions are wrapped by `undoable`, which saves a JSON snapshot before each move (up to 20). Undo is cleared when the computer moves, when a move reveals hidden information (deck order changed or a dice roll), and at match start. Online games never offer undo.
- **Stat pills.** In the expanded card view, each changed stat is a pill that opens its sources, like effect pills.
- **How to Play.** Menu → How to Play renders `game/how-to-play.js` as collapsible sections; `scripts/tcg-how-to-play.mjs` writes the same text to HOW-TO-PLAY.md.
- **Optional actions.** While a player has optional paid reactions, the status panel says "Player 1 can take an action." with one button per reaction named for what it does (`optionalActions`; label from the ability's effect text, cost appended). A reaction that needs a target or choice opens its card instead.
- **Ready to attack.** A red sword in a small box under a card's side stats means it can still attack this turn (`readyToAttack`: its owner's turn, unused, not resting or prevented, and an attack it can pay for).
- **Battlefield (Board State).** Players' fields switch with small clickable text; while blockers are chosen, a note shows how many and the incoming damage with its element.
- Each card builds its action controls on inspection. The inspector shows one selected action below the stats and above the printed abilities. Target and deck choices show card faces in a grid with a Details view.
- `choosePayment` commits the suggested payment when automatic payment is enabled. Otherwise it presents the mana allocation and the same final action.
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
- **Card revisions.** Local modes load the current website library in the duel tab. Online, the Pages Function passes the site origin. The room checks the website library before it accepts Ready and saves that revision atomically with the first game frame. The room sends a revision identifier with its board state. A client with a different revision loads the room’s library once through its participant-only endpoint before it renders the board. Card data updates reach new online duels without a room worker deployment once this synchronization code is deployed.

## Card editor (`editor/`)

- `app.js`: document state, undo/redo (50 revisions), save review, library list, preview.
- `fields.js`: the ability editor (When does it happen? / What does it cost? / Who does it affect? / What happens?) and attack panels.
- `effect-manager.js`: the Effects & Abilities manager, backed by `shared/effect-directory.js` for statuses, source card abilities, reactions and named modifiers.
- `model.js`: templates and compact serialisation; `validation.js`: diagnostics shown while editing.
- `storage.js`: saves the file through the browser's folder permission, or downloads it.
- **Quick Playtest** (toolbar): plays 4–10 AI-vs-AI games with the draft library, unsaved edits included, in a module worker (`game/balance-worker.js`), then shows the balance report.
- **Test <card>** (in Quick Playtest): the same games with two copies of the card being edited in both opening hands and on top of both decks (`inject` in `playOneGame`). The report starts with a card check: times played, attacks, abilities and automatic triggers, plus every effect that logged "could not resolve" and any game that stopped (including the computer finding no legal move).

Shortcuts: Ctrl/Cmd+S save, Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z or Y redo.

## Styles

Each page links only the stylesheets it uses. Card faces: `shared/card-face.css`, `shared/formatter.css`, `shared/text-aura.css`. Match: `game/game.css`, `battle.css`, `menu.css`, `tools.css`, `theme.css`, then `game/features/*.css`. `field-polish.css` loads last. Public pages: `site.css`. Editor: `editor/editor.css`. Layer order for overlays is listed in [FEATURES.md](FEATURES.md#field-overlays-and-match-results).
