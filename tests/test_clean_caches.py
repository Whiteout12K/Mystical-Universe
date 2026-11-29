import importlib.util
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('clean_caches', Path(__file__).resolve().parents[1] / 'scripts/clean-caches.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class CacheCleanupTests(unittest.TestCase):
    def test_only_disposable_untracked_files_are_removed(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            files = ['assets/.DS_Store', 'nested/__pycache__/module.pyc', '.pytest_cache/results',
                     'tracked/__pycache__/fixture.pyc', '.wrangler/state/v3/d1/accounts.sqlite',
                     'notes/plot.txt', '.env.local', '.git/objects/keep', '.venv/keep.pyc']
            for name in files:
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text('preserve or remove')
            (root / '.git/.DS_Store').write_text('Finder metadata')
            (root / 'linked.pyc').symlink_to(root / 'notes/plot.txt')
            with patch.object(module.subprocess, 'check_output', return_value=b'tracked/__pycache__/fixture.pyc\0'), patch.object(module.subprocess, 'run', return_value=subprocess.CompletedProcess([], 1)):
                self.assertGreater(module.clean(root), 0)
                self.assertEqual(module.clean(root), 0)
            for name in files[:3]:
                self.assertFalse((root / name).exists(), name)
            for name in files[3:]:
                self.assertTrue((root / name).exists(), name)
            self.assertTrue((root / 'linked.pyc').is_symlink())
            self.assertFalse((root / '.git/.DS_Store').exists())

    def test_active_or_unverifiable_runtime_keeps_its_files(self):
        for process_result in [subprocess.CompletedProcess([], 0), OSError('cannot inspect processes')]:
            with self.subTest(process_result=process_result), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                path = root / '.wrangler/tmp/worker.js'
                path.parent.mkdir(parents=True)
                path.write_text('active worker')
                options = {'side_effect': process_result} if isinstance(process_result, Exception) else {'return_value': process_result}
                with patch.object(module.subprocess, 'check_output', return_value=b''), patch.object(module.subprocess, 'run', **options):
                    module.clean(root)
                self.assertTrue(path.exists())

    def test_stopped_runtime_caches_are_removed_without_deleting_d1(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            paths = ['.wrangler/cache/entry', '.wrangler/tmp/worker.js', '.wrangler/state/v3/cache/cache.sqlite', '.wrangler/state/v3/d1/accounts.sqlite']
            for name in paths:
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text('data')
            with patch.object(module.subprocess, 'check_output', return_value=b''), patch.object(module.subprocess, 'run', return_value=subprocess.CompletedProcess([], 1)):
                module.clean(root)
            self.assertTrue((root / paths[-1]).exists())
            for name in paths[:-1]:
                self.assertFalse((root / name).exists())
