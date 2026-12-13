"""Deploy the game backend into a dedicated Yandex Cloud folder."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
from urllib.parse import parse_qs, urlparse
from urllib.request import Request, urlopen
from admin import connect

ROOT = Path(__file__).resolve().parent
YC = os.environ.get('YC_CLI', 'yc')


def deploy(folder, image_path, public):
    if not re.fullmatch('[a-z0-9]{20}', folder):
        raise ValueError('Expected a folder ID, not a name')
    image_path = image_path.resolve() if image_path else None
    binary = 'crane' if image_path else 'docker'
    if not shutil.which(binary) or not shutil.which(YC):
        raise RuntimeError(f'Install {binary} and yc first')
    if image_path and not image_path.is_file():
        raise FileNotFoundError(image_path)

    def yc(*argv):
        cmd = [YC, *argv, '--folder-id', folder, '--timeout', '200s', '--format', 'json']
        for attempt in range(3):
            result = subprocess.run(cmd, text=True, capture_output=True, encoding='utf-8', errors='replace')
            if result.returncode == 0:
                return json.loads(result.stdout.strip() or 'null')
            error = result.stderr
            # Only retry reads, or SDK setup errors before submission.
            init_error = 'failed to initialize SDK' in error or 'required endpoint' in error
            if (attempt == 2 or ('list' not in argv and 'get' not in argv and not init_error)
                    or not any(x in error.lower() for x in ('deadline', 'unavailable', 'timeout'))):
                raise RuntimeError(error[:800])
            time.sleep(2)

    def resource(service, name, *flags):
        group = service.split()
        items = yc(*group, 'list') or []
        for item in items:
            if item['name'] == name:
                if item.get('folder_id') != folder:
                    raise ValueError('Wrong folder')
                print(service, name, 'exists', flush=True)
                return item
        print('Creating', service, name, flush=True)
        return yc(*group, 'create', '--name', name, *flags)

    def grant(service, identifier, role):
        group = service.split()
        bindings = yc(*group, 'list-access-bindings', '--id', identifier) or []
        if not any(b['role_id'] == role and b['subject']['id'] == sa['id'] for b in bindings):
            yc(*group, 'add-access-binding', '--id', identifier, '--role', role,
               '--service-account-id', sa['id'])

    sa = resource('iam service-account', 'km-runtime')
    db = resource('ydb database', 'km-worlds', '--serverless', '--sls-storage-size', '1GB',
                  '--sls-provisioned-rcu', '0', '--sls-enable-throttling-rcu', '--sls-throttling-rcu', '50')
    for attempt in range(45):
        if db.get('status') == 'RUNNING':
            break
        if db.get('status') not in ('PROVISIONING', 'STARTING', 'UPDATING'):
            raise RuntimeError('Check YDB status in the console: ' + str(db.get('status')))
        time.sleep(4)
        db = yc('ydb', 'database', 'get', '--id', db['id'])
    else:
        raise TimeoutError('YDB is still starting. Retry the deployment after it starts.')
    if 'serverless_database' not in db:
        raise ValueError('km-worlds must be a serverless database in the selected folder')
    dsn = db['endpoint']
    u = urlparse(dsn)
    path = parse_qs(u.query)['database'][0]
    endpoint = 'grpcs://' + u.netloc
    print('Initializing YDB schema', flush=True)
    database = connect(dsn)
    try:
        database.initialize()
        database.run(lambda sql: sql('SELECT id FROM km_worlds LIMIT 1;'))
    finally:
        database.close()
    registry = resource('container registry', 'km-images')
    container = resource('serverless container', 'km-api')
    grant('ydb database', db['id'], 'ydb.editor')
    grant('container registry', registry['id'], 'container-registry.images.puller')
    repo = 'cr.yandex/' + registry['id'] + '/km-api'
    if image_path:
        with image_path.open('rb') as f:
            tag = hashlib.file_digest(f, 'sha256').hexdigest()[:16]
    else:
        payload = b''.join((ROOT / p).read_bytes() for p in
                           ['Dockerfile', 'requirements.txt', 'api.py', 'game.py', 'store.py'])
        tag = hashlib.sha256(payload).hexdigest()[:16]
    image = repo + ':' + tag
    print('Uploading', image, flush=True)
    with tempfile.TemporaryDirectory() as config:
        env = dict(os.environ, DOCKER_CONFIG=config)
        binary_dir = str(Path(shutil.which(YC)).parent)
        env['PATH'] = binary_dir + os.pathsep + env['PATH']
        subprocess.run([YC, 'container', 'registry', 'configure-docker', '--skip-version-check',
                        '--docker-config-dir', config], env=env, check=True)
        if image_path:
            subprocess.run(['crane', 'push', str(image_path), image], env=env, check=True)
        else:
            subprocess.run(['docker', 'build', '--platform', 'linux/amd64', '-t', image, str(ROOT)],
                           env=env, check=True)
            subprocess.run(['docker', 'push', image], env=env, check=True)
    print('Deploying container revision', flush=True)
    yc('serverless', 'container', 'revision', 'deploy', '--container-id', container['id'],
       '--image', image, '--cores', '1', '--memory', '512MB', '--execution-timeout', '20s',
       '--min-instances', '0', '--concurrency', '8', '--service-account-id', sa['id'],
       '--environment', f'YDB_ENDPOINT={endpoint},YDB_DATABASE={path}')
    url = container['url'].rstrip('/') + '/api/worlds'
    if public:
        yc('serverless', 'container', 'allow-unauthenticated-invoke', '--id', container['id'])
        for attempt in range(8):
            try:
                with urlopen(Request(url, headers={'Origin':'https://alexme74.github.io'}), timeout=25) as r:
                    assert r.headers['Access-Control-Allow-Origin'] == 'https://alexme74.github.io'
                    if not isinstance(json.load(r)['worlds'], list):
                        raise ValueError('Bad catalog')
                break
            except Exception:
                if attempt == 7:
                    raise
                time.sleep(4)
    print(json.dumps({'api': url, 'dsn': dsn, 'public': public}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--folder-id', required=True)
    parser.add_argument('--image-tar', type=Path, help='Push an already built Docker tar using crane')
    parser.add_argument('--public', action='store_true', help='Allow public HTTP invocation by GitHub Pages')
    args = parser.parse_args()
    deploy(args.folder_id, args.image_tar, args.public)
