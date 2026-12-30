#!/usr/bin/env python3
"""Run production deployment tools in a disposable, non-synced snapshot; optionally relocate local Git data."""
import argparse
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKER = Path('workers/tcg-rooms')
# Persistent Git metadata is not a cache: keep it under Application Support on macOS.
LOCAL = Path.home() / ('Library/Application Support' if sys.platform == 'darwin' else '.local/share') / 'Mystical-Universe'


def run(*args, cwd=None, env=None, capture=False):
    return subprocess.run([str(a) for a in args], cwd=cwd or ROOT, env=env, check=True,
                          stdout=subprocess.PIPE if capture else None).stdout


def git(*args):
    return run('git', *args, capture=True)


def safe_local():
    local = LOCAL.resolve()
    if local == ROOT or ROOT in local.parents or 'CloudStorage' in local.parts:
        raise RuntimeError('Tool storage must be outside the synced project.')
    local.mkdir(parents=True, exist_ok=True)
    return local


def snapshot(destination):
    # Include working-tree edits and non-ignored new website files, not dependencies,
    # local credentials, Git objects, or generated output. Do not copy symlinks.
    names = git('ls-files', '--cached', '--others', '--exclude-standard', '-z').split(b'\0')
    count = 0
    for name in sorted(set(names)):
        if not name:
            continue
        relative = Path(os.fsdecode(name))
        if any(p in {'.git', 'node_modules', '.wrangler', '.pages-dist', '.venv', '__pycache__', 'coverage'}
               or p.startswith(('.env', '.dev.vars')) for p in relative.parts):
            continue
        source = ROOT / relative
        if not source.is_file() or source.is_symlink() or any(p.is_symlink() for p in source.parents if p != ROOT):
            continue
        target = destination / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target)
        count += 1
    print(f'Staged {count} source files outside Google Drive.', flush=True)


def tooling(mode):
    local = safe_local()
    with tempfile.TemporaryDirectory(prefix='tooling-', dir=local) as tmp:
        stage = Path(tmp)
        snapshot(stage)
        worker = stage / WORKER
        if mode == 'snapshot':
            assert (worker / 'package-lock.json').is_file()
            assert (worker / 'src/worker.js').is_file()
            assert (stage / 'wrangler.toml').is_file()
            assert not (worker / 'node_modules').exists()
            return
        env = dict(os.environ, npm_config_cache=str(local / 'npm-cache'))
        # Use the locked dependency set. All npm files, workerd and
        # generated bundles exist only inside this external temporary snapshot.
        run('npm', 'ci', cwd=worker, env=env)
        if mode in {'check', 'deploy-worker'}:
            run('npm', 'run', 'deploy' if mode == 'deploy-worker' else mode, cwd=worker, env=env)
        elif mode == 'deploy-pages':
            output = stage / 'public-upload'
            run(sys.executable, ROOT / 'scripts/build-pages.py',
                env=dict(env, ML_PAGES_OUTPUT_DIR=str(output)))
            wrangler = worker / 'node_modules/.bin/wrangler'
            run(wrangler, 'pages', 'deploy', output, '--project-name', 'mysticallegends',
                '--branch', 'main', '--commit-dirty=true', cwd=stage, env=env)


def disk_bytes(path):
    return sum(p.stat().st_blocks * 512 for p in path.rglob('*')
               if p.is_file() and not p.is_symlink()) if path.is_dir() else 0


def storage():
    git_dir = Path(os.fsdecode(git('rev-parse', '--absolute-git-dir').strip()))
    for label, path in [('Git metadata', git_dir), ('Pages local state', ROOT / '.wrangler/state'),
                        ('Pages temporary files', ROOT / '.wrangler/tmp'),
                        ('TCG local state', ROOT / WORKER / '.wrangler/state'),
                        ('TCG installed dependencies', ROOT / WORKER / 'node_modules')]:
        location = 'in project' if ROOT in path.resolve().parents else 'outside project'
        print(f'{label}: {disk_bytes(path) / 1024**2:.2f} MiB ({location})')


def compact_git():
    # Preserve every object, including unreachable/reflog-only objects. Repacking
    # changes only their storage representation, not the history or working tree.
    objects = lambda: sorted(git('cat-file', '--batch-all-objects', '--batch-check=%(objectname)').splitlines())
    before = objects()
    head = git('rev-parse', 'HEAD')
    status = git('status', '--porcelain=v1', '-z')
    run('git', 'repack', '-a', '-d', '--keep-unreachable')
    if objects() != before or git('rev-parse', 'HEAD') != head or git('status', '--porcelain=v1', '-z') != status:
        raise RuntimeError('Git verification changed; stop and inspect the local repository.')
    print(f'Git compacted; all {len(before):,} objects, HEAD and working-tree changes preserved.')


def relocate():
    local = safe_local()
    git_dir = Path(os.fsdecode(git('rev-parse', '--absolute-git-dir').strip()))
    target = local / 'repository.git'
    busy = ['index.lock', 'shallow.lock', 'MERGE_HEAD', 'rebase-merge', 'rebase-apply',
            'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'gc.pid', 'packed-refs.lock']
    if any((git_dir / name).exists() for name in busy):
        raise RuntimeError('Finish active Git operations before relocating or compacting repository metadata.')
    if git_dir == ROOT / '.git':
        if target.exists():
            raise RuntimeError(f'Git destination already exists: {target}; refusing to overwrite.')
        if git('symbolic-ref', '--short', 'HEAD').strip() != b'main':
            raise RuntimeError('Expected the existing main checkout; refusing to change branches.')
        before = git('status', '--porcelain=v1', '-z')
        head = git('rev-parse', 'HEAD')
        run('git', 'init', f'--separate-git-dir={target}')
        if git('rev-parse', 'HEAD') != head or git('status', '--porcelain=v1', '-z') != before:
            raise RuntimeError('Git verification changed; preserve both locations and inspect before continuing.')
        print(f'Git metadata relocated to {target}; same HEAD and working-tree changes.')
    elif git_dir.resolve() != target.resolve():
        raise RuntimeError(f'Git already uses a different external directory: {git_dir}')
    else:
        print('Git metadata is already outside Google Drive.')
    compact_git()
    # Move installed npm dependencies, rather than delete them, so the user
    # may recover them. No local SQL state is removed or relocated.
    modules = ROOT / WORKER / 'node_modules'
    if modules.is_symlink():
        raise RuntimeError('node_modules is already a symlink; inspect manually.')
    if modules.exists():
        if git('ls-files', '--', str(WORKER / 'node_modules')):
            raise RuntimeError('Tracked dependency files found; refusing to move.')
        backup = local / 'retired-node_modules'
        if backup.exists():
            raise RuntimeError(f'Dependency backup already exists: {backup}; refusing to overwrite.')
        shutil.move(str(modules), str(backup))
        print(f'Old reproducible npm install moved to {backup}. Delete this backup later if desired.')
    print('Local .wrangler state and website source remain untouched.')
    storage()


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('mode', choices=['storage', 'snapshot', 'check', 'deploy-worker', 'deploy-pages', 'relocate'])
    args = p.parse_args()
    if args.mode == 'relocate':
        relocate()
    elif args.mode == 'storage':
        storage()
    else:
        tooling(args.mode)


if __name__ == '__main__':
    main()
