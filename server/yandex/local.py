"""Local smoke test server. Never loads production credentials."""
import argparse
import tempfile
from socketserver import ThreadingMixIn
from wsgiref.simple_server import WSGIServer, WSGIRequestHandler, make_server
from api import wsgi
from store import Local


class Server(ThreadingMixIn, WSGIServer):
    daemon_threads = True


class NoLog(WSGIRequestHandler):
    def log_message(self, *args):
        pass


if __name__ == '__main__':
    arg = argparse.ArgumentParser()
    arg.add_argument('--port', type=int, default=8794)
    with tempfile.TemporaryDirectory() as root:
        store = Local(root + '/test.db')
        def app(env, start):
            return wsgi(env, start, lambda: store)
        with make_server('127.0.0.1', arg.parse_args().port, app, Server, NoLog) as http:
            print(f'http://127.0.0.1:{http.server_port}/api/worlds', flush=True)
            http.serve_forever()
