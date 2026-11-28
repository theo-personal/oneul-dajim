/* 순위 서버까지 붙인 시험 서버: 정적 파일 + /api/score·/api/board(가짜 저장소). 사용: node tests/dev-api.js [포트]
 * 실제 배포(Vercel)와 같은 함수 파일(api/*.js)을 그대로 부름 */
const http = require('http'), fs = require('fs'), path = require('path');
const lib = require('../api/_lib');
require('./fake-redis')(lib);
const api = { score: require('../api/score'), board: require('../api/board') };
const root = path.join(__dirname, '..'), port = Number(process.argv[2] || 8766);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const m = u.pathname.match(/^\/api\/(score|board)$/);
  if (m) {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      req.query = Object.fromEntries(u.searchParams);
      try { req.body = body ? JSON.parse(body) : {}; } catch (e) { req.body = {}; }
      api[m[1]](req, res);
    });
    return;
  }
  const f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end(); }
  res.setHeader('Content-Type', types[path.extname(f)] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'no-store');
  fs.createReadStream(f).pipe(res);
}).listen(port, '127.0.0.1', () => console.log('dev-api http://127.0.0.1:' + port));
