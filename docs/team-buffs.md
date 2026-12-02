# Team Buffs

The Team Builder renders Team Buffs immediately after Team Effects. Each main
character's row treats that character as on-field. The analysis reads current
selected skills, unlocked Star Level paragraphs, support Technical skills and
passives, eligible resonance, equipment passive text, completed artifact set
bonuses, and active character bonds. No account save schema changes are needed.

Ordinary skills use level 10; Technical skills and Star Levels keep fixed values.
Equipment uses the values documented in its codex record. Equipment main stats,
character growth, and artifact substats are not part of these buff percentages.

Attack, general damage, individual skill damage, elemental damage, opponent
resistance reduction, vulnerability, critical bonuses, and defensive bonuses are
separate additive buckets. They are not combined into a final damage multiplier.
The Sources & Conditions disclosure explains every included percentage.

The parser recognizes ordinary percentage-buff wording and the existing dynamic
value markup. Structured effect stat_modifiers complement prose without counting
the same stat twice. Explicit finite stack caps multiply per-stack values;
documented point meters and level-based bonuses use their caps. Cohort bonuses
check the selected main characters. Repeated applications of one effect use its
strongest documented instance, rather than assuming multiple copies stack.

This is a conditional ceiling, not a combat simulation: activation conditions are
assumed satisfied, and prose inference cannot prove timing or arbitrary custom
stacking interactions. Explicit "instead" upgrades and alternative charge levels
use the strongest value. Unbounded and stat-dependent formulas, missing stack
limits, and effects with unclear recipients are listed outside numeric totals.
Damage coefficients, healing amounts, costs, durations and proc chances are not
stat bonuses. Future unusual wording may need a parser rule or clearer data.

Run `node --test tests/test-team-buffs.mjs` for the numeric and recipient checks.
