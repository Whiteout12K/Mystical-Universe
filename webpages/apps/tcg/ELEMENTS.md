# Element effects and character roles

Read alongside `ABILITIES.md`, `FEATURES.md`, and `BALANCE.md`. The card source is
`tcg-cards.json`; the same rules drive previews, active play, AI and online rooms.
These flat, turn-based effects adapt ideas from `images/mlg-assets/data-effects.json`.
They do not copy the ML Game's percentage or real-time rules.

## Shared effects

| Editor effect | Stored type | Result on matching attacks |
| --- | --- | --- |
| Element Damage Bonus | `element-buff` | Recipient deals +X damage |
| Weaken Element Attacks | `element-weaken` | Recipient deals X less damage |
| Resist Element Attacks | `element-resist` | Recipient takes X less damage |
| Element Vulnerability | `element-vulnerable` | Recipient takes +X damage |

Choose an element, positive whole amount (or bounded formula), recipient and
expiry in the editor. These effects apply to **attacks of that element**, not
mana production, healing, damage-over-time or direct ability damage. They stack
additively. Outgoing damage cannot fall below zero. Incoming bonuses/reductions
combine with DEF, guard and shields in the shared damage preview and resolution.
DEF piercing does not bypass elemental resistance. A modifier records its caster's
turn ownership; `turn` expires at that turn's end, `next-turn` at the start of that
caster's next turn. Permanent effects do not expire.

For named stat buffs/debuffs, choose Change Stats and set its optional Effect Name:
for example `Enlightened` with +1 ATK/+1 DEF, or `Weakened` with -2 ATK. Names are
display labels; the configured effects supply the actual rules. Stat debuffs must
use negative stats; elemental debuffs use positive amounts with their debuff type.
Cleanse removes harmful statuses and harmful stat/element modifiers while preserving
helpful buffs, resistance and shields. No new bespoke card-specific engine cases.

Status labels show `[Water Boost] +2`, `[Water Weakened] −2`,
`[Fire Resistance] −2`, or `[Water Vulnerable] +2`. Named stat effects also appear
in expanded views; overhead stats avoid repeating unnamed stat changes. The
master formatter colors element-prefixed brackets by element across all surfaces.

## Character distinctions

| Character | Added or improved role |
| --- | --- |
| Pyrus | Pays Fire to amplify Fire attacks this turn |
| Lucy | Tailwind grants Wind damage and a small shield |
| Charlotte | Soul Fray weakens Water attacks and exposes targets to Shadow |
| Atlas | Blocking rewards a shield and Water mana, once per turn |
| River | First allied heal grants its recipient a Water damage boost |
| Lux | Enlightenment gives ATK and DEF until the next turn |
| Carla | Pressure Front exposes one target to Wind attacks |
| Raymond | Optional paid attack-window protection for a chosen ally against Fire |
| Marin | Armor Piercer breaks shields and creates Fire vulnerability |
| Ted | Grounding Array combines DEF with Wind resistance |
| Amos | Suppressing Order reduces an enemy's ATK |
| Jane | Regrowth heals and supplies a named DEF buff |
| Cedric | Bastion's DEF boost now lasts through the opposing turn |
| Alteria | Summoning exposes enemy characters to Water attacks |
| Josh | Hold the Line combines a shield with Shadow resistance |
| Ceresara | Healing-to-Wind refund has consistent wording and a once-per-turn limit |

Avery, Kaden and Kiara retain their existing distinct cores. Purifying Gale now
requires Light only, matching Ceresara's authored Light identity. Two new skills:
**087 Dawn Accord**, Light damage support plus healing; **088 Riptide Sigil**,
Water vulnerability plus Charged setup. Riptide's paid ability also needs Shadow;
that is an activation cost, while attachment uses its printed Water identity.

## Files and checks

- `shared/element-effects.js`: common type list, signed modifiers, damage intake and cleanse classification.
- `shared/effects.js`, `effect-text.js`: editor vocabulary/defaults and generated rules.
- `shared/modifiers.js`: labels, stacking and expiry.
- `game/engine.js`: atomic validation, effects, forecasts and actual combat.
- `game/ai.js`: public-board valuation of relevant buffs, debuffs and resistance.
- `editor/model.js`, `validation.js`, `fields.js`: saving and authoring controls.
- `shared/formatter.js`, `formatter.css`: bracket styling, shared on mobile and desktop.
- `tests/test-tcg-element-effects.mjs`: gameplay, expiry, cleanse, optional payment and invalid-input checks.

Run `node --test tests/test-tcg-element-effects.mjs tests/test-tcg-deck-eligibility.mjs`.
Run `node scripts/tcg-balance-audit.mjs /tmp/tcg-elements-balance.json` for the fixed
24-match regression sample. Latest sample: Radiant Vanguard 11 wins, Tempest
Constructs 13; all completed, average 14.875 turns, no rejected actions. This is
AI regression evidence; human play should guide further balance decisions.

See [ADVANCED-ELEMENTS.md](ADVANCED-ELEMENTS.md) for Overcharge, Element Resonance, lore-based sub-elements and character-restricted awakening Skills.
