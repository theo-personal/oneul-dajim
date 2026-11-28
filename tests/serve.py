"""시험용 로컬 서버 — python3 -m http.server와 같지만 동시 연결 대기 자리를 늘림.
기본 서버는 대기 자리가 5개라, 페이지가 파일 수십 개를 한꺼번에 요청하면 가끔 연결이 끊겨
있는 그림도 「못 받음」(응답 0)이 된다(2026-11-28, 15번 중 2번). 사용: python3 tests/serve.py [포트]"""
import sys
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler


class Server(ThreadingHTTPServer):
    request_queue_size = 128


class NoCache(SimpleHTTPRequestHandler):
    """브라우저가 파일을 저장해 두지 않게 — 고친 game.js 대신 옛 판이 실행되던 문제(2026-11-28)"""
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
Server(('127.0.0.1', port), partial(NoCache, directory='.')).serve_forever()
