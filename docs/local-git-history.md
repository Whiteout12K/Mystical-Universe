# Local Git history

This checkout opts into shallow history with `git config mystical.shallowHistory true`.
After each commit, the existing post-commit hook fetches the latest ten generations
of `main` and runs Git housekeeping. Merges can retain slightly more than ten
commits. Unpushed commits, other branches, and tags remain protected, so they can
retain additional history. Failed or offline fetches skip cleanup without blocking
the commit. No push hook, size limit, force push, or GitHub history rewrite is used.

The working files are unchanged. Git still needs its own compressed copy of current
tracked files; images, music, and books set the minimum storage requirement.
Unreachable objects use Git's normal two-week deletion grace period. This is a
local setting and is not automatically enabled for other contributors.

Disable automatic trimming with `git config mystical.shallowHistory false`.
Restore full history with `git fetch --unshallow origin` (requires remote access).
With HTTPS access instead, use
`git fetch --unshallow https://github.com/Whiteout12K/Mystical-Universe.git main`.

## Google Drive storage

The primary Mac should run `python3 scripts/local-tooling.py relocate` once, with no active Git or Wrangler processes. This relocates the existing Git database to `~/Library/Application Support/Mystical-Universe/repository.git` without changing refs, commits, or working files, verifies HEAD and status, and preserves the old npm install in a local backup. The synced `.git` file is a small machine-specific pointer, not a copy of the repository. Other computers should use a separate non-synced clone instead of trying to use this pointer. Do not delete the external Git directory: it contains the index, objects, and unpublished work. Back it up locally and push approved commits to origin/main as normal.

The existing post-commit hook runs threshold-based housekeeping; normal prune grace periods are preserved. Keep the shallow-history policy as configured. Do not rewrite published history to reduce storage. Google Drive trash and stored versions are separate from Git housekeeping.
