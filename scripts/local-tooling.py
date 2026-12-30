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
if sys.platform == 'darwin':
    LOCAL = Path.home() / 'Library/Application Support' / 'Mystical-Universe'
elif os.name == 'nt':
    LOCAL = Path(os.environ.get('LOCALAPPDATA', str(Path.home() / 'AppData/Local'))) / 'Mystical-Universe'
else:
    LOCAL = Path(os.environ.get('XDG_DATA_HOME', str(Path.home() / '.local/share'))) / 'Mystical-Universe'

REMOTE = 'https://github.com/Whiteout12K/Mystical-Universe.git'
BRANCH = 'main'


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
    return sum(getattr(st, 'st_blocks', (st.st_size + 511) // 512) * 512
               for p in path.rglob('*') if p.is_file() and not p.is_symlink()
               for st in (p.stat(),)) if path.is_dir() else 0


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


def repo_git(directory, *args):
    return git('--git-dir', directory, '--work-tree', ROOT, *args)


def remote_key(url):
    url = url.rstrip('/').removesuffix('.git')
    for prefix in ('git@github.com:', 'ssh://git@github.com/', 'https://github.com/', 'http://github.com/'):
        if url.lower().startswith(prefix):
            return 'github.com/' + url[len(prefix):].lower()
    return url


def check_repo(directory):
    busy = ['index.lock', 'shallow.lock', 'MERGE_HEAD', 'rebase-merge', 'rebase-apply',
            'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'gc.pid', 'packed-refs.lock', 'HEAD.lock']
    if any((directory / name).exists() for name in busy):
        raise RuntimeError('Finish active Git operations before changing the Git pointer.')
    url = os.fsdecode(repo_git(directory, 'config', '--get', 'remote.origin.url').strip())
    if remote_key(url) != remote_key(REMOTE):
        raise RuntimeError('Git metadata belongs to a different remote; refusing to reuse it.')
    if repo_git(directory, 'symbolic-ref', '--short', 'HEAD').strip() != BRANCH.encode():
        raise RuntimeError('Expected main; refusing to switch branches.')
    repo_git(directory, 'rev-parse', '--verify', 'HEAD^{commit}')


def pointer_state(pointer):
    if pointer.is_symlink():
        raise RuntimeError('Unexpected .git symlink; inspect manually.')
    if pointer.is_dir():
        return 'directory', None
    if not pointer.exists():
        return 'missing', None
    if not pointer.is_file() or pointer.stat().st_size > 4096:
        raise RuntimeError('Unexpected .git entry; inspect manually.')
    raw = pointer.read_bytes()
    line = os.fsdecode(raw).strip()
    if not line.startswith('gitdir: ') or not line[8:].strip() or '\n' in line:
        raise RuntimeError('Unrecognized .git pointer; refusing to overwrite.')
    return 'pointer', raw


def bind_pointer(pointer, target, previous):
    # Compare before replacing, so another computer's sync update is not silently lost.
    if pointer_state(pointer) != previous:
        raise RuntimeError('.git changed during setup. Rerun when Drive is idle.')
    with tempfile.NamedTemporaryFile(prefix='.git-pointer-', dir=ROOT, delete=False) as f:
        temp = Path(f.name)
        f.write(os.fsencode('gitdir: ' + target.as_posix() + '\n'))
    try:
        if pointer_state(pointer) != previous:
            raise RuntimeError('.git changed during setup. Rerun when Drive is idle.')
        os.replace(temp, pointer)
    finally:
        temp.unlink(missing_ok=True)


def bind_worktree(target):
    # Prevent two live checkouts from accidentally sharing one index on this computer.
    marker = target / 'ml-worktree'
    if marker.exists():
        previous = Path(os.fsdecode(marker.read_bytes()).strip())
        if previous.resolve() != ROOT.resolve() and previous.exists():
            raise RuntimeError(f'Local metadata is already assigned to {previous}. Leave that checkout intact.')
    marker.write_bytes(os.fsencode(str(ROOT.resolve())) + b'\n')


def recover_metadata(target):
    # No checkout, reset, merge, or pull. Only initialize Git metadata and the index.
    # Fetch main's full remote history; the synced files are compared with that baseline.
    with tempfile.TemporaryDirectory(prefix='git-recovery-', dir=target.parent) as tmp:
        staged = Path(tmp) / 'repository.git'
        run('git', 'init', '--bare', staged)
        repo_git(staged, 'config', 'remote.origin.url', REMOTE)
        repo_git(staged, 'config', 'remote.origin.fetch', '+refs/heads/*:refs/remotes/origin/*')
        repo_git(staged, 'fetch', '--no-tags', 'origin', f'refs/heads/{BRANCH}:refs/remotes/origin/{BRANCH}')
        repo_git(staged, 'symbolic-ref', 'HEAD', f'refs/heads/{BRANCH}')
        repo_git(staged, 'update-ref', f'refs/heads/{BRANCH}', f'refs/remotes/origin/{BRANCH}')
        repo_git(staged, 'symbolic-ref', 'refs/remotes/origin/HEAD', f'refs/remotes/origin/{BRANCH}')
        repo_git(staged, 'config', 'core.bare', 'false')
        repo_git(staged, 'config', 'core.logallrefupdates', 'true')
        repo_git(staged, 'config', 'core.hooksPath', '.githooks')
        repo_git(staged, 'config', f'branch.{BRANCH}.remote', 'origin')
        repo_git(staged, 'config', f'branch.{BRANCH}.merge', f'refs/heads/{BRANCH}')
        repo_git(staged, 'read-tree', 'HEAD')
        check_repo(staged)
        if target.exists():
            raise RuntimeError(f'Git destination appeared during setup: {target}')
        staged.rename(target)


def align_published_head(target):
    """Advance only the local metadata when Drive already has the published changes."""
    env = dict(os.environ, GIT_TERMINAL_PROMPT='0')
    def probe(*args, env_override=None):
        return subprocess.run(['git', *map(str, args)], cwd=ROOT, env=env_override or env,
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False)
    try:
        result = subprocess.run(['git', 'fetch', '--no-tags', 'origin',
                                 f'refs/heads/{BRANCH}:refs/remotes/origin/{BRANCH}'],
                                cwd=ROOT, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                timeout=30)
    except (subprocess.TimeoutExpired, OSError):
        print('GitHub check unavailable; local Git still works. Retry setup online before switching computers.')
        return
    if result.returncode:
        print('GitHub check unavailable; local Git still works. Check network/authentication before pushing.')
        return
    head = git('rev-parse', 'HEAD').strip().decode()
    published = git('rev-parse', f'refs/remotes/origin/{BRANCH}').strip().decode()
    if head == published:
        return
    if probe('merge-base', '--is-ancestor', published, head).returncode == 0:
        print('Local main contains unpublished commits; preserving them.')
        return
    if probe('merge-base', '--is-ancestor', head, published).returncode != 0:
        print('Local and remote main cannot be safely fast-forwarded. Review before committing or pushing.')
        return
    if probe('diff', '--cached', '--quiet', '--ita-visible-in-index', 'HEAD', '--').returncode != 0:
        print('Remote main advanced, but staged changes exist. Preserving the current index; review before pushing.')
        return
    # A synced working tree can already contain newer files even when its index is old.
    # Verify *every* path changed upstream against a temporary index at the remote commit.
    entries = git('diff', '--name-status', '-z', '--no-renames', head, published).split(b'\0')
    paths = [os.fsdecode(x) for x in entries[1::2]]
    deleted = [os.fsdecode(entries[i + 1]) for i in range(0, len(entries)-1, 2) if entries[i] == b'D']
    if any((ROOT / name).exists() or (ROOT / name).is_symlink() for name in deleted):
        print('Drive has not yet synchronized all upstream deletions; no checkout or reset performed.')
        return
    with tempfile.TemporaryDirectory(prefix='git-sync-index-', dir=target.parent) as tmp:
        index_env = dict(env, GIT_INDEX_FILE=str(Path(tmp) / 'index'))
        if probe('read-tree', published, env_override=index_env).returncode != 0:
            print('Could not prepare the remote index; local metadata unchanged.')
            return
        for start in range(0, len(paths), 40):
            if probe('--literal-pathspecs', 'diff', '--no-ext-diff', '--quiet', '--',
                     *paths[start:start + 40], env_override=index_env).returncode != 0:
                print('Upstream paths differ from the synced files. Wait for Drive or review edits; local main and website files were preserved.')
                return
    # HEAD and index must still be unchanged. Never do this while another Git command is active.
    check_repo(target)
    if git('rev-parse', 'HEAD').strip().decode() != head or probe('diff', '--cached', '--quiet', '--ita-visible-in-index', head, '--').returncode != 0:
        print('Git changed while checking synced files; rerun setup.')
        return
    git('read-tree', published)  # index only; not checkout, reset, or merge
    try:
        git('update-ref', '-m', 'fast-forward metadata to synced main', f'refs/heads/{BRANCH}', published, head)
    except subprocess.CalledProcessError:
        if (git('rev-parse', 'HEAD').strip().decode() == head and
                probe('diff', '--cached', '--quiet', published, '--').returncode == 0):
            git('read-tree', head)
        raise RuntimeError('Could not advance main safely; inspect Git status before continuing.') from None
    print('Local main and index advanced to the already-synced remote files. Other working edits were preserved.')


def setup_git(offline=False):
    local = safe_local()
    target = local / 'repository.git'
    pointer = ROOT / '.git'
    lock = local / 'git-setup.lock'
    try:
        lock.mkdir()
    except FileExistsError:
        raise RuntimeError(f'Git setup is already running (or interrupted); inspect {lock}.') from None
    try:
        previous = pointer_state(pointer)
        recovered = False
        connected = False
        if previous[0] == 'directory':
            if target.exists():
                raise RuntimeError(f'Both Git stores exist; refusing to overwrite {target}.')
            check_repo(pointer)
            head = git('rev-parse', 'HEAD')
            status = git('status', '--porcelain=v1', '-z')
            run('git', 'init', f'--separate-git-dir={target}')
            if git('rev-parse', 'HEAD') != head or git('status', '--porcelain=v1', '-z') != status:
                raise RuntimeError('Git verification changed; preserve both locations and inspect.')
            bind_worktree(target)
            print(f'Git metadata relocated to {target}.')
        else:
            if previous[0] == 'pointer':
                old = Path(os.fsdecode(previous[1]).strip()[8:])
                old = (ROOT / old).resolve()
                if old == target.resolve() and target.is_dir():
                    check_repo(target)
                    bind_worktree(target)
                    print('Git metadata is already connected on this computer.')
                    connected = True
                if old.exists() and old != target.resolve():
                    raise RuntimeError(f'Pointer references an existing different location: {old}. Inspect before changing it.')
            if connected:
                pass
            elif target.exists():
                if not target.is_dir():
                    raise RuntimeError(f'Unexpected metadata destination: {target}')
                check_repo(target)
                bind_worktree(target)
                print('Reconnecting existing metadata on this computer.')
            else:
                if offline:
                    raise RuntimeError('No local Git metadata; run git-setup online once on this computer.')
                print('No local Git metadata found. Recovering main from the remote...', flush=True)
                recover_metadata(target)
                bind_worktree(target)
                recovered = True
            if not connected:
                bind_pointer(pointer, target, previous)
        if Path(os.fsdecode(git('rev-parse', '--absolute-git-dir').strip())).resolve() != target.resolve():
            raise RuntimeError('Git pointer verification failed; keep the local metadata and inspect.')
        # History is now stored locally, so do not run the old shallow-history fetch and reflog expiry on commits.
        git('config', '--local', 'mystical.shallowHistory', 'false')
        if not offline and not recovered:
            align_published_head(target)
        print('Git ready. Existing website files and uncommitted edits were not replaced.')
        print(os.fsdecode(git('status', '--short', '--branch')).rstrip())
    finally:
        lock.rmdir()


def relocate():
    # Keep the original maintenance command as a compatible alias with compaction.
    setup_git()
    local = safe_local()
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
    p = argparse.ArgumentParser(description=__doc__, epilog="Run git-setup whenever this synced project opens on a new computer or Git reports a stale pointer.")
    p.add_argument('mode', choices=['git-setup', 'storage', 'snapshot', 'check', 'deploy-worker', 'deploy-pages', 'relocate'])
    p.add_argument('--offline', action='store_true', help='Reconnect Git without a remote fetch (existing local metadata only).')
    args = p.parse_args()
    if args.offline and args.mode != 'git-setup':
        p.error('--offline is only supported with git-setup')
    if args.mode == 'git-setup':
        setup_git(offline=args.offline)
    elif args.mode == 'relocate':
        relocate()
    elif args.mode == 'storage':
        storage()
    else:
        tooling(args.mode)


if __name__ == '__main__':
    main()
