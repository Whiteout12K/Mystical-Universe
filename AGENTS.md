# Git workflow

- Work directly on `main` in this repository.
- Do not create, switch to, or push feature branches, including `codex/*` branches.
- Do not create a separate worktree for changes.
- Keep `main` tracking `origin/main`; ordinary pushes go to that branch.
- Do not force push, reset user changes, or create automatic merge commits.
- If remote history has diverged, inspect it and preserve all work before resolving it. Report any conflict requiring the user's decision.
- These instructions apply unless the user explicitly requests a different Git workflow.


# Character kit design

- Start with the character’s Role, Specialty, and Affinity in `images/mlg-assets/data-character.json`. Use the Mystical Legends notes and character lore to choose techniques and make those mechanics fit the character.
- Design for a party with one active character and frequent swaps. The main DPS should earn field time through a repeatable damage rotation. Sub-DPS skills should specify how they continue after a swap, who triggers them, whose stats they use, and when they end. Support skills should specify who receives their buffs.
- Read the existing kits before drafting. C10 (Kiara) ties her on-field damage to Basic Skill stages, short buffs, and crit. C1b (Caela) and C2 (Kaden) show coordinated attacks and abilities that persist off-field. C3 (Teddric) and C8 (Charlotte) show alternate off-field behavior and field effects that persist through a swap. Draw from those gameplay patterns and give each character their own mechanics.
- For Agents, use the character’s particular techniques for enemy movement disruption, repositioning, and precision or crit opportunities. Read C4’s Agent branch for the role’s design.
- Use the Skill Editor format and the shared effect catalog. When writing a skill, make its triggers, field conditions, damage and stat basis, durations, and any repeat limits explicit.


# Skill icon artwork

- Match the established C1/C10 SVG style: white skill-name-based silhouettes, original category frames, and native SVG dimensions.
- Use the simplified Carla Storm icons in `images/mlg-assets/Characters/C9/skill_b/` as the default detail level for all future skill icons: about 30% less detail than the initial Carla set.
- Keep the main figure recognizable at the actual button size; use fewer tiny sparks, floating fragments, and secondary interior marks.
