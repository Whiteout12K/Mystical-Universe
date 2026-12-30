#!/usr/bin/env python3
"""Remove disposable local caches, preserving tracked files and account databases."""
import sys
sys.dont_write_bytecode = True
import os
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE_DIRS = {'__pycache__', '.pytest_cache', '.ruff_cache', '.mypy_cache'}
SKIP_DIRS = {'.git', '.wrangler', '.venv', 'node_modules'}


def clean(root=ROOT):
    root = Path(root)
    tracked = set(subprocess.check_output(['git', 'ls-files', '-z'], cwd=root).decode().split('\0'))

    def protected(path):
        relative = path.relative_to(root).as_posix()
        return path.is_symlink() or any(name == relative or name.startswith(relative + '/') for name in tracked)

    # Finder metadata is disposable even inside otherwise protected tool directories.
    candidates = list(root.rglob('.DS_Store'))
    for parent, dirs, files in os.walk(root, followlinks=False):
        parent = Path(parent)
        for name in list(dirs):
            path = parent / name
            if name in SKIP_DIRS or path.is_symlink():
                dirs.remove(name)
            elif name in CACHE_DIRS:
                candidates.append(path)
                dirs.remove(name)
        for name in files:
            if name == '.DS_Store' or name.endswith(('.pyc', '.pyo')):
                candidates.append(parent / name)
    try:
        active = subprocess.run(
            ['pgrep', '-f', '(^|/)(wrangler|workerd)( |$)|[n]ode .*([w]rangler|[m]iniflare)'],
            capture_output=True,
        ).returncode
    except OSError:
        active = 0  # Preserve runtime files when process activity cannot be checked.
    if active == 1:
        for base in (root, root / 'workers/tcg-rooms'):
            candidates.extend(base / '.wrangler' / name for name in ('cache', 'tmp'))
    removed = 0
    for path in candidates:
        if not path.exists() or protected(path):
            continue
        if path.is_dir():
            removed += sum(file.stat().st_size for file in path.rglob('*') if file.is_file() and not file.is_symlink())
            shutil.rmtree(path)
        else:
            removed += path.stat().st_size
            path.unlink()
    return removed


if __name__ == '__main__':
    removed = clean()
    if '--quiet' not in sys.argv:
        print(f'Removed {removed:,} bytes of disposable caches. Active development files and local databases are preserved.')
