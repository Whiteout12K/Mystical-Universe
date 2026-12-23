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


# Production repository storage and validation

- Google Drive contains the live website source, public assets, Cloudflare Worker and Pages Functions, configuration, lockfiles and helpful documentation. It is not a development environment. Do not add persistent test suites, fixtures, Vitest, test-only npm dependencies, installed `node_modules`, databases, or generated deployment output. The old suites are recoverable from Git history; use ad hoc checks in a temporary directory outside Google Drive when needed.
- The TCG game has no third-party runtime npm imports. Keep Wrangler pinned in `workers/tcg-rooms/package.json` and its lockfile for Cloudflare deployments. Do not install npm packages in the synced checkout. Use `python3 scripts/local-tooling.py check` (dry-run), `deploy-worker`, or `deploy-pages` (explicit approval required for live deployment). The tool copies the current working source to an external temporary directory, installs locked packages there, and cleans up afterward.
- Keep account/security validations and content-index checks as lightweight ad hoc or GitHub Actions checks, without persistent test fixtures. Verify affected user flows and multiplayer privacy; do not change game mechanics to fit a check. Existing tracked runtime files must never be classified by a name containing “test” alone.
- Git metadata belongs outside Google Drive on the primary Mac using the one-time `python3 scripts/local-tooling.py relocate` procedure. The `.git` text pointer is machine-specific. Never delete Git objects, rewrite history, overwrite the user's changes, or automatically push. Other machines should use their own clone.
- Preserve `.wrangler/state`, credentials, migrations, public assets, and user's source. Never deploy unless asked. New code should be compact, reusable, and production-focused.

# Efficient agent development (all future prompts)

- Scope first: identify the target feature and nearest applicable AGENTS.md; use `git status --short -- <paths>`, `rg -n`, and small line ranges (`sed -n 'START,ENDp'`) instead of listing the entire repository, reading giant data files, or re-reading unchanged files. Do not load unrelated game, art, course or lore content.
- Read only the relevant implementation, existing shared helpers, and necessary schemas; follow imports selectively. For large JSON or question banks, extract only the exact entries needed. Reuse cached context and tool results; don't print full file contents or huge diffs unless the user asks. Cap command output and avoid verbose progress noise.
- Make the smallest coherent patch; preserve existing styles, user changes, and interfaces. Avoid redundant helpers, unnecessary refactors, duplicate work, extra dependencies, and production test fixtures. Prefer standard tools and existing utilities.
- Validate changed behavior with a focused syntax check, small temporary probe, or targeted browser check; run broader build checks only when necessary. Use temporary locations outside Drive. Do not cut verification, data safety, accessibility, or correctness to save tokens.
- If the task is clear, act directly; ask only for consequential ambiguities. Summarize outcomes briefly with changed paths, validation and any limitations. Do not reproduce full code in chat when editing the repository.
