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
