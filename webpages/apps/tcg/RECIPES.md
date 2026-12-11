# Card game recipes

Step-by-step guides for common changes. Read [AGENTS.md](AGENTS.md) and [ARCHITECTURE.md](ARCHITECTURE.md) first. After any change, run the core regression set listed in AGENTS.md.

## Add or change a card

Use the editor (`card_maker.html`) when you can; it writes valid data and shows whether the text fits. To edit `tcg-cards.json` directly:

1. Copy an existing card of the same type as a template. Give the copy a new archive key, `card_number` and `game.id`.
2. Never change an existing `game.id` or ability `id`: saved decks, matches and editor links depend on them.
3. Describe mechanics in `game.abilities` / `game.attacks` (schema in [ABILITIES.md](ABILITIES.md)). Generated paragraphs keep `text: ""` with `generated: true` and point at the ability by ID.
4. Printed rules must stay in the lower half of the card. The editor's fit bar shows this.
5. Run `node --test tests/test-tcg-live-cards.mjs`. It checks the new card prints, resolves and plays.

## Add or change a named effect ([Burn], [Charged], …)

1. Use the Effects & Abilities manager in the editor. It stores the effect in `statusDefinitions` in `tcg-cards.json`: description, colour, duration, stacking, and abilities that run while the effect is active (trigger "While this effect is active").
2. A marker effect (kind `neutral`, no abilities) does nothing by itself. Other abilities can check for it with "Only if it has [effect]".
3. Built-in effects and their defaults are in `shared/status-codex.js`. Change those only for behaviour the editor cannot express. Effects whose behaviour can be written as abilities should be.
4. Reactions between elements (for example [Glass Reaction]) are described in `shared/reaction-descriptions.js` and resolved in `shared/element-reactions.js`.

## Add a new effect type (a new kind of step under "What happens?")

Only do this when no existing type or combination can express the behaviour. Touch points, using the existing `mill` type as the example:

1. `shared/effects.js`: add `[type, label, group, defaultFields]` to `definitions`.
2. `game/engine.js`, `activateAbility`: add validation next to the other `effect.type` checks, and the behaviour next to the other `effect.type` branches. Push a short past-tense phrase onto `results` for the log.
3. `shared/effect-text.js`: printed wording for the step.
4. `shared/ability-explain.js`: the plain-language purpose line, and add it to `playerEffects` if it acts on a player rather than a chosen card.
5. `editor/model.js`: save validation, if the type has an amount or other required field.
6. `editor/fields.js`: only if a field needs special choices. Most fields are generated from `defaultFields`.
7. Optional: a ready-made example in `editor/effect-library.js`.
8. If the step needs the player to choose something, make sure `abilityChoices` returns the options. The computer player and the online server read choices from there, so no extra work is needed for them.
9. Add a test to `tests/test-tcg-live-cards.mjs` that builds a game, gives a card an ability with the new type and checks the result.

## Add a new trigger ("When does it happen?")

1. `shared/rules.js`: add the name to `automaticTriggers`.
2. `game/engine.js`: call `dispatch(g,'your-trigger',{card,owner,...})` at the moment it happens. Pass the event card so `event-target` and trigger filters work.
3. `shared/ability-explain.js`: the sentence for `triggerSentence` ("When … ").
4. `editor/fields.js`: put it in the right group of the trigger menu.
5. If it should support element, source or amount filters, extend `shared/trigger-filters.js`.

## Add a new source of attacks

`characterAttacks(c)` in `game/engine.js` is the only list of the attacks a character can use. Add the new source there with a stable `id` prefix (existing ones: `card:<attackId>`, `<skill uid>`, `item:<uid>:<attackId>`). The play screen buttons (`attackSection`), the computer player, the forecast and the online server all read this list. `attack()` resolves any ID it returns.

## Add an attack with a cost, a chosen target or fixed damage

All are attack fields, set in the editor's attack panel: `attackCost` (mana per use), `targeted: true` (choose one enemy character or location; leaders and districts are never legal; it hits at once with no blocking step), `fixedDamage` (damage that ignores ATK, for locations). `attack()` handles all three, and the AI, forecast and online server go through it. Do not add a second targeting rule in the interface; use `targetedAttackTargets`.

## Make an ability work only while resting (or never while resting)

Set `resting: 'only'` or `'never'` on the ability (editor: "Resting" in the cost step). Do not write a resting condition by hand; `abilityState` already explains the block to the player.

## Add a new built-in [effect]

Add a row to `rows` and its behaviour to `behaviour` in `shared/status-codex.js` (stats per stack, rules such as duration, and while-active or turn-start abilities). If it needs a rule the engine lacks, add a passive step type to `shared/effects.js` (`passiveEffectTypes`), handle it in the engine (see `must-be-hit-first` in `legalTargets`), describe it in `shared/effect-text.js`, and update HOW-TO-PLAY via `game/how-to-play.js`.

## Check balance after changing cards

In the editor, press **▶ Quick Playtest**. From a shell: `node scripts/tcg-balance-audit.mjs /tmp/audit.json standard 2`. Both use the same seeded games, so a different result means the cards or the AI changed.

## Add a player action

A new kind of move (beyond play, equip, attack, defend, ability, reaction, end turn) must work in every mode:

1. `game/engine.js`: export a function `(game, ...args)` that validates, applies the change and logs it.
2. `game/online/engine-bridge.js`: add a wrapper that calls `issue('your-kind', {...args}, local.yourFunction, [g, ...args])`.
3. `workers/tcg-rooms/src/game-room.js`, `applyRoomCommand`: add `else if(a.kind==='your-kind')yourFunction(game, ...)`. If the browser needs to know when the action is legal, add that to `projectGame`'s metadata.
4. `game/ai.js`: offer it as a candidate if the computer player should use it, and handle it in `applyAIAction`. Name it in `describe()` in `game/balance-sim.js` so balance reports count it.
5. `game/play.js`: the button or menu. Import the function from `./online/engine-bridge.js`, never straight from `engine.js`, so online matches route it to the server. Wrap it with `undoable(...)` like `play` and `attack` so solo players can take it back.
6. Run `tests/test-tcg-online-matches.mjs` and `tests/test-tcg-online.mjs`.

## Add a setting

1. `game/features/settings.js`: add the default to `featureDefaults` and validate it in `normalizeSettings`.
2. `game/features/panels.js`: add `[key, title, description]` to the settings list.
3. Read it as `settings.yourKey` in `play.js`. Do not add separate `localStorage` keys.

## Add a keyboard shortcut

Use one `keydown` listener on `window`, as `endTurnShortcut` in `game/play.js` does. Skip the key when focus is in a form field (`input,textarea,select,[contenteditable]`), when a dialog is open, or when `settings.keyboardCards` is off. Never add a listener per card. List the key in the "Keyboard shortcuts" setting description in `panels.js`.

## Add an optional match feature

Put it in its own file in `game/features/` with its own stylesheet if it needs one. Wire it in through `initializeFeatures` in `play.js`. Keep defaults in `settings.js` and size limits in `featureLimits`. Avoid permanent animation loops and unbounded histories.

## Change styles

Change the stylesheet that owns the element (see the Styles section of [ARCHITECTURE.md](ARCHITECTURE.md)). Check desktop and a 390×844 phone. Card-face text styling must look the same on both; see "Transparent infobox text on Safari" in [FEATURES.md](FEATURES.md).

## Things that have gone wrong before

- **Two copies of the engine.** Importing the same module through two different URLs (for example with and without `?v=`) loads it twice and splits the card catalog. Always use plain relative imports.
- **Mutating the live game in a preview.** Use `simulationCopy(game)` and run the real function on the copy.
- **Leaking hidden cards online.** Anything added to the game state that reveals a hand or deck order must be stripped in `projectGame` / `cleanPublicUnit`.
- **Hard-coded effect checks.** Code that tests for specific effects (for example `['frozen','blind'].includes(id)`) breaks when the owner adds new effects. Ask `statusPrevents` or the status rules instead.
- **Breaking saved matches.** Changing the shape of game state requires a matching step in `restoreGame`.
- **Stale kept boards.** Board reuse compares the built markup, so it updates by itself. The one way to break it is to make a card behave differently without changing its markup, through a closure that captures something other than the live game objects. Put such state in the markup (a class or data attribute) or read it live when the menu opens.
- **Undo revealing hidden cards.** Undo must never let a player redraw or re-roll. `undoable` clears the history when the deck order or the dice-roll count changes; keep any new random step visible to that check.
- **AI stalls.** A new pending choice without an AI answer stops the game. Make sure `chooseAIAction` can answer it, and that `wrapUpAction` still ends the turn.
