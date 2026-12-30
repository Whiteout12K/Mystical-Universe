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

Run `python3 scripts/local-tooling.py storage` to see Git, Pages and TCG local-state usage. The primary Mac should run `python3 scripts/local-tooling.py relocate` once, with no active Git or Wrangler processes. This moves the existing Git database to `~/Library/Application Support/Mystical-Universe/repository.git`, compacts it without pruning any objects, verifies the complete object list, HEAD and status, and preserves any old npm install in a local backup. The synced `.git` file is a small machine-specific pointer, not a copy of the repository. Other computers should use a separate non-synced clone instead of trying to use this pointer. Do not delete the external Git directory: it contains the index, objects, and unpublished work. Back it up locally and push approved commits to origin/main as normal. The move reduces synced storage; repacking may also reduce actual disk usage.

Local Pages D1 and TCG Durable Object state remain in their existing `.wrangler/state` directories to preserve accounts, saves and multiplayer data. Do not delete or vacuum them just to save space; use `python3 scripts/clean-caches.py` to remove only disposable local files. Wrangler temporary output is cleaned when no Wrangler process is active; deployment tooling continues to use temporary external snapshots.

The existing post-commit hook runs threshold-based housekeeping; normal prune grace periods are preserved. Keep the shallow-history policy as configured. Do not rewrite published history to reduce storage. Google Drive trash and stored versions are separate from Git housekeeping.
