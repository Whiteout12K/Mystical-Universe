# Starter-deck synergy and AI maintenance

All card changes live in `tcg-cards.json`. Generated paragraphs reference the same abilities the engine executes. Keep card IDs, leader IDs and the 40-card/two-copy rules stable.

## Radiant Covenant — Avery

The engine is actual healing → River's Water/Shield bonus and Lux's Enlightened → attacks/draw. HP payments do not count as damage; healing must really increase HP. HP costs always leave at least 1 HP.

| Package | Cards and operations |
| --- | --- |
| Recovery | Luminous Sanctuary heals and shields; Purification Grove cleanses/heals and grants a small temporary HP pool on healing; Aquia Harbor discards to heal and unrest an ally. |
| Fire investment | Furnace Pulse trades allied HP for ATK; Ember Conversion permanently spends allied ATK for Fire/Light mana; Inferno and Dawnfire use HP for ATK pressure; Ascending Flame converts a permanent ATK point into Fire mana. |
| Construct support | Lux retains Light Avatars and Enlightened and adds a paid HP-based Light AoE. Light Compression pays mana and a discard to grant constructs +2 ATK/+2 HP/+1 DEF for two turns. |
| True Light | Radiant Strike, Dazzling Flare and Light Compression use True Light. Light damage into Burn/Scorch emits a printed True Light reaction; Sanctuary buffs the reacting attacker, and Dazzling Flare heals the leader. |
| Cards and unrest | Training recovers equipment and filters the hand, plus a separate discard-funded unrest. Radiant Strike can repeatedly unrest its wearer, but each use spends Light, 2 HP and a hand card. No free ready/heal/mana loop. |

## Tempest Engine — Kaden

Constructs are consumable resources as well as blockers. Sky Passage, Mirror Refuge and Deflecting Edge trade a construct for unrest and defensive stats; Reclamation Dock and Echo Capacitor convert one into three mana; Shadow Observatory and Riptide Sigil recover useful discarded cards. Shadow Severance trades a construct for draw/INT, Shadow Miasma Lance recovers a Skill and INT, and Tempest Cascade converts a body into Water/INT before its paid Charged AoE. Mana Conduit permanently spends INT for Water/Wind mana.

Raymond replaces one duplicate Charlotte in this deck. His Glassworks creates a named Glass construct with a Water attack, Wind resonance and a defeat effect that deals 1 Water damage and applies 1 Charged to opposing characters. The original material remains private until the normal reveal/discard step. Kiara adds a once-per-turn INT/DEF reward for an allied Lightning reaction. Her existing pulse and character stats remain intact.

## Shared elemental reaction API

- `on-element-reaction` is an automatic trigger in `shared/rules.js`.
- A condition `{reaction: 'true-light' | 'lightning' | 'glass' | 'ice'}` selects the reaction. The editor offers both the trigger and condition dropdown.
- `triggerScope: 'ally'` watches your side; `target: 'event-target'` means the reacting attacker, not the opposing recipient. The event records `victimUid` separately.
- Reactions require explicit printed abilities; positive damage of the configured element must hit an opponent with the configured pre-hit statuses. Any/all lists and outcomes are editable. Shielded zero-damage hits do not trigger rewards.
- Default True Light reacts to Burn/Scorch + Light, Lightning to Frozen/Midnight Frost + Wind, and Glass/Ice to Charged/Electrocute + Water. Glass grants DEF and Shield; Lightning debuffs and adds Charged; Ice debuffs ATK and prevents blocking. No resonance prerequisite remains. See ADVANCED-ELEMENTS.md for the complete editable defaults.
- Reaction rewards use ordinary abilities/limits/costs. They are not card-ID branches. Paid reactions remain optional.

## Costs and loop safeguards

Use `additionalCosts` for HP/stat payments and construct sacrifices. `discard-in-play` with `subjects: 'constructs'` spends an actual owned construct, runs defeat/recovery triggers, and never spends a leader or district. A chosen buff/unrest recipient cannot be the sacrificed card. All choices and combined costs validate before payment. Permanent stat costs carry `paidCost` and cannot be cleansed away.

## AI

`game/ai-choices.js` ranks public investment for cost choices: expendable constructs before developed characters or critical cards. `aiDefender` values the card actually lost, avoiding misleading overkill-per-HP scores, and strongly preserves low-HP leaders and districts. `game/ai.js` evaluates real engine copies, rewards ready attacks and useful buffs, and assigns increasing danger to low critical HP. Tactician checks at most three promising plans against a bounded public-board reply; opposing hands/decks are masked before this simulation. No private card identities inform that reply.

## Verification

```sh
node --test tests/test-tcg-deck-synergy.mjs tests/test-tcg-ai.mjs tests/test-tcg-additional-costs.mjs tests/test-tcg-advanced-elements.mjs
node scripts/tcg-balance-audit.mjs /tmp/standard.json standard 12
node scripts/tcg-balance-audit.mjs /tmp/tactician.json tactician 3
```

The audit accepts difficulty and 1–64 shuffle seeds; each seed plays both starting seats. Completed games and zero rejected actions are necessary checks. Sample win rates do not establish equal human balance. Review both AI levels and the in-game balance notebook before further number changes.
