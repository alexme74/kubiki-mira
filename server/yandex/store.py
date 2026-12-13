"""Serializable transactions for the worlds API. SQLite is explicitly local only."""
import os
import sqlite3
import threading
from pathlib import Path


def schema():
    text = Path(__file__).with_name('schema.sql').read_text(encoding='utf-8')
    return [part.strip() + ';' for part in text.split(';') if part.strip()]


class Local:
    def __init__(self, path):
        self.path = path
        db = sqlite3.connect(path)
        try:
            db.execute("PRAGMA journal_mode=WAL")
            for statement in schema():
                db.execute(statement.split(" WITH (TTL")[0].replace(" Utf8 ", " TEXT "))
        finally:
            db.close()

    def run(self, fn):
        db = sqlite3.connect(self.path, timeout=8)
        db.row_factory = sqlite3.Row
        try:
            db.execute("BEGIN IMMEDIATE")

            def execute(query, **args):
                return [dict(row) for row in db.execute(query, args)]

            result = fn(execute)
            db.commit()
            return result
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()


class Ydb:
    def __init__(self, endpoint, database, token=None):
        import ydb
        import ydb.iam
        credentials = (ydb.AccessTokenCredentials(token) if token else
                       ydb.AnonymousCredentials() if endpoint.startswith("grpc://localhost:") else
                       ydb.iam.MetadataUrlCredentials())
        self.driver = ydb.Driver(endpoint=endpoint, database=database, credentials=credentials)
        self.driver.wait(timeout=7)
        self.pool = ydb.QuerySessionPool(self.driver, size=8)
        self.retries = ydb.RetrySettings(max_retries=4, max_session_acquire_timeout=3)

    def initialize(self):
        for statement in schema():
            self.pool.execute_with_retries(statement)

    def run(self, fn):
        import ydb

        def work(tx):
            def execute(query, **args):
                types = {str: ydb.PrimitiveType.Utf8, int: ydb.PrimitiveType.Int64}
                params = {}
                declarations = []
                for k, value in args.items():
                    typ = ydb.PrimitiveType.Uint64 if k in ('skip_rows', 'end_time') else types[type(value)]
                    params['$' + k] = ydb.TypedValue(value, typ)
                    declarations.append(f'DECLARE ${k} AS {typ.name};')
                sql = '\n'.join(declarations + [query])
                settings = ydb.BaseRequestSettings().with_timeout(5)
                with tx.execute(sql, params, settings=settings) as stream:
                    return [dict(row) for result in stream for row in result.rows]

            return fn(execute)
        return self.pool.retry_tx_sync(work, tx_mode=ydb.QuerySerializableReadWrite(),
                                       retry_settings=self.retries)

    def close(self):
        self.pool.stop(timeout=3)
        self.driver.stop(timeout=3)


_source = None
_lock = threading.Lock()


def database():
    global _source
    if _source is None:
        with _lock:
            if _source is None:
                # Production must fail closed if its YDB connection is unavailable.
                _source = Ydb(os.environ['YDB_ENDPOINT'], os.environ['YDB_DATABASE'])
    return _source


