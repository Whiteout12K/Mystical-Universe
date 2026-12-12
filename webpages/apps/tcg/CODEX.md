# Effect codex, attack patterns, Mage and Sage authoring

Read `FEATURES.md`, `ABILITIES.md`, `ELEMENTS.md` and this file before changing
card rules or the editor. Keep all outcomes in the shared engine. Browser UI and
online rooms reuse the same implementations; no card-specific UI handlers.

## Described effect dropdown

Every effect step has one Effect dropdown, a description and only its relevant
fields. Add Effect uses the same selector. Named choices such as `[Blind]` are
presets saved as `{type:"status",id:"blind",amount:0,turns:1}`. They are not new
JavaScript handlers. `shared/status-codex.js` defines names, descriptions, stat
contributions and whether an effect is beneficial or harmful. `shared/effects.js`
defines the underlying action vocabulary. Custom names for stat modifiers remain
available through Change Stats → Effect Name. Requirements can inspect statuses.

Card adaptations use flat values and target-turn durations, rather than the ML
Game's real-time seconds, percentage rates and movement distances. Supported:

- Burn, Scorch (increasing 1→2→3→4 ticks), Frozen, Marked, Charged, Electrocute.
- Blind prevents attacks but permits abilities and blocks. Midnight Frost prevents
  blocking but permits attacking/abilities. They are distinct from Frozen.
- Attack Up/Down, Defense Up/Down, Intelligence Up/Down, HP Increase, Fatigue,
  Enlightened and Armor Weakness. HP Increase expands the pool and current HP;
  expiry clamps current HP to the remaining maximum.
- Angel's Touch grants ATK and heals on declaring an attack. Rapid Recovery and
  Vert heal on affected turn starts. Life Drain heals its source by HP lost.
- Black Ice adds Water attack damage and applies Midnight Frost after a damaging hit.
- Crit requires one visible d6 roll before recipients resolve. Add the result to
  every hit of that attack. Super Shield reduces each attack by its amount.
- Invincibility prevents damage; Indestructible prevents damage and destroy.
  Exile and return effects bypass these protections but cannot remove leaders/districts.
- Infinity Beans adds flat HP/ATK/DEF/INT and preserves bean durations. Rouge grants
  ATK with turn-start HP loss; Jaune deals turn-start AoE; Vert heals; Bleu grants
  DEF; Violet grants INT; Blanc boosts Light; Noir boosts Shadow. The last four
  include explicit card adaptations where the source has no completed behavior.

Charged and Infinity Beans persist. Other statuses count the affected player's
turn starts; a status reaching zero remains through that turn and expires at its
end, except damage-over-time statuses, which expire after their final tick.
Infinity preserves bean duration while their per-turn effects still run. Cleanse
removes harmful statuses/modifiers and preserves beneficial ones. Applying the
same named effect refreshes duration and keeps the stronger amount; Charged
stacks to five. Infinity Beans cannot be cleansed.

Not adapted: real-time movement/knockback, camera-facing/back attacks, cooldown
seconds, stamina/energy gauges, lifelink health synchronization, or undefined
random invention outcomes. Do not display them as functional card effects until
there is an explicit turn-based rule and implementation.

## Attacks

Choose Damage Source: own ATK/DEF/INT/current HP, target ATK/DEF/INT/current HP,
or Escalating. Advanced formula controls set multiplier, rounding and bounds.
Escalating attacks store uses on their character, start at a configured value,
increase by a step and stop at a cap. This is separate from Scorch's rising DoT.
Returning a character resets its per-instance uses when replayed.

Patterns: single blocker; cleave with distinct blockers; all enemy characters;
enemy field (characters, locations and district); random distinct enemy characters;
or both fields. Area attacks cannot be redirected to a blocker and resolve
as a batch, with one after-attack event. Normal DEF and shields still apply unless
the attack ignores DEF. Block-only bonuses do not trigger during area attacks.
Statless Mage/Sage spells do not attack, block, or receive damage.

`attackDefinitionError` validates supported patterns, sources, scaling and 1–24
recipients. Enemy-stat formulas use the selected recipient's live stat. Dice and
random targets use the engine's random source; the online room supplies secure
randomness. Clients never submit a die result. Forecasts identify randomness;
the battle log records the actual die result and damage.

## Skill modes

Identity → Skill Mode chooses:

- **Attack:** pays to attach to a character with matching elemental identity.
- **Mage:** pays once to cast into the spell row, then selects and resolves one
  ability. It goes to discard exactly once, with no attachment. The cast cost is
  on the card; ordinary on-play resolution has no second mana cost. An unresolved
  Mage must resolve or be discarded before ending the turn; discarding gives no refund.
- **Sage:** stays in the shared row, offset from the DP indicator. Shared Aura
  supplies an element attack modifier or ATK/DEF/INT changes for both sides.
  Abilities can use triggers, requirements and all-field targets for more elaborate
  shared conditions. Sages are statless: remove them with destroy/exile/return
  effects, not combat damage. Dispel Convergence is a dedicated counter.

Switching modes removes stale attack-only rows/settings from the editor. Mage and
Sage retain `type:"skill"` for library filters/deck validation and have `spellMode`
plus their visible subtype tag. `shared/spells.js` distinguishes attack skills,
validates spell definitions and refreshes shared auras after play/removal/restore.

New board actions: Return Character & Attachments returns the character, every
attached skill and equipment to hand. Destroy follows normal defeat handling.
Exile removes the card and attachments to a public exile zone. All reject leaders
and districts before spending mana. `character` targets either side; `enemy`
includes Sages as well as ordinary field cards. Use a type filter for dispels.

## File map and verification

| Responsibility | Files |
| --- | --- |
| Codex definitions and stat contributions | `shared/status-codex.js`, `shared/modifiers.js` |
| Attack presets, limits and descriptions | `shared/attack-patterns.js`, `shared/abilities.js` |
| Mage/Sage semantics and shared auras | `shared/spells.js`, `shared/cards.js` |
| Effect actions, damage, dice, batching and removal | `game/engine.js` |
| Described dropdown and mode controls | `editor/fields.js`, `editor/app.js`, `editor/model.js` |
| Spell row, die button and action routing | `game/play.js`, `game/features/features.css` |
| Online authorization and projection | `workers/tcg-rooms/src/game-room.js`, `game/online/engine-bridge.js` |
| Decision ownership and AI evaluation | `game/automation.js`, `game/ai.js` |
| Replay spell/aura state | `game/features/match-session.js`, `game/features/replay.js` |
| New cards and templates | `tcg-cards.json` (089–105; updated 003/087/088) |

Run `node --test tests/test-tcg-codex.mjs tests/test-tcg-codex-online.mjs`.
Run `node scripts/tcg-balance-audit.mjs /tmp/tcg-codex-balance.json`.
`tests/fixtures/tcg-codex-ui.html` tests the real editor control, Mage resolution
and resumed Crit UI. Its Restore Previous Local Save button restores the saved
local test profile. Keep fixtures and temporary releases out of production assets.

## Finding and editing every bracketed effect

`shared/effect-directory.js` indexes named statuses, card reactions (including
construct reactions), generated elemental modifiers, custom stat labels and
bracketed wording. Effects & Abilities uses that index and links each entry to
its source card/ability. Status steps in an individual card editor also have an
**Edit [Name] definition** button. Searching includes the source card names.

A **named status** has shared stats, duration and automatic abilities. Use
**Apply a Status → [Name]** to apply its complete behavior. A Change Stats label
only names that particular stat modifier; it does not grant a status's abilities.
Unconfigured brackets are shown as **Wording only**, with a Create named effect
button. Brackets never infer or execute arbitrary instructions from prose.

Named effect abilities can use **When … gains or refreshes an effect**, or check
**Also when this effect is applied or refreshed** alongside another trigger.
That checkbox uses the same ability ID/use limit for both events. The **While
resting** setting is honored for statuses too. Enlightened uses a ready ability
while resting, on application or rest, once per turn **per affected card**.
Reapplying the effect does not reset that limit. Its stat bonuses stay separate
from this allowance and refresh rather than adding duplicate modifiers.

All gameplay status application paths dispatch `on-status-applied` through the
shared engine. Status-owned abilities execute as their holder, for that holder's
controller; each step's recipient override (including `event-target`) is respected.
Named definitions rebuild the normalized name lookup on edits/renames/deletions.
The editor reuses formatted text while typing ordinary wording and clears that
cache when shared effect definitions/explanations change.

Regression coverage: `tests/test-tcg-effect-lifecycle.mjs` checks holder ownership,
recipient-specific limits, application/rest timing, stat bonuses/expiry, directory
coverage, construct references and lookup invalidation using temporary fixtures.

## Invisible and targeting protection

`[Invisible]` is a buff with two editable While Active steps:
**Cannot Be Targeted by Opponents** (`prevent-targeting`) and
**Cannot Be Returned to Hand** (`prevent-return-hand`). It defaults to two turns
and has no strength/stacks. Both protections can be reused on other named effects.

Opponent-chosen attacks, abilities and independently chosen effect steps exclude
the protected card. Allied support and choosing your own blocker remain legal.
Area/random effects and automatic event recipients are not chosen targets. Return
protection applies to both players, including group returns and returns with all
attachments. Selection helpers and the shared interpreter enforce these rules,
so AI, forecasts and online commands use the same legality checks.

`tests/test-tcg-invisible.mjs` covers target lists, illegal commands, allied support,
step targets, both return variants, group return protection, blocking, area hits
and expiry with temporary card fixtures.
