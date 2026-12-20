# Card abilities

New to this code? Start with [AGENTS.md](AGENTS.md), [ARCHITECTURE.md](ARCHITECTURE.md) and [RECIPES.md](RECIPES.md).

For play quality-of-life features, settings, recovery, replay, AI levels and deck insights, see [FEATURES.md](FEATURES.md).

Open `card_maker.html` to edit the shared card library visually. Its supporting code lives in `editor/`: `app.js` handles the document and preview, `fields.js` builds mechanic controls, `model.js` manages templates and compact serialization, and `storage.js` remembers the approved Mystical-Universe root folder. The root holds the two page entry points and the shared JSON. `game/` holds the duel engine, interface, animation and game styles. Rendering lives in `shared/card-face.js` and `shared/formatter.js`; conditions and formulas live in `shared/rules.js`.

Click a paragraph directly on the card. Enter splits it into another paragraph, while Shift+Enter inserts a line break. Use the dropdown below the card to select a paragraph, then assign existing/new abilities, printed attacks or card-rule parameters. A paragraph can reference multiple mechanics. “Use Rules Text” synchronizes its wording with those mechanics; typing changes it to custom wording. Custom HTML is sanitized and automatically formatted. Mechanics are explicit data, never inferred from arbitrary prose.

New Card offers Avery (`001`) as the character template and existing cards as templates for every other type. Templates are independent copies with new archive/game IDs. Save Changes opens a review; only Confirm Save writes the complete compact `tcg-cards.json` to `webpages/apps/tcg` inside the approved Mystical-Universe folder, checks for outside changes before writing, and only requests browser permission again if permission was revoked. Download/Import work as an alternative. Drafts overwrite one local-storage record; undo stores at most 50 in-memory revisions. Neither images nor match histories are cached by the editor.

All cards retain the `001` structure: printed metadata, `additional` paragraphs and a `game` object. Custom paragraphs keep their text. Generated paragraphs store an empty `text`, `generated:true`, and references (`abilityId`, `abilityIds`, `ruleTag`, `ruleIndex`, or `ruleTags`) so generated descriptions are not duplicated in JSON. `cardFields` links passive controls to the paragraph. Rendering derives generated text from the same live mechanics used by the game. Keep IDs stable when editing the source directly.

In **Card basics → Character Tags**, choose characters by name for any card type. These tags place the card in each character’s Game-C library and the corresponding Card Gallery filter. Alternate forms share their base character’s tag.

Effect and printed-attack boxes offer **⋯ → Move to paragraph…**. Choose an existing paragraph or **+ New paragraph**, then Move. Reactions offer the same control. This transfers the existing reference without cloning mechanics and supports Undo. New paragraphs are inserted before splash text; generated wording follows the mechanics, while custom wording stays unchanged. Implementation: `moveParagraphEffect` in `editor/model.js`; regression coverage: `tests/test-tcg-paragraph-moves.mjs`.

Edit the `game.abilities` array on a card in `tcg-cards.json`. The same data generates its rule text, trigger heading, target field, Activate button, and gameplay effect. Each ability gets its own section. No custom button name or character-specific menu code is needed.

```json
{
  "abilities": [
    {
      "id": "summon-buff",
      "trigger": "on-summon",
      "target": "self-and-ally",
      "effects": [{"type": "buff", "stats": {"atk": 2, "hp": 3}}]
    },
    {
      "id": "draw-and-heal",
      "trigger": "activated",
      "limit": "turn",
      "cost": {"colorless": 1},
      "target": "self",
      "effects": [{"type": "draw", "amount": 1}, {"type": "heal", "amount": 2}]
    }
  ]
}
```

- `id`: unique within that card; keep it stable when changing values.
- `trigger`: `activated`, `on-summon`, or `on-play`. Headings remain “Activated Effect”, “On Summon”, and “On Play”.
- `target`: `self` (default), `ally`, `self-or-ally`, `self-and-ally`, `all-allies`, `leader`, `district`, `enemy-character`, or `enemy` (any opposing field card). Choices are generated automatically. An individual effect may override its target with `self` or `leader`.
- `limit`: `turn` (default for activated abilities), `summon` (default for summon/play effects), or `none`. Summon/play effects expire when their entry turn ends.
- `exhaust: true`: rests the character and consumes its action for the turn.
- `cost`: optional mana amounts; omitted costs are free.
- `condition`: optional `{"stat":"int","gte":8}` or `{"minAllies":3}`; character stat conditions use the equipped character's current stats.
- `text`: optional custom description; omitted descriptions come from the effect values. Execution always uses `effects`.

Supported effect objects:

| Type | Data | Behavior |
| --- | --- | --- |
| `mana` | `"amounts": {"light": 2}` | Adds mana to your pool. |
| `buff` | `"stats": {"atk": 3, "def": 1, "int": 2, "hp": 4}` | Buffs chosen targets; HP changes current and maximum HP. |
| `heal` | `"amount": 2` | Restores HP, capped at the target's current maximum. |
| `draw` | `"amount": 1` | Draws from your deck. |
| `shield` | `"amount": 4` | Absorbs damage after DEF and other reductions; defaults to expiration at your next turn start. |
| `element-buff` | `"affinity": "light", "amount": 3` | Adds damage to attacks of this affinity, regardless of the attacker's affinity. |
| `damage` | `"amount": 2` | Deals direct damage, ignoring DEF while respecting shields and protection. |
| `cleanse` | No extra fields | Removes Burn, Frozen and Marked. |
| `status` | `"id": "burn", "amount": 3, "turns": 2` | Applies or refreshes a status as described below. |
| `search` | `"filter": {"type":"character","affiliation":"District 3"}, "destination":"field"` | Choose a matching card from your deck, move it, then shuffle. |
| `recover` | `"filter": {"type":"skill"}, "destination":"hand"` | Choose a matching card from your discard. |
| `discard` | `"owner":"self", "amount":1` | Choose one card from your hand to discard. Opponent discards require `"owner":"opponent", "random":true` and support multiple cards. |
| `attach` | `"cardTypes": ["skill", "artifact"]` | Offers activation on the eligible hand card; attaches it to the granting character. |

Timed buffs and element bonuses default to `"duration":"turn"` (expire at the end of the activating player's turn). Set `"duration":"next-turn"` to expire at that player's next turn start, including when the target belongs to another player. Shields default to `next-turn`. Current HP from a temporary HP buff is removed on expiration with a minimum of 1 HP.

The editor also supports `"duration":"permanent"` or `"duration":{"turns":3}`. Custom durations count upcoming starts of the activating player's own turns. ATK, DEF and INT buffs may be negative and final stats stop at zero; temporary HP additions must be nonnegative.

Conditions compose recursively: `{"all":[...]}`, `{"any":[...]}` and `{"not":...}`. Comparisons use `{"left":{"of":"self","stat":"atk"},"operator":"gte","right":8}` with `gte`, `lte`, `eq`, `ne`, `gt`, or `lt`. Either side may be a number or formula. Formula objects support `of`, `stat`, `filter`, `multiplier`, `add`, `round`, `min` and `max`. Subjects include self, chosen target, event card, both leaders/districts, allied/opposing characters and locations, and both players' hand/deck/discard. Array subjects support counts and summed stats. Mana uses `mana:light` or `mana:total`; card state includes HP, shield, rested, attacked, blocked and leader. Effects can use formulas for `amount`, individual stat changes and mana creation. Whole-number actions should use floor/ceil/round.

Card conditions can use `{"subject":"self","filter":{"affinity":"light"}}` or `{"subject":"target","status":"burn","present":false}`. Filters support minimum/maximum stats, rarity, species and affiliations. `targetFilter` restricts an ability's eligible recipients, including group effects. Group targets additionally include all enemies, allied/opposing locations, and all field cards. `event-target` targets the attack recipient for after-attack reactions, or the event card for other automatic triggers.

Automatic triggers are `turn-start`, `turn-end`, `on-attack`, `after-attack`, `on-block`, `on-damage`, `on-heal`, `on-rest`, `on-equip`, `on-defeat`, `on-card-play` and `on-draw`. `triggerScope` is `self` (default), `ally` (owner's side), `opponent`, or `any`. Turn-start/end scope refers to whose turn is starting/ending. Reactions use the same effect interpreter as activated abilities. If they require a chosen target/card, they prefer the event card when eligible, otherwise the first eligible card in field/deck/discard order. Interactive on-summon/on-play abilities still present choices to the player. An event queue prevents recursive calls and limits a chain to 128 events. Conditions, costs and use limits are checked before a reaction consumes resources.

Search/recovery filters support `type`, `subtype`, `id`, `affinity`, `affiliation` and `minStats`. Affiliation matches a complete slash-separated affiliation in the printed subtype, ignoring case and HTML. Field destinations accept characters and locations; cards with a summon requirement must be played from hand so that requirement cannot be bypassed. Repeated choices reserve separate copies before committing. Each activation supports at most one hand removal (attachment or chosen own discard).

Statuses live on their targets. Burn deals its amount at the start of each of the target controller's next `turns` turns, before production and draw. Pyrus's Burn deals **3 damage each turn for 2 turns**. Frozen prevents attacks and activated abilities through the end of the target's next turn. Marked adds its amount to incoming attack damage through the end of that next turn. Reapplying the same status refreshes to the larger damage amount and remaining duration rather than stacking duplicate statuses. Cleanse removes all three.

Printed attacks use `game.attacks` with `id`, `name`, `affinity`, `bonus`, optional `maxTargets`, and optional `rest:true`. Attack damage uses current ATK plus `bonus` and matching element bonuses. A multi-target attack lets the attacker choose its recipient count, then the defender selects distinct recipients one at a time; victory stops resolution immediately. `pierceDefense` ignores a fixed amount of DEF. `onHit` supports status objects and `{"type":"leader-heal","amount":1}`, optionally conditioned on `requiresInt`. `attackMana` creates mana on attack. Character, skill and equipped-item attack triggers combine; attachments do not grant a default attack.

`game.summonRequirement.filter` requires sacrificing an eligible allied character before a hand play. Requirements use current ATK, including buffs, locations and equipment. Sacrificed skills enter discard and equipment returns to the armory. Sacrificing your leader loses the match. `game.protections` contains `{"target":{"id":"avery","minStats":{"atk":10}},"amount":1}` objects and reduces all matching allied damage, including Burn. Equipment supports `onEquipShield` and `lowHpGuard:{"hp":5,"amount":1}` in addition to its stat bonuses.

Mana belongs to each player separately. Ending a turn preserves unspent mana for reactions during the opponent's turn. At the start of the owner's next turn, their pool clears, start-expiring buffs expire, statuses resolve, production occurs, and then a card is drawn (except the first player's opening turn). Lethal damage ends the match before further production or drawing. Destroyed locations retain only their printed production, never active auras or extra turn-start effects.

Attachments stay on the skill/equipment card's menu. Abilities on equipped items are shown in separate sections on the equipped character. Existing automatic passive/triggered effects remain automatic. Printed attacks remain in `attacks`, and attached attack skills still supply attacks; an activated effect does not grant a default attack.

Plain rule tags use the shared formatter, including future tags, without per-tag CSS. Authored card-maker text is preserved when `useAuthoredRules` is enabled. New mechanical operations beyond those above need a shared engine handler, rather than a special case for each card.


## Shared card source

`tcg-cards.json` is the source for the game, library and card maker. Each entry keeps its stable archive ID (such as `001`) and a stable `game.id` (such as `avery`). Edit `name`, `rarity`, `art`, `role`, `subtype`, `stats` and `design.art_position` there. `game` holds costs, affinity, equipment bonuses, abilities and passive parameters. `cards.js` derives all normal rule text from those parameters; no duplicate rules array needs updating.

Avery, Kiara and Pyrus retain their authored `additional` paragraph layouts with working gameplay mechanics. `{{abilities.summon-effect.effects.0.stats.atk}}` style bindings read the same gameplay values. Array IDs and numeric indexes both work in bindings. Set `abilityId` or `abilityIds` on a paragraph to position its controls; printed attacks use `@printed-` followed by their attack ID. Kiara's requirements and Avery protection use current **Attack**, including buffs and equipment. Generated cards print their activation costs, conditions and once-per-turn limits from the same data that enforces them.

`decks` holds the built-in 39-card lists, leader and district selections. Each profile supports up to 10 saved decks in its `tcg_decks` save-data field. Offline profiles stage saves locally; connected local or hosted D1 profiles upload through the existing revision-checked `/api/save` route. Guest decks remain in browser storage, separate from signed-in profiles. The menu provides image-based View and Edit flows; overwriting retains the deck ID. No generated card images are stored in profile data.

Opening Redraw is optional and off by default. Each player privately chooses any opening cards to replace once. The replacements come from the current deck before the returned cards reshuffle. Both hands remain seven cards; the starting player still skips the first turn draw. Rematches reuse both configurations and the opening rule, and alternate the starting player.

Discard piles are public and ordered oldest to newest in state; the last card is displayed face up. Defeated characters are placed after their discarded skills so the character is on top. Equipment returns to the armory. Destroyed locations go to discard; `ruins` now contains only retained mana-source records, not a second copy of the location card. Both piles remain inspectable during defense and after victory.

## Shared effect presentation and card costs

Use existing effect primitives to create custom cards without adding UI handlers. `shared/effects.js` defines the editor vocabulary and templates. `shared/effect-text.js` produces the effect sentences used by printed cards and summaries; `shared/effect-summary.js` adds timing, costs, limits and resolution order. `game/engine.js` validates the entire activation before spending resources. The card picker and AI consume the same `abilityChoices` descriptors.

An optional `discardCost` is paid before effects, independently of mana. It accepts one to five distinct hand cards; `filter` uses the same type, element, ID and stat filters as deck search. These costs also make automatic triggers optional reactions. For example:

```json
{
  "id": "new-perspective",
  "trigger": "activated",
  "target": "self",
  "limit": "turn",
  "cost": {"colorless": 1},
  "discardCost": {"amount": 1, "filter": {}},
  "effects": [{"type": "draw", "amount": 2}]
}
```

Use `{"type":"skill"}` to require a Skill or `{"id":"skill-frost"}` to require that exact card. Duplicate selections, unavailable cards, and invalid mana payments reject the whole activation without mutation. A card spent as a cost cannot also be attached by that activation.

To add an entirely new primitive, add its template in `effects.js`, sentence in `effect-text.js`, validation/execution in the engine, and tests for atomic failure and successful resolution. New cards composed from existing primitives need data only. Prefer generated wording or `{{path.to.value}}` bindings so text follows edits to mechanics.

## Feedback and character galleries

`game/card-feedback.js` leases temporary foreground emphasis to damage, healing and effect cues. Overlapping cues release independently. Status positions update only on scroll, resize, layout changes and card motion; there is no permanent animation loop.

Cards can have `character_tags`, such as `["C1"]` or `["C2","C6"]`. A character card identifies its character. Use the editor to add tags manually to other card types. The public gallery and character-profile previews use `shared/character-tags.js`. Public gallery URLs accept `?character=C10&card=kiara`.

## Website rendering and lobby

Cards render directly from the shared cached HTML face and original artwork URLs. Rules, stats, frames, and formatting appear immediately without a screenshot or PNG generation step. Visible table/gallery artwork is downsampled to 216 pixels wide in memory, using a bounded shared preview cache; expanded cards load the original image directly. Preview failures fall back to normal original-image loading. Browsers without image-bitmap support use normal images. No generated image files are required, and setup never waits for an image-render queue.

The introduction page embeds the lobby in `[data-tcg-play]`; Play links target `#play`. `play.html` is the dedicated duel tab and redirects direct visits to the integrated lobby. `game/navigation.js` notifies the corresponding launcher on menu return and closes the duel tab, with a same-origin lobby fallback when a browser cannot close it.

## Character editions and editor access

The built-in library keeps one character card per C-number. Source cards 001–006 remain Avery, Kiara, Pyrus, Kaden, Teddric and River. Retired edition IDs are absent from the gallery and editor; `shared/card-aliases.js` upgrades older saved deck references on read, fills excess duplicate slots from a compatible preset, and does not rewrite stored records until saved. Tempest Constructs now uses Atlas instead of the retired Ceresara edition.

The card editor is available to Avery’s account or offline use (localhost, an offline profile, or a disconnected browser). `shared/editor-access.js` controls editor links; `editor/boot.js` gates direct visits before importing the editor application. Folder writes recheck access, and profile/connection changes can lock the UI while preserving its draft.

Damage events record the source element and actual HP loss on the recipient. `game/damage-feedback.js` draws one bounded, CSS-only elemental impact per visible hit. Reduced-motion mode uses a short opacity fade. Optional `damage.affinity` overrides the source element and generates matching effect text.


## Compact printed reminders

Printed rules must stay in the **lower half** of the 430 × 602 card (the rules box may not start above y = 301). Generated wording is deliberately short so this holds for every card: “Produces 1 [Fire] per turn.”, “Apply 1 [Burn] for 2 turns.”, “Pay 2 HP”, “Sacrifice 1 construct”, “Ready an ally; Give it +1 DEF…”. A named effect prints only its name and amount; tapping [Name] gives the full explanation. A second effect on the same chosen card reads “it/them”. Errors and in-game notes keep the fuller wording (for example `skillIdentityText`). The card editor shows a green/red fit bar under the preview and draws the midline when text rises too high; fix it by shortening wording, not by shrinking the type. Printed production persists after defeat; DP and other active effects still end. The DP stat is printed on the card face. Universal rules such as retained production, equipment returning to the armory, skill attachment eligibility, victory conditions and blocking belong in How to Play.

Cards awaiting artwork use the same full-art rules typography as the leaders. Use `compact: true` on a generated paragraph to group linked abilities with their trigger wording inline. Use a trigger tag such as `compact: "Attack"` for a paragraph that should start with that brown heading. Keep the linked `abilityIds` and `ruleTags` so wording follows card edits.

For deployment builds, set `ML_PAGES_OUTPUT_DIR` to a temporary directory outside Google Drive, then remove that generated directory after deploying. Avoid leaving duplicate website uploads or installed tool dependencies inside this repository.


## Ceresara and capped equipment growth

Ceresara is the C20 alter form of Lux: `character_tags: ["C20"]` plus
`character_variant: "alter"`. Preserve both distinct character cards. The retired
alias mapping `ceresara` to `lux` must remain removed.

The 080–086 expansion uses existing effect primitives: cleanse/heal, optional
paid on-defeat reactions, filtered discard, ready, and capped construct creation.
See `BALANCE.md` for deck intent and verification commands.

Weapon `battle-temper` and skill `combat-mastery` trigger **after-attack**, once per
source each turn. Their permanent ATK buffs use a formula: remaining room below
the cap, bounded to the printed gain. Weapons add at most 2 toward 12 ATK; selected
skills add at most 1 toward 10 ATK. This clamps the result rather than merely
checking a threshold before adding. Current ATK includes equipment and other buffs.
Skills and weapons on the same host each keep their own once-per-turn use.

Kiara and Tempest Cascade use bounded INT formulas for effect damage. Formula
values are floored by `shared/rules.js`. `all-enemies` means enemy characters,
including constructs; it does not damage the district or locations. Keep the
printed formula and the engine data together. Use generated rows and template
bindings so later editor changes update the displayed numbers automatically.


## Element attack modifiers and named effects

See `ELEMENTS.md` for the complete shared schema and character additions.
`element-weaken` and `element-vulnerable` use the same
`affinity`, nonnegative `amount` and `duration` fields as `element-buff`.
A stat `buff` can carry an optional short `label`, such as Enlightened or Weakened.
Labels do not themselves change rules. Cleanse now removes harmful modifiers as
well as statuses, preserving helpful buffs. All attack forecasts use the same
element arithmetic as actual damage; direct ability damage is unchanged.


See [CODEX.md](CODEX.md) for the described effect dropdown, supported named statuses, stat-based/escalating/area attacks, Mage/Sage authoring, online dice permissions and regression checks.

## Guided effect editing

Ability controls follow four compact steps: (1) trigger, requirements and use limit; (2) mana, discard and resting costs; (3) one or more effects in resolution order; (4) affected target and generated result preview. Advanced properties remain in More Options. On-hit lists use the same compact effect editor. New statuses and temporary stat, shield and element effects default to two turns. Duration counters keep their existing timing: status counters advance on the affected player's turn, and modifier counters on the source owner's turn. Charged discharge, permanent Beans, escalating Scorch and explicit end-of-turn rules retain their special timing. Use Turns for effect duration labels throughout the editor, cards and glossary.

Mage/Sage paragraphs combine their mode rule, on-play mechanics and shared aura into one generated section with one Mage/Sage heading. Preserve all `abilityIds` and `ruleTags` when editing these combined sections. Generic spell-mode changes create this same layout.

An `enemy` target with `targetFilter.type` set to `skill` or `equipment` also includes attached cards and armory cards. Removal effects detach these instances before discarding, returning or exiling them; statless attached cards remain valid removal targets. Other enemy effects continue to target the ordinary public field. Dispel Convergence uses this shared path. Indestructible remains enforced by the engine without repeating that reminder on removal cards.

Match counters are additive, optional state under `game.metrics`; `metricsComplete` is set only for new games. Draws count after the opening hand, healing counts only HP actually restored, and HP lost is capped at the target's pre-hit HP. Keep these updates in shared engine paths so local, AI and remote matches agree.

See [ADVANCED-ELEMENTS.md](ADVANCED-ELEMENTS.md) for Overcharge, Element Resonance, lore-based sub-elements and character-restricted awakening Skills.

## Species and affiliations

Character metadata can store `identity: {species: ["Water Spirit"], affiliations: ["District 3"]}` beside `name` and `stats`. The editor offers separate existing-name dropdowns and Add Custom fields, with per-name removal. It keeps legacy subtype text synchronized for older consumers. `shared/identity-tags.js` reads older species spans and canonical character metadata without requiring a bulk data rewrite; exact gameplay filters distinguish species from affiliations. Registered identity names, and capitalized `District N`, are protected from ordinary term/stat/number formatting. Affiliations use a lavender label style; species retain their existing category styles. Filter controls also offer existing names or a custom value. Identity vocabulary patterns are cached and only rebuilt when a new name is registered.

See [ADDITIONAL-COSTS.md](ADDITIONAL-COSTS.md) for HP/stat/rest/in-play discard costs, construct effects/attacks and awakening indicators.

Attachment effects support `zone: "hand"`, `"armory"`, or `"hand-or-armory"` in the Attachment Source dropdown. The default is Hand. Choose a valid recipient character, then select an eligible item in the expanded ability. Awakening Skills always require their normal direct play. Equipment slots and Skill element identity are enforced before payment.

Healing listeners affecting the healed card should use `trigger: "on-heal"`, `triggerScope: "ally"`, and `target: "event-target"`. This binds buffs/shields to the actual healed card rather than a fallback ally. Healing triggers only when HP increases, so a full-health heal cannot generate free bonuses. River’s Renewing Current has no use limit and stacks; both bonuses expire at the beginning of its controller’s next turn.

Lux’s Enlightenment uses the same allied-heal event target, automatically granting its existing +1 ATK/+1 DEF buff once per turn without resting Lux. Its generated paragraph follows the mechanic, replacing the old manual-rest instruction. Light Dilation and Light Bolt are unchanged.

Element reaction listeners use `on-element-reaction` with `condition: {reaction: "true-light"}` (also Lightning, Glass, Ice). `event-target` is the attacker. See [SYNERGIES.md](SYNERGIES.md) for exact hit/resonance conditions and paid reaction behavior.

`shared/condition-display.js` keeps resting checks readable in the editor (Card → Chosen Target / This Character; Must Be → Resting / Active). Redundant resting requirements on pure unrest abilities are omitted from printed text only. The original condition and its engine validation remain unchanged; other requirements stay visible.

Named effects can be managed from **Effects & Abilities** in the sidebar. New named statuses accept per-stack `stats` with `atk`, `def`, `int` and nonnegative `hp` (maximum pool). Their amount and duration are set by the applying card, using the same `status` action as built-in effects. Descriptions are explanations, not executable mechanics. See FEATURES.md for persistence and publishing.

`element-resistance` reduces all incoming damage with its matching `affinity` by `amount` (minimum zero), including attacks and elemental ability damage. Choose amount, target and duration normally; the editor default is two turns. This is a new named effect, [Element Resistance]; the removed generic effect remains unsupported and is not restored to cards.

Sub-element reactions are ordinary abilities with `trigger:"on-element-hit"` and an `elementReaction` configuration. See ADVANCED-ELEMENTS.md for the schema. In the card editor they are added from a section’s **+ Effect** control (choose a Reaction instead of a regular effect) and edited inside that section; the section records them in `reactionIds`. They are never automatically printed: a new reaction in an empty section writes “[Name]” as its custom wording so it is visible and tappable. The configuration selects the opponent's pre-hit statuses (any/all), damage element and named reaction. Actual outcomes remain in the normal `effects` array, including multiple buffs/debuffs and mixed self/opponent outputs. `elementReaction.description` is optional explanatory prose; it never controls execution.


## Guided ability editor

Every linked ability is edited as four plain questions, each restated in words:

1. **When does it happen?** Trigger, plus **Who sets it off?** for automatic triggers (`triggerScope`: this card, any ally, any opponent, anyone). A sentence such as “When any ally (including this card) is healed” and “Started by: Any ally” always shows the result.
2. **What does it cost?** Only non-zero mana is shown as chips; discard, rest and other costs are added with buttons. Free abilities say so.
3. **Who does it affect?** Targets are grouped by side (Your side, Opponent’s side, Either side, From the trigger). Coloured tags: gold = self, green = your side, red = opponent, purple = both, blue = the card that set it off. Each effect step repeats its own tag, and card-flow effects (draw, mana, search…) show **You**.
4. **What happens?** Effect steps in order; “Card reads” shows the final printed sentence.

`shared/ability-explain.js` holds this vocabulary (`triggerSentence`, `initiatorText`, `targetInfo`, `effectTargetInfo`, `effectPurposes`). Keep labels there so the editor, effect manager and explanations agree.

## Attacks on Skills and Equipment

Skills (attack mode) and Equipment can carry printed `attacks` like characters (**+ Effect → Attack (uses the equipped character’s stats)**). The equipped character uses them with its own ATK and modifiers; the attack id is `item:<attached card uid>:<attack id>`. `characterAttacks(card)` in `game/engine.js` lists every attack a character can use (printed, attached attack Skills, and attacks on attached Skills/Equipment); the game buttons, AI, hints and cues all read it.

## Tag boxes in custom wording

Highlight words in a card paragraph and press **▣ Tag Box** in the toolbar to wrap them in the dark heading box (`<b class="box box1">…</b>`, like “Attack” or “On Summon”). With the cursor inside a box, the same button removes it.

## Per-step targets

Each step in **What happens?** can override **Affects** (Advanced) with any choice from **Who does it affect?**. Group targets (self, leader, district, all allies, all enemy characters, locations, every card, the card that set it off) resolve directly. A step that picks one card (another ally, one enemy, any character…) different from the ability’s main target gets its own choice, `choices['target:<step index>']`, shown as “Step N affects”; automatic uses take the triggering card if eligible, otherwise the first eligible card. The ability’s “Only affect cards that match” filter applies to the main target only.

## Trigger filters

“When … takes damage” can be narrowed with `triggerElement` (one element), `damageSource` (`attack` or `effect`) and `minDamage` (1–99). “When … declares an attack”, “After … finishes an attack” and “When an attack targets your side” take `triggerElement` (the attack’s element). Leaving them out means any. The events carry `affinity` (and `attack` for damage); `shared/trigger-filters.js` checks them in `dispatch` and writes the editor sentence (“takes 3+ [Fire] damage from an attack”) and the printed prefix (“From 3+ [Fire] attack damage:”, “With a [Water] attack:”). Named-effect abilities support the same filters.

## Named effects and additional effects

**Effects & Abilities → Named effects** edits each effect’s name, Buff/Debuff type, explanation, stat change per stack, and **additional effects while active**. Effects have no icons. In the expanded card view an effect reads “[Frozen]” or, while it has turns left, “[Frozen] - 1 Turn” (stack amounts such as “[Burn] 2” are kept).

Additional effects are stored as `statusDefinitions[id].abilities` and use the same ability editor. They are free automatic abilities of the card carrying the effect (owner = that card’s controller, `self` = the affected card). Rules: automatic triggers only (no `activated`, `on-summon`, `on-play` or `on-element-hit`), no costs, `limit` is `none` (default) or `turn`, at most six per effect. Set `perStack: true` on an effect with a numeric `amount` to multiply it by the effect’s stacks. The engine adds these listeners in `statusListeners` inside `dispatch`; they also fire for a defeated card’s `on-defeat`. Explanations (glossary and in-game details) append each additional effect’s trigger sentence and outcome. Validation lives in `shared/effect-customization.js` (`statusAbilityError`).

**Everything a named effect does is an ability.** Built-in behaviour lives in `shared/status-codex.js` (`behaviour`) and is edited with the same ability editor as cards:
- Things that happen use normal triggers: turn-start ticks (Burn, Electrocute, Scorch, Rapid Recovery, Vert, Rouge, Jaune, Life Drain) and `on-attack` (Angel’s Touch). A card’s own turn-start ticks run inside the status timer (`runStatusAbilities`) before it counts down; their damage is credited to whoever applied the effect. A damage step with `drain:true` heals that card by the HP lost.
- Always-on rules use the trigger `while-active` (named effects only) with these actions (`passiveEffectTypes` in `shared/effects.js`): `prevent-actions {actions:[attack|block|abilities]}`, `attack-damage-taken {amount (± per stack with perStack), affinity, minStacks, removeAfter}` (Marked, Super Shield, Charged’s discharge), `ignore-defense`, `prevent-damage`, `prevent-destroy`, `crit-roll`, `attack-applies {affinity,id,turns}`, `transform {affinity,id,turns}` (Electrocute → Frozen), `grow {amount,max}` (Scorch), `keep-effects {ids}` (Infinity Beans), plus `element-buff` without a duration (Black Ice, Blanc, Noir). The engine reads them through helpers such as `statusPrevents`, `statusAttackDamage` and `statusTransforms`.
- `rules` holds only basics: `noStacks`, `defaultAmount`, `maxStacks`, `duration` (1–20 turns or `'permanent'` = until another effect removes it) and `expires` (`end` default, or `start` = count down at turn start after its ticks). A status action on a card uses the effect’s duration unless it sets its own `turns`; permanent effects ignore card turns.
- `color` (optional, `#rrggbb`) recolours [Name] everywhere it is printed; without it the built-in colour is used. The effect page shows each name in its colour and has a colour picker with “Use default”.
- `kind` is `buff`, `debuff` or `neutral` (**Marker**: does nothing by itself; other cards check for it in conditions and reactions). Markers need no stats or abilities, and Cleanse keeps them.
- **Remove Named Effects** (`remove-status`, `shared/status-removal.js`): `mode` `choose` (player picks from matching effects on the cards it can affect; automatic uses pick the strongest), `random` (`amount`), `specific` (`id`) or `all`, with `category` `buff`/`debuff`/`neutral`/`any`. Usable in abilities (for example After an attack → the card that set it off) and in an attack’s After dealing damage list. Works on permanent effects.
- `statusDefinitions[id]` stores only what differs from the built-in version; `{removed:true}` deletes a built-in effect (only when nothing uses it; restorable from the list). Older rule switches are converted to abilities on load (`migrateStatusDefinition`).

**Attacks** (printed character attacks, construct attacks and an attack Skill’s own attack) use one panel with the same step layout as abilities: what it does (name, element, damage source, bonus), who it hits (pattern, recipients), what it needs (rest, condition), and optional extras that can be added or removed (Overcharge, Element resonance, Sub-element, Crit roll, Ignore DEF, Ignore some DEF, INT check, After dealing damage, Heal after attacking, Mana when attacking). An attack Skill’s fields stay on `game` (kind `skill-attack` in `editor/fields.js`); its section shows one **Attack** panel instead of separate card-rule panels, and **+ Effect → Attack · [card]** links it back into a section if it was unlinked.


Editor text boxes for custom paragraph wording and reaction/effect descriptions use the card formatter while you type: bracketed names become Title Case ([Glass]), stat words become capitals (ATK, DEF, INT, HP, DP) and are coloured. `titleCaseBrackets` in `shared/formatter.js` applies the same rule wherever text is formatted.

## Newer ability and attack fields (2026-12)

| Field | Where | Meaning |
| --- | --- | --- |
| `resting: "only"` / `"never"` | ability | Works only while its card rests / stops while it rests. Leave it out when resting does not matter. Editor: "Resting" in the cost step. |
| `trigger: "while-active"` with a `stat-aura` step | card ability | "While this card is in play": changes the stats of matching cards (`filter`) as long as the card stays in play. Nothing is stored on the affected cards. |
| `attackCost` | attack | Mana paid each time the attack is used. |
| `targeted: true` | attack | The attacker chooses one enemy character or location, and the attack hits it at once (no blocking step). Leaders and districts can never be chosen. |
| `fixedDamage` | attack | Damage does not start from ATK. Used by location attacks. |
| `triggerScope: "ally"` | automatic ability | Reacts when an ally is the event card (a location can hold a reaction for your characters). |
| `stacks` | "Remove named effects" step | Removes that many stacks instead of the whole effect (Lightning removes 1 [Charged]). |
| `unequip` | effect step | Returns all equipment on the affected cards to its owner's armory (it must be paid for again). |
| `win-game` | effect step | The ability's owner wins. Use with a condition, e.g. Dawn Accord: `{left:{of:'spells',stat:'count'},operator:'gte',right:4}`. |
| `spells` / `enemy-spells` | condition and formula subject | Sage spells in play for you / the opponent. |
| `filter.subtype: 'sage'` or `'mage'` | search / recover filter | Matches skills by spell mode ("Search your deck for a Sage spell"). |
| `restDP` | character | +N DP while the character rests ("While Resting: +1 DP while resting."). |
| reaction `target: 'all-enemies'` | element reaction | The reaction affects every enemy character (Wildfire). |

### New effects in [brackets] (built in, editable in the Effects editor)

| Effect | Rule | How it is built |
| --- | --- | --- |
| [Poison] | Loses X HP at the start of each of its turns; permanent until removed | turn-start damage tick, `duration: 'permanent'` |
| [Bleed] | Takes X extra damage from every attack hit | while-active `attack-damage-taken` +1 per stack |
| [Marked] | Incoming attacks must hit it first (characters and locations only; leaders and districts are never forced). Targeted attacks must pick it too | while-active `must-be-hit-first` (new passive step) |
| [Armor Break] | −2 DEF per stack, 1 turn | stat −2 DEF per stack |
| [Silence] | Its abilities cannot be used and do not trigger, auras included (effects placed on it still work) | `prevent-actions: ['abilities','triggers']` |
| [Rooted] | Cannot rest: cannot attack or use abilities that rest it; can still block | `prevent-actions: ['attack','rest']` |

New prevent-actions values: `triggers` (the card's own automatic abilities and auras stop) and `rest` (cannot pay "Rest self" costs). New element reactions: **Wildfire** (Wind on [Burn] → every enemy character gains [Burn]) and **Mud** (Water on [Earth Aura] → the target is [Rooted] for 1 turn).

Buff steps record which card and ability granted them, so the match screen's stat-source popup can name them. Card text shows each attack's element ("Deal [Water] ATK + 1"), taken from the attack's sub-element or element, else the card's.
