"""Run from a trusted computer with a selected yc profile. No secrets in arguments."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
from urllib.parse import urlparse, parse_qs
from game import Reject, insert_world, IDENTIFIER, HEX64, LAYOUT, utf16_len
from store import Ydb


def connect(dsn):
    parsed = urlparse(dsn)
    path = parse_qs(parsed.query).get('database', [''])[0]
    if parsed.scheme == 'grpc' and parsed.hostname == 'localhost' and path.startswith('/'):
        return Ydb('grpc://' + parsed.netloc, path)
    if (parsed.scheme != 'grpcs' or not path.startswith('/') or parsed.username or not parsed.hostname
            or not parsed.hostname.endswith('.yandexcloud.net')):
        raise ValueError('Use the secure YDB endpoint from the management console')
    token = subprocess.check_output([os.environ.get('YC_CLI', 'yc'), 'iam', 'create-token'],
                                    text=True, timeout=30).strip()
    return Ydb('grpcs://' + parsed.netloc, path, token=token)


def converted(row):
    name = row['name']
    if not (isinstance(name, str) and 2 <= utf16_len(name) <= 28 and name.lower() == row['slug']
            and IDENTIFIER.fullmatch(row['id']) and HEX64.fullmatch(row['verifier'])
            and type(row['biome']) is int and 0 <= row['biome'] < 7
            and type(row['created']) is int and isinstance(row['layout'], str)
            and (not row['layout'] or LAYOUT.fullmatch(row['layout']))):
        raise ValueError('Incomplete or invalid record. Import cancelled.')
    return dict(id=row['id'], title=name, slug=row['slug'], biome=row['biome'],
                verifier=row['verifier'], blocks=row['layout'], created=row['created'],
                holder='', expires=0, rev=0)


def migrate(db, records, check_only=False):
    prepared = [converted(r) for r in records]
    if (len({r['id'] for r in prepared}) != len(prepared)
            or len({r['slug'] for r in prepared}) != len(prepared)):
        raise ValueError('Duplicate rows in snapshot')
    for record in prepared:
        def transfer(sql):
            existing = sql('SELECT id,title,slug,biome,verifier,blocks,created FROM km_worlds WHERE id=$id;',
                           id=record['id'])
            if existing:
                if any(existing[0][k] != record[k] for k in existing[0]):
                    raise ValueError('Conflict. Destination data has NOT been overwritten.')
            elif check_only:
                raise ValueError('Missing world')
            else:
                insert_world(sql, record)
        db.run(transfer)
    if not check_only:
        return migrate(db, records, True)
    return len(prepared)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['init', 'import', 'verify', 'count'])
    parser.add_argument('--dsn', required=True)
    parser.add_argument('--file', help="Private JSON array, or - for stdin")
    args = parser.parse_args()
    db = connect(args.dsn)
    try:
        if args.action == 'init':
            db.initialize()
            print('Schema initialized')
        elif args.action == 'count':
            print('Worlds:', db.run(lambda sql: sql('SELECT COUNT(*) AS n FROM km_worlds;'))[0]['n'])
        else:
            raw = sys.stdin.buffer.read() if args.file == '-' else Path(args.file).read_bytes()
            total = migrate(db, json.loads(raw), args.action == 'verify')
            print('Verified worlds:', total)
    finally:
        db.close()


if __name__ == '__main__':
    main()

