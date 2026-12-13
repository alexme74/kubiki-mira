"""HTTP adapters for Yandex Serverless Containers and Cloud Functions."""
import base64
import binascii
import ipaddress
import json
import os
import sys
from http import HTTPStatus
from urllib.parse import parse_qsl

from game import Reject, catalog, post
from store import database

LIMIT = 10000
ORIGIN = os.environ.get('GAME_ORIGIN', 'https://alexme74.github.io')
HEADERS = {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': ORIGIN,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
}


def address(value):
    # Serverless Containers appends the real caller after user-provided XFF entries.
    try:
        return str(ipaddress.ip_address(value.split(',')[-1].strip()))
    except (ValueError, AttributeError):
        return 'unknown'


def dispatch(method, args, body, ip, source=database):
    if method == 'OPTIONS':
        return 204, b''
    try:
        if len(body) > LIMIT:
            raise Reject(413, 'Слишком много данных')
        if method == 'GET':
            result = catalog(source(), args)
        elif method == 'POST':
            data = json.loads(body.decode('utf-8'))
            result = post(source(), data, address(ip))
        else:
            raise Reject(405, 'Метод не поддерживается')
        return 200, json.dumps(result, ensure_ascii=False).encode()
    except Reject as error:
        return error.status, json.dumps({'error': error.message}, ensure_ascii=False).encode()
    except (ValueError, RecursionError, UnicodeError, binascii.Error):
        return 400, b'{"error":"Invalid request"}'
    except Exception as error:
        # Do not send database text, tokens, passwords or snapshots to the logs.
        print('backend failure:', type(error).__name__, file=sys.stderr)
        return 503, json.dumps({'error': 'Сервер временно недоступен. Попробуй ещё раз.'}).encode()


def wsgi(environ, start_response, source=database):
    if environ.get('PATH_INFO') not in ('/', '/api/worlds'):
        status, data = 404, b'{"error":"Not found"}'
    else:
        try:
            size = int(environ.get('CONTENT_LENGTH') or '0')
            params = dict(parse_qsl(environ.get('QUERY_STRING', ''), max_num_fields=12))
            if size > LIMIT or size < 0:
                status, data = 413, b'{"error":"Too large"}'
            else:
                body = environ['wsgi.input'].read(size) if size else b''
                peer = environ.get('HTTP_X_FORWARDED_FOR') or environ.get('REMOTE_ADDR')
                status, data = dispatch(environ['REQUEST_METHOD'], params, body, peer, source)
        except ValueError:
            status, data = 400, b'{"error":"Invalid request"}'
    start_response(f'{status} {HTTPStatus(status).phrase}',
                   list(HEADERS.items()) + [('Content-Length', str(len(data)))])
    return [data]


def handler(event, context):
    # HTTP event format of Yandex Cloud Functions, without integration=raw.
    method = event.get('httpMethod', '')
    text = event.get('body') or ''
    info = event.get('requestContext') or {}
    peer = (info.get('identity') or {}).get('sourceIp', '')
    try:
        if len(text) > 4 * ((LIMIT + 2) // 3):
            status, data = 413, b'{"error":"Too large"}'
        else:
            body = base64.b64decode(text, validate=True) if event.get('isBase64Encoded') else text.encode()
            status, data = dispatch(method, event.get('queryStringParameters') or {}, body, peer)
    except (binascii.Error, ValueError):
        status, data = 400, b'{"error":"Invalid request"}'
    return {'statusCode': status, 'headers': HEADERS, 'isBase64Encoded': False,
            'body': data.decode('utf-8')}
