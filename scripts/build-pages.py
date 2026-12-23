#!/usr/bin/env python3
"""Create the static Pages upload without server source, credentials, or tooling."""
import os
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = Path(os.environ.get('ML_PAGES_OUTPUT_DIR', Path.home() / ('Library/Caches' if os.sys.platform == 'darwin' else '.cache') / 'Mystical-Universe' / 'pages-dist')).resolve()
if OUTPUT == ROOT or OUTPUT in ROOT.parents or ROOT in OUTPUT.parents:
    raise ValueError('The deployment output must be a separate generated directory.')
PUBLIC_DIRS = {'assets', 'books', 'data', 'images', 'includes', 'JScratch', 'news', 'webpages', 'wiki'}
PUBLIC_ROOT = {'404.html', 'index.html', 'robots.txt', 'sitemap.xml', '_headers', '_redirects'}
paths = subprocess.check_output(['git', 'ls-files', '--cached', '--others', '--exclude-standard', '-z'], cwd=ROOT).decode().split('\0')
OUTPUT.mkdir(parents=True, exist_ok=True)
# This directory is generated exclusively by this script.
for item in OUTPUT.iterdir():
    shutil.rmtree(item) if item.is_dir() else item.unlink()
count = 0
for name in sorted(set(paths)):
    if not name:
        continue
    relative = Path(name)
    if relative.parts[0] not in PUBLIC_DIRS and name not in PUBLIC_ROOT:
        continue
    if any(part.startswith('.') or part in {'node_modules', '__pycache__'} for part in relative.parts):
        continue
    if relative.name == 'AGENTS.md' or relative.suffix in {'.pyc', '.sqlite', '.db'}:
        continue
    source = ROOT / relative
    if not source.is_file() or source.is_symlink():
        continue
    destination = OUTPUT / relative
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, destination)
    count += 1
print('Prepared', count, 'public files in', OUTPUT.name)
