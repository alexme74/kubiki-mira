"""Test-only data. No account credentials or production endpoint are used."""
import base64
import concurrent.futures
import json
import os
import tempfile
import unittest
import uuid
from unittest.mock import patch
import api
import game
from admin import migrate
from store import Local, Ydb


class TestServer(unittest.TestCase):
    def setUp(self):
        if os.getenv('KM_TEST_YDB') == '1':
            self.db = Ydb('grpc://localhost:2136', '/Root/test')
            self.addCleanup(self.db.close)
            self.db.initialize()
        else:
            tmp = tempfile.TemporaryDirectory()
            self.addCleanup(tmp.cleanup)
            self.db = Local(tmp.name + '/state.db')
        self.name = 'Лес %_!' + uuid.uuid4().hex[:9]
        self.ip = uuid.uuid4().hex
        self.master = dict(name=self.name, biome=4, password='Лес 🦊', action='create')

    def call(self, data):
        try:
            return 200, game.post(self.db, data, self.ip)
        except game.Reject as e:
            return e.status, e.message

    def test_race_lock_and_expiry(self):
        with concurrent.futures.ThreadPoolExecutor(3) as pool:
            results = list(pool.map(self.call, [self.master] * 3))
        self.assertEqual(sorted(v[0] for v in results), [200, 409, 409])
        w = next(v for s,v in results if s == 200)
        join = dict(action='join', id=w['id'], password=self.master['password'])
        old = dict(action='tick', id=w['id'], token=w['token'])
        self.assertEqual(self.call(join)[0], 409)
        later = game.now() + 66
        with patch('game.now', return_value=later):
            self.assertEqual(self.call(old)[0], 410)
            with concurrent.futures.ThreadPoolExecutor(3) as pool:
                joined = list(pool.map(self.call, [join] * 3))
            self.assertEqual(sorted(v[0] for v in joined), [200, 409, 409])
            self.assertEqual(self.call(old)[0], 410)

    def test_catalog_and_validation(self):
        self.assertEqual(self.call(self.master)[0], 200)
        page = game.catalog(self.db, {'q':self.name.upper()})
        self.assertEqual(len(page['worlds']), 1)
        self.assertEqual(set(page['worlds'][0]), {'name','id','busy','biome'})
        self.assertEqual(self.call(dict(self.master, name=self.name.upper()))[0], 409)
        self.assertEqual(self.call(dict(self.master, biome=7))[0], 400)
        self.assertEqual(self.call(dict(self.master, password='short'))[0], 400)
        self.assertEqual(self.call(dict(self.master, name='<bad>'))[0], 400)

    def test_import_and_saving(self):
        world_id = '12345678-abcd-4321-9000-abcde1234567'
        # PBKDF2 reference value from Node.js using the original UTF-8 input.
        key = '26f509c3e4e9b95710e439336f8afeb47d143e8f188287c6075295ddc27a8b9b'
        self.assertEqual(game.verifier('Лес 🦊', world_id), key)
        world_id = str(uuid.uuid4())
        row = dict(id=world_id, name=self.name, slug=self.name.lower(), created=1700000000,
                   biome=3, verifier=game.verifier('Лес 🦊', world_id), layout='0123456789ABCDEF'*256)
        with self.assertRaises(ValueError):
            migrate(self.db, [dict(row, layout='0'*2044)])
        self.assertEqual(migrate(self.db, [row]), 1)
        self.assertEqual(migrate(self.db, [row]), 1)
        join = dict(action='join', id=world_id, password=self.master['password'])
        self.assertEqual(self.call(dict(join, password='incorrect'))[0], 403)
        status, w = self.call(join)
        self.assertEqual(status, 200)
        self.assertEqual(w['layout'], row['layout'])
        save = dict(action='save', id=world_id, token=w['token'], rev=3, layout='7'*4096)
        self.assertEqual(self.call(dict(save, rev=True))[0], 400)
        self.assertEqual(self.call(dict(save, layout='g'*4096))[0], 400)
        self.assertEqual(self.call(save)[0], 200)
        self.assertEqual(self.call(dict(save, action='leave', rev=2, layout='0'*4096))[1]['rev'], 3)
        self.assertEqual(self.call(join)[1]['layout'], save['layout'])
        self.assertEqual(self.call(save)[0], 410)
        with self.assertRaises(ValueError):
            migrate(self.db, [row])

    def test_http(self):
        self.assertEqual(api.address('192.0.2.8, 198.51.100.2'), '198.51.100.2')
        self.assertEqual(api.dispatch('OPTIONS',{},b'',None)[0], 204)
        self.assertEqual(api.dispatch('POST',{},b'{'*10001,None)[0], 413)
        self.assertEqual(api.dispatch('POST',{},b'broken',None)[0], 400)
        request = dict(httpMethod='POST', isBase64Encoded=True,
                       body=base64.b64encode(json.dumps(self.master).encode()).decode(),
                       requestContext={'identity': {'sourceIp':'192.0.2.6'}})
        with patch('store._source', self.db):
            response = api.handler(request, None)
        self.assertEqual(response['statusCode'], 200)
        self.assertEqual(json.loads(response['body'])['name'], self.name)
        self.assertEqual(response['headers']['Cache-Control'], 'no-store')

    def test_rate(self):
        game.rate(self.db, self.ip, 1)
        with self.assertRaises(game.Reject) as failure:
            game.rate(self.db, self.ip, 1)
        self.assertEqual(failure.exception.status, 429)
        with patch('game.now', return_value=game.now()+61):
            game.rate(self.db, self.ip, 1)


if __name__ == '__main__':
    unittest.main(verbosity=2)
