#!/usr/bin/env python3
"""Keep a shallow local copy of published history; never rewrite commits or push."""
import subprocess
import sys
from pathlib import Path

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[1]


def trim(root=ROOT):
    def git(*args, timeout=30):
        return subprocess.run(['git', *args], cwd=root, capture_output=True,
                              text=True, timeout=timeout, check=True).stdout.strip()

    if git('config', '--get', 'mystical.shallowHistory') != 'true':
        return
    # Only the main working checkout participates. Other branches and their history
    # remain protected by their refs, including branches with unpublished work.
    if git('symbolic-ref', '--short', 'HEAD') != 'main':
        return
    gitdir = Path(git('rev-parse', '--absolute-git-dir'))
    if any((gitdir / name).exists() for name in
           ('index.lock', 'shallow.lock', 'MERGE_HEAD', 'rebase-merge',
            'rebase-apply', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'gc.pid')):
        return
    remote = git('remote', 'get-url', 'origin')
    # This public repository can be fetched without SSH credentials. Keep the
    # configured push URL intact.
    if remote == 'git@github.com:Whiteout12K/Mystical-Universe.git':
        remote = 'https://github.com/Whiteout12K/Mystical-Universe.git'
    git('fetch', '--depth=10', '--no-tags', remote, 'main', timeout=20)
    # Unpublished commits remain reachable from HEAD. Remove only reflog entries
    # for versions no longer reachable from any branch or tag.
    git('reflog', 'expire', '--expire-unreachable=now', '--all')
    # The post-commit hook runs threshold-based gc --auto. Avoid a full repack
    # after every commit: cloud sync would version the rewritten media pack.


if __name__ == '__main__':
    try:
        trim()
    except (subprocess.SubprocessError, OSError) as exc:
        if '--quiet' not in sys.argv:
            print(f'History housekeeping skipped: {exc}', file=sys.stderr)
        # Offline housekeeping must never block committing or pushing.
