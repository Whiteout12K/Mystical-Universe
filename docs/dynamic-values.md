# Dynamic value dictionaries

Bold numeric values in character, effect, weapon, accessory, and artifact descriptions are extracted automatically by `assets/js/dynamic-values.js`. `dynamic_values` is a dictionary keyed by each HTML `data-dmg` reference. Other games can read it without parsing HTML or joining separate tables:

```json
{
  "dynamic_values": {
    "value1": {
      "order": 1,
      "base": 85,
      "unit": "%",
      "type": "damage",
      "scaling": "skill-level",
      "basis": {"stat": "attack", "owner": "self", "measure": "unspecified"},
      "affected_stats": []
    }
  }
}
```

- `order`: one-based reading order within the skill or item. Sort by this rather than depending on dictionary iteration order.
- `base`: numeric amount before skill-level scaling. `%` means 85 is 85 percent, not 0.85. A blank unit is a plain amount.
- `type`: automatically inferred description category, such as `damage`, `healing`, `stat_modifier`, `resource`, `duration`, `chance`, `distance`, `count`, or `value`. Inference is descriptive and does not execute game actions.
- `scaling`: `fixed`, or `skill-level` using `base * (1 + (record.level_multiplier ?? 0.1) * (level - 1))`. Technical Skills (including T-prefixed IDs) and Star Levels always use `fixed`, including newly bolded values. Their stat references remain available for retrieval at every level. Existing scaling for Basic, Special, and Ultimate Skills is preserved. Equipment growth formulas are not invented from prose.
- `basis.stat`: the stat explicitly named after “of/from,” such as `attack`, `health`, `defense`, or `mana`. `null` means no explicit stat basis was found.
- `basis.owner`: `self` (skill/item owner), `target` (a referenced target or active character), `source` (a referenced attacker/inflictor/caster), `character` (explicit character token), or `unspecified`. `character` includes `basis.character_id`.
- `basis.measure`: `maximum`, `base`, `current`, or `unspecified`. An unqualified “health” does not automatically become maximum health.
- `affected_stats`: stats being modified, separate from the stat that an amount is based on. “Increase health and attack by 30%” has `basis.stat: null` and `affected_stats: ["health", "attack"]`.

Stat identifiers use lowercase snake case. Supported identifiers include `attack`, `health`, `defense`, `mana`, `stamina`, `crit_rate`, `crit_dmg`, `healing_rate`, `mana_regen`, `attack_speed`, `movement_speed`, `energy_gauge`, `piercing`, `resistance`, `damage`, `damage_received`, and `health_consumed`.

For an explicit stat-based percentage, the amount at level 1 is `definition.base / 100 * referencedStat`. Owner and measure select the correct stat source. Do not execute ambiguous references automatically: `null` and `unspecified` deliberately preserve missing information.

The editor and publishing backend regenerate these dictionaries when text changes. `base_damage` remains a synchronized compatibility map for older consumers; new integrations can read `dynamic_values[key].base` directly. Dictionary base edits take precedence and synchronize that compatibility map on normalization. Legacy metadata arrays remain readable and migrate to dictionaries automatically.

Example JavaScript lookup:

```js
const definition = skill.dynamic_values.value1;
const base = definition.base;
const stat = definition.basis.stat; // "attack"
```
