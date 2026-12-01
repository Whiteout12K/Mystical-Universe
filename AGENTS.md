# Git workflow

- Work directly on `main` in this repository.
- Do not create, switch to, or push feature branches, including `codex/*` branches.
- Do not create a separate worktree for changes.
- Keep `main` tracking `origin/main`; ordinary pushes go to that branch.
- Do not force push, reset user changes, or create automatic merge commits.
- If remote history has diverged, inspect it and preserve all work before resolving it. Report any conflict requiring the user's decision.
- These instructions apply unless the user explicitly requests a different Git workflow.
