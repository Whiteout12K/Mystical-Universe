# Card abilities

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
- `target`: `self` (default), `ally`, `self-and-ally`, `all-allies`, or `leader`. Ally choices are generated automatically.
- `limit`: `turn` (default for activated abilities), `summon` (default for summon/play effects), or `none`. Summon/play effects expire when their entry turn ends.
- `exhaust: true`: rests the character and consumes its action for the turn.
- `cost`: optional mana amounts; omitted costs are free.
- `text`: optional custom description; omitted descriptions come from the effect values. Execution always uses `effects`.

Supported effect objects:

| Type | Data | Behavior |
| --- | --- | --- |
| `mana` | `"amounts": {"light": 2}` | Adds mana to your pool. |
| `buff` | `"stats": {"atk": 3, "def": 1, "int": 2, "hp": 4}` | Buffs chosen targets until the end of your turn. |
| `heal` | `"amount": 2` | Restores HP, capped at the target's current maximum. |
| `draw` | `"amount": 1` | Draws from your deck. |
| `attach` | `"cardTypes": ["skill", "artifact"]` | Offers activation on the eligible hand card; attaches it to the granting character. |

Attachments stay on the skill/equipment card's menu. Abilities on equipped items are shown in separate sections on the equipped character. Existing automatic passive/triggered effects remain automatic. Printed attacks remain in `attacks`, and attached attack skills still supply attacks; an activated effect does not grant a default attack.

Plain rule tags use the shared formatter, including future tags, without per-tag CSS. Authored card-maker text is preserved when `useAuthoredRules` is enabled. New mechanical operations beyond those above need a shared engine handler, rather than a special case for each card.


## Shared card source

`tcg-cards.json` is the source for the game, library and card maker. Each entry keeps its stable archive ID (such as `001`) and a stable `game.id` (such as `avery`). Edit `name`, `rarity`, `art`, `role`, `subtype`, `stats` and `design.art_position` there. `game` holds costs, affinity, equipment bonuses, abilities and passive parameters. `cards.js` derives all normal rule text from those parameters; no duplicate rules array needs updating.

Avery’s hand-formatted `additional` paragraphs retain the authored layout. Their `{{abilities.summon-effect.effects.0.stats.atk}}` style bindings read the same gameplay values. Array IDs and numeric indexes both work in bindings. Set `abilityId` or `abilityIds` on a paragraph to position its controls. Older Kiara/Pyrus illustrations used different, unimplemented mechanics; their original text and stats are preserved in `draft_additional` and `draft_stats`, while both active views use the current playable definitions.

`decks` holds the built-in 39-card lists, leader and district selections. Saved user decks use one small local-storage record per explicitly saved deck, with no history, images, account data or background caching. Overwriting updates that record. Names, leader, district and cards are preserved when duplicating or loading.

Opening Redraw is optional and off by default. Each player privately chooses any opening cards to replace once. The replacements come from the current deck before the returned cards reshuffle. Both hands remain seven cards; the starting player still skips the first turn draw. Rematches reuse both configurations and the opening rule, and alternate the starting player.

Discard piles are public and ordered oldest to newest in state; the last card is displayed face up. Defeated characters are placed after their discarded skills so the character is on top. Equipment returns to the armory. Destroyed locations go to discard; `ruins` now contains only retained mana-source records, not a second copy of the location card. Both piles remain inspectable during defense and after victory.
