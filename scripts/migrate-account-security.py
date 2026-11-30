#!/usr/bin/env python3
"""Hash legacy credentials and seed owner emails without logging credentials.

Use ML_OWNER_EMAIL for the owner address. --remote uses the authenticated Wrangler
CLI; --local uses the existing Miniflare SQLite database. No save data is changed.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
HASH = re.compile(r'^pbkdf2-sha256\$100000\$[a-f0-9]{32}\$[a-f0-9]{64}$')


def password_hash(password):
    salt = secrets.token_bytes(16)
    value = hashlib.pbkdf2_hmac('sha256', password.encode(), salt, 100000).hex()
    return f'pbkdf2-sha256$100000${salt.hex()}${value}'


def quote(value):
    return "'" + str(value).replace("'", "''") + "'"


def migrate(query, owner_email):
    columns = query('PRAGMA table_info(users)')
    if not any(column['name'] == 'email' for column in columns):
        query("ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT ''")
    rows = query('SELECT id,username,password FROM users')
    count = 0
    for row in rows:
        if HASH.fullmatch(row['password']):
            continue
        # Retain the exact legacy password; no password or hash is printed.
        hashed = password_hash(row['password'])
        query(f"UPDATE users SET password={quote(hashed)} WHERE id={int(row['id'])} AND password NOT LIKE 'pbkdf2-sha256$%' ")
        count += 1
    query(f"UPDATE users SET email={quote(owner_email)} WHERE username IN ('Avery','Admin')")
    return count, [row['username'] for row in rows if row['username'] in ('Avery', 'Admin')]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    target = parser.add_mutually_exclusive_group(required=True)
    target.add_argument('--local', action='store_true')
    target.add_argument('--remote', action='store_true')
    parser.add_argument('--wrangler', default='/opt/homebrew/bin/wrangler')
    args = parser.parse_args()
    email = os.environ.get('ML_OWNER_EMAIL', '').strip().lower()
    if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email):
        parser.error('Set ML_OWNER_EMAIL to the owner recovery address.')
    if args.local:
        files = [path for path in (ROOT/'.wrangler/state/v3/d1/miniflare-D1DatabaseObject').glob('*.sqlite') if path.name != 'metadata.sqlite']
        if len(files) != 1:
            parser.error('Expected exactly one existing local D1 database.')
        with sqlite3.connect(files[0], timeout=30) as connection:
            connection.row_factory = sqlite3.Row
            def query(sql):
                return [dict(row) for row in connection.execute(sql).fetchall()]
            count, owners = migrate(query, email)
    else:
        # SQL files are private, temporary, and ignored; Wrangler never receives
        # credentials in command arguments. Its stdout stays in memory.
        temporary = ROOT/'.wrangler/tmp'
        temporary.mkdir(parents=True, exist_ok=True)
        def query(sql):
            readonly = sql.lstrip().upper().startswith(('SELECT ', 'PRAGMA '))
            command = [args.wrangler,'d1','execute','mystical-data','--remote','--json']
            if readonly:
                # Reads contain column names only; their credential-bearing
                # output is captured in memory, never printed.
                result = subprocess.run(command+['--command',sql],cwd=ROOT,
                                        capture_output=True,text=True,
                                        env={**os.environ,'WRANGLER_WRITE_LOGS':'false'},timeout=90)
            else:
                with tempfile.NamedTemporaryFile(mode='w', suffix='.sql', dir=temporary) as file:
                    os.chmod(file.name, 0o600)
                    file.write(sql+';'); file.flush()
                    result = subprocess.run(command+['--file',file.name],
                                            cwd=ROOT, capture_output=True, text=True,
                                            env={**os.environ,'WRANGLER_WRITE_LOGS':'false'}, timeout=90)
            if result.returncode:
                raise RuntimeError('Remote migration query failed; credentials were not logged.')
            return json.loads(result.stdout)[0].get('results', []) if readonly else []
        count, owners = migrate(query, email)
    print(f'{"Remote" if args.remote else "Local"} D1: hashed {count} legacy credentials; updated owner email for {", ".join(owners) or "no existing owner profiles"}. Game saves unchanged.')


if __name__ == '__main__':
    main()
