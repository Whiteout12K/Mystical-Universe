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

## Google Drive pack storage

Keep the actual `.git` directory beside the working files so Google Drive can
sync it. Post-commit history trimming no longer forces a full garbage collection
and repack every time. The hook uses `git gc --auto` only when Git's thresholds
require housekeeping. This Mac uses `gc.auto=6700`, `gc.autoPackLimit=50`, and
`gc.bigPackThreshold=50m` to avoid frequently rewriting large media packs. The
normal two-week prune grace period remains enabled.

These settings reduce sync churn, not the size of the current tracked media.
Google Drive's stored file versions and trash are separate from Git and are not
removed by Git housekeeping. There is no hard size cap or push restriction.
Never manually delete `.git/objects/pack`: it contains required repository data.
