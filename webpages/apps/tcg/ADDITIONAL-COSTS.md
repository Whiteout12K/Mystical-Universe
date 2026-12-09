# Additional ability costs, constructs and awakening indicators

The editor's **Costs → + Other Costs** adds a list of costs alongside mana, discard-from-hand and Rest Self. Each item selects its type, payer, eligible group, amount and optional card filter. Multiple costs must all be payable. The regular card-choice menu selects individual payments; no extra confirmation window is added.

```json
{
  "id": "collective-focus",
  "trigger": "activated",
  "limit": "turn",
  "target": "self",
  "cost": {"water": 1},
  "additionalCosts": [
    {"type": "rest", "who": "other", "subjects": "constructs", "amount": 2},
    {"type": "hp", "who": "self", "subjects": "characters", "amount": 2},
    {"type": "stat", "who": "self", "subjects": "characters", "stat": "atk", "amount": 1}
  ],
  "effects": [{"type": "draw", "amount": 2}]
}
```

Cost types:

- `rest`: rest X distinct active allied characters/constructs. Rested, attacked or Frozen characters cannot pay. `who: other` excludes the host; `ally` can include it. Self-rest costs one action and cannot double-pay the same action as `exhaust`.
- `hp`: pay current HP from self, a chosen ally/other card, or every matching ally. `who: all-allies` charges each eligible card; a low-HP card is never silently skipped. Payments must leave at least 1 HP. HP payment bypasses DEF/Shields and does not trigger damage effects.
- `stat`: permanently reduce ATK, DEF, INT or the HP pool on allied characters. Stat amounts cannot exceed current available stats; HP-pool payment must leave 1 HP. These payment modifiers are not cleansable, so cleansing cannot refund a cost.
- `discard-in-play`: discard X distinct other allied non-leader, non-district cards. Use `subjects: cards` for attached Skills, equipment, locations and spells, or restrict to characters/constructs. Existing defeat/discard and retained-mana rules apply. A discarded card cannot also pay another cost.

`subjects` accepts `characters` (including constructs), `constructs`, or `cards` (HP-bearing field cards for HP costs; armory is excluded). `who` accepts `self`, `other`, `ally`, or `all-allies` for HP/stat costs. Optional `filter` uses normal card filters; `construct: true` selects only constructs. Rest/discard amount counts cards; HP/stat amount is per affected card. Current implementation adds these choices to abilities, including paid reactions; it does not add extra printed attack or card-casting costs.

`shared/additional-costs.js` validates, enumerates choices, plans combined payments against a budget and commits payments only after effect/choice validation. Mana and hand costs remain in `shared/ability-costs.js`. Non-mana costs also mark triggered effects as optional paid reactions. Online clients submit choices; the server revalidates them. AI uses the same choice lists and evaluates resulting board states.

## Construct abilities and attacks

In **Create Facedown Minions**, choose **+ Construct Effect** or **+ Construct Attack**. Both use the normal guided ability and attack controls. The summon effect stores optional `abilities` and `attacks` arrays; copies are transferred to each created construct. Empty `attacks` explicitly means no printed attack; older constructs retain their existing default attack when ATK is positive. Constructs retain their card-back appearance. Their expanded rules show each added ability/attack and its actual controls. On Summon abilities use the same optional summon-window activation as regular characters.

`shared/constructs.js` validates templates and generates construct definitions/rules. Templates allow up to six abilities/attacks and two nested creation levels. Restored games and multiplayer projections retain these public mechanics while hiding underlying material-card identities.

## Awakening indicator

`shared/awakening-state.js` provides Available, Ready/In Hand, Awakened and Used states. The star appears on field/Board State cards; expanded views explain the state. Hand readiness is shown only to the player whose private hand is currently revealed. Opponent indicators never disclose hidden cards. Removing an awakening leaves its once-per-match use spent.

Tests: `tests/test-tcg-additional-costs.mjs`, plus normal AI, online, editor and effect suites. No starter-card stats or deck lists are changed by these editor additions.

## Named constructs

The editor’s Create Constructs effect includes a **Construct Name** field (`effect.name`, up to 48 plain-text characters). Name, HP, ATK, DEF, attacks and abilities are copied into each unit’s existing `minion` record. `body-minion`, `summon-minions` and `minion` remain stable internal identifiers for old saves and filters. The visible category is Construct. Unnamed legacy units use “Construct”; their hidden material remains private online. Names appear above the card back and in inspection/narration.

The single shared back is `/images/ai_ML/tcg-card-back.png` (430×602). Rebuild it with `python3 scripts/render-tcg-card-back.py`; it rasterizes the established torch/card-frame design, not individual card renders. `shared/card-back.js` serves it eagerly with native image decoding and a fallback emblem.
