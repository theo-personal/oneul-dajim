/* 리더보드 서버 시험 — 가짜 저장소(메모리)로 api/score.js·api/board.js를 돌림. 사용: node tests/api.test.js
 * 전제: src/config.js LEADERBOARD.server 값이 있어야 함 */
const lib = require('../api/_lib');
const score = require('../api/score');
const board = require('../api/board');

require('./fake-redis')(lib);
process.env.KV_REST_API_URL = 'https://fake'; process.env.KV_REST_API_TOKEN = 't';

function call(fn, req) {
  return new Promise(done => {
    const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { done({ status: this.statusCode, body: JSON.parse(b) }); } };
    fn(Object.assign({ headers: { 'x-forwarded-for': '1.2.3.4' }, query: {} }, req), res);
  });
}
const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); };
const A = 'aaaaaaaaaaaa1', B = 'bbbbbbbbbbbb2', max = lib.maxPossible(lib.config());

(async () => {
  let r = await call(score, { method: 'POST', body: { device: A, nick: '화난 마늘#0614', score: 5000, cleared: 4 } });
  ok(r.status === 200 && r.body.rank === 1, '첫 등록 1위 ' + JSON.stringify(r));
  r = await call(score, { method: 'POST', body: { device: A, nick: '화난 마늘#0614', score: 3000, cleared: 2 } });
  ok(r.status === 200 && r.body.best === 5000, '낮은 점수는 최고점을 안 덮음 ' + JSON.stringify(r.body));
  r = await call(score, { method: 'POST', body: { device: B, nick: '야근 마늘#0001', score: 7000, cleared: 6, continued: true } });
  ok(r.body.rank === 1, '더 높은 기기가 1위');
  r = await call(score, { method: 'POST', body: { device: A, nick: '화난 마늘#0614', score: Math.ceil(max) + 1, cleared: 6 } });
  ok(r.status === 400, '이론상 최고점 초과 거절 ' + r.status);
  r = await call(score, { method: 'POST', body: { device: A, nick: '화난 마늘#0614', score: 12.5, cleared: 6 } });
  ok(r.status === 400, '정수 아닌 점수 거절');
  r = await call(score, { method: 'POST', body: { device: 'x', nick: '화난 마늘#0614', score: 100, cleared: 1 } });
  ok(r.status === 400, '이상한 기기 표시 거절');
  r = await call(score, { method: 'POST', body: { device: A, nick: '아주아주아주아주아주아주긴이름#0614', score: 100, cleared: 1 } });
  ok(r.status === 400, '너무 긴 닉네임 거절');
  r = await call(score, { method: 'GET' });
  ok(r.status === 405, 'GET 거절');
  r = await call(board, { method: 'GET', query: { device: A } });
  ok(r.status === 200 && r.body.top.length === 2 && r.body.top[0].nick === '야근 마늘#0001' && r.body.top[0].continued === true, '순위표 순서·이어하기 ' + JSON.stringify(r.body.top));
  ok(r.body.me && r.body.me.rank === 2 && r.body.me.score === 5000, '내 순위 ' + JSON.stringify(r.body.me));
  // 너무 잦은 등록: 같은 IP로 기준 넘게
  const L = lib.config().LEADERBOARD.server;
  let last;
  for (let i = 0; i < L.ipMaxPerWindow + 1; i++) last = await call(score, { method: 'POST', headers: { 'x-forwarded-for': '9.9.9.9' }, body: { device: 'cccccccccccc' + (i % 10), nick: '연타 마늘#1111', score: 10, cleared: 0 } });
  ok(last.status === 429, '같은 IP 너무 잦은 등록 막힘 ' + last.status);
  // 저장소가 없으면 503 (게임은 기기 기록으로 돌아감)
  delete process.env.KV_REST_API_URL;
  r = await call(board, { method: 'GET', query: {} });
  ok(r.status === 503, '저장소 없음 503 ' + r.status);
  console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'PASS (' + 12 + '가지)');
  process.exit(fails.length ? 1 : 0);
})();
