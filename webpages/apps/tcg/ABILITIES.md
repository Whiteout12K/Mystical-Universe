# Card abilities

Add an `abilities` array to a card definition in `cards.js`. The same data generates its rule text, trigger heading, target field, Activate button, and gameplay effect. Each ability gets its own section. No custom button name or character-specific menu code is needed.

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
