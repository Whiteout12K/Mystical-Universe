# Reusing another character's skill

In `images/mlg-assets/data-character.json`, add a qualified skill ID to a character's `skills` array:

```json
"skills": ["B1", "c20.B1", "S1", "U1", "T1"]
```

`B1` uses this character's own Basic Skill. `c20.B1` uses B1 from c20's skill file. They remain separate choices in the Basic slot. References also work for Special, Ultimate and Technical skills and as values in `skill_overrides` or variant overrides. For example, `"skill_overrides": {"B1": "c20.B1"}` replaces that form's Basic choice with c20's.

The loader fetches the source file automatically. Skill content, icon, and the “From Lux Luces” attribution follow the source character's JSON; no copied skill definition or index rebuild is required. References do not grant additional equipped slots; existing `skill_slots` rules still apply.

Test mode lists borrowed skills normally. In account mode, the receiving character and source character must both be owned, and the source skill must be unlocked in its corresponding `c_skill1_owned` / `c_skill2_owned` / `c_skill3_owned` / `c_skill4_owned` row. Ownership of the receiving character's similarly numbered skill does not unlock the borrowed skill. Unavailable borrowed selections are cleared from loadouts and Resonance.

The skill editor lists borrowed definitions under “Shared and inherited skills”; its links open the source character for editing. Editing the source definition updates all characters that reference it.
