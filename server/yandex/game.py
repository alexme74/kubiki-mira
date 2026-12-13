"""Wire-compatible with server/worlds.mjs, including the original password format."""
import hashlib
import hmac
import re
import secrets
import time
import unicodedata
import uuid

TTL = 60
TOO_MANY = 'Слишком много попыток. Попробуй через минуту.'
BUSY = 'В этом мире уже играют. Попробуй позже.'
DUPLICATE = 'Такое название уже есть. Попробуй другое!'
EXPIRED = 'Сеанс закончился. Войди в мир заново.'
HEX64 = re.compile('[0-9a-f]{64}')
LAYOUT = re.compile('[0-9A-F]{4096}')
IDENTIFIER = re.compile('[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}')


class Reject(Exception):
    def __init__(self, status, msg):
        self.status = status
        self.message = msg
        super().__init__(msg)


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


def verifier(password, world):
    return hashlib.pbkdf2_hmac('sha256', password.encode(),
                               ('kubiki/v1/' + world).encode(), 100000).hex()


def utf16_len(s):
    return len(s.encode('utf-16-le')) // 2


def now():
    return int(time.time())


def public(row):
    return {'id': row['id'], 'name': row['title'], 'biome': row['biome']}


def catalog(db, args):
    try:
        offset = min(max(0, int(args.get('offset', 0))), 2**31 - 1)
    except (ValueError, TypeError):
        offset = 0
    term = (args.get('q') or '')[:80].lower()
    pattern = '%' + term.replace('!', '!!').replace('%', '!%').replace('_', '!_') + '%'
    rows = db.run(lambda sql: sql(
        "SELECT id, title, biome, expires FROM km_worlds WHERE slug LIKE $pattern ESCAPE '!' "
        "ORDER BY created DESC, id LIMIT 31 OFFSET $skip_rows;",
        pattern=pattern, skip_rows=offset))
    ts = now()
    return {'worlds': [dict(public(r), busy=int(r['expires'] > ts)) for r in rows[:30]],
            'more': len(rows) > 30}


def rate(db, bucket, maximum):
    def check(sql):
        ts = now()
        rows = sql("SELECT hits, until_ts FROM km_limits WHERE bucket=$bucket;", bucket=bucket)
        hits, end = 1, ts + 60
        if rows and rows[0]['until_ts'] > ts:
            hits, end = rows[0]['hits'] + 1, rows[0]['until_ts']
        if hits > maximum:
            raise Reject(429, TOO_MANY)
        sql("REPLACE INTO km_limits (bucket,hits,until_ts) VALUES ($bucket,$hits,$end_time);",
            bucket=bucket, hits=hits, end_time=end)
    db.run(check)


def insert_world(sql, row):
    # Read both unique keys in the same serializable transaction before inserting.
    if sql('SELECT world_id FROM km_names WHERE slug=$slug;', slug=row['slug']):
        raise Reject(409, DUPLICATE)
    if sql('SELECT id FROM km_worlds WHERE id=$id;', id=row['id']):
        raise Reject(409, 'Мир уже существует.')
    sql("INSERT INTO km_names (slug,world_id) VALUES ($slug,$id);", slug=row['slug'], id=row['id'])
    sql("""INSERT INTO km_worlds (id,title,slug,biome,verifier,blocks,holder,expires,rev,created)
           VALUES ($id,$title,$slug,$biome,$verifier,$blocks,$holder,$expires,$rev,$created);""", **row)


def create(db, data, password, token):
    name, biome = data.get('name'), data.get('biome')
    if type(biome) is not int or not 0 <= biome < 7 or not isinstance(name, str):
        raise Reject(400, 'Выбери мир и придумай название.')
    title = ' '.join(unicodedata.normalize('NFKC', name).split())
    if (not 2 <= utf16_len(title) <= 28 or any(
            c in '<>' or unicodedata.category(c) in ('Cc', 'Cf') for c in title)):
        raise Reject(400, 'Дай миру имя от 2 до 28 символов без специальных знаков.')
    world = str(uuid.uuid4())
    key = verifier(password, world)
    ts = now()
    row = dict(id=world, title=title, slug=title.lower(), biome=biome, verifier=key,
               blocks='', holder=digest(token), expires=ts + TTL, rev=0, created=ts)
    db.run(lambda sql: insert_world(sql, row))
    return dict(public(row), layout='', token=token, rev=0, ttl=TTL)


def join(db, world, password, token):
    if not isinstance(world, str) or not IDENTIFIER.fullmatch(world):
        raise Reject(404, 'Мир не найден')
    if not db.run(lambda sql: sql("SELECT id FROM km_worlds WHERE id=$id;", id=world)):
        raise Reject(404, 'Мир не найден')
    rate(db, 'world:' + world, 12)
    key = verifier(password, world)

    def acquire(sql):
        rows = sql("SELECT id,title,biome,blocks,verifier,expires FROM km_worlds WHERE id=$id;", id=world)
        if not rows:
            raise Reject(404, 'Мир не найден')
        row = rows[0]
        ts = now()
        if row['expires'] > ts:
            raise Reject(409, BUSY)
        if not hmac.compare_digest(row['verifier'], key):
            raise Reject(403, 'Неверный пароль. Попробуй ещё раз.')
        sql("UPDATE km_worlds SET holder=$holder,expires=$expires,rev=$rev WHERE id=$id;",
            id=world, holder=digest(token), expires=ts + TTL, rev=0)
        return dict(public(row), layout=row['blocks'], token=token, rev=0, ttl=TTL)

    return db.run(acquire)


def post(db, data, ip):
    if not isinstance(data, dict):
        raise Reject(400, 'Проверь данные')
    action, world = data.get('action'), data.get('id')
    if action in ('create', 'join'):
        password = data.get('password')
        if not isinstance(password, str) or not 6 <= utf16_len(password) <= 80 or not password.strip():
            raise Reject(400, 'Пароль должен содержать от 6 до 80 символов.')
        rate(db, action + ':' + digest(ip + str(now() // 86400)), 8 if action == 'create' else 24)
        token = secrets.token_hex(32)
        if action == 'create':
            return create(db, data, password, token)
        return join(db, world, password, token)

    token = data.get('token')
    if (action not in ('save', 'tick', 'leave') or not isinstance(token, str) or not HEX64.fullmatch(token)
            or not isinstance(world, str) or not IDENTIFIER.fullmatch(world)):
        raise Reject(403, 'Нужен ключ сеанса.')
    layout, rev = data.get('layout'), data.get('rev')
    if action != 'tick' and (not isinstance(layout, str) or not LAYOUT.fullmatch(layout) or
                             type(rev) is not int or not 0 <= rev < 2**53):
        raise Reject(400, 'Не удалось прочитать постройку.')
    owner = digest(token)

    def update(sql):
        rows = sql("SELECT holder,expires,rev FROM km_worlds WHERE id=$id;", id=world)
        ts = now()
        if not rows or rows[0]['expires'] <= ts or not hmac.compare_digest(rows[0]['holder'], owner):
            raise Reject(410, EXPIRED)
        saved = rows[0]['rev']
        leaving = action == 'leave'
        values = dict(id=world, holder='' if leaving else owner, expires=0 if leaving else ts + TTL)
        if action != 'tick' and rev >= saved:
            saved = rev
            sql("""UPDATE km_worlds SET holder=$holder,expires=$expires,blocks=$blocks,rev=$rev
                   WHERE id=$id;""", **values, blocks=layout, rev=rev)
        else:
            sql("UPDATE km_worlds SET holder=$holder,expires=$expires WHERE id=$id;", **values)
        return dict(ttl=TTL, rev=saved)

    return db.run(update)

