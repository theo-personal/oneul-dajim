/* 리더보드 서버 공통 — Vercel 함수(api/*.js)가 함께 씀. 이름이 _로 시작해 주소로 열리지 않음.
 * 저장소: Upstash Redis (REST, fetch만 씀 — npm 패키지 없음). 열쇠는 Vercel 환경 변수에만 있음. */
const fs = require('fs');
const path = require('path');

/* 게임 숫자는 src/config.js 하나에만 둠 → 서버도 같은 파일을 읽어 씀(vercel.json includeFiles) */
let CONFIG = null;
function config() {
  if (!CONFIG) CONFIG = new Function(fs.readFileSync(path.join(__dirname, '..', 'src', 'config.js'), 'utf8') + '; return CONFIG;')();
  return CONFIG;
}

/* 이론상 최고점 — src/leaderboard.js maxPossible과 같은 식 */
function maxPossible(C) {
  const K = C.CRITICAL, rate = C.ANTI_MACRO.maxTapsPerSecond;
  const topMult = Math.max(...C.COMBO.tiers.map(t => t.mult));
  return C.LEVELS.reduce((sum, lv) => {
    const hits = Math.ceil(lv.taps / K.tapValue);
    const speed = lv.taps / (hits / rate);
    return sum + speed * C.SCORE.perLevelBase * lv.level * topMult + hits * K.bonusPerLevel * lv.level;
  }, C.SCORE.allClearBonus);
}

/* 한국 시간 기준 날짜·달 (브라우저가 보낸 값은 믿지 않음) */
function dayKey(ts, tz) { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ts)); }
function prevMonth(month) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
}

/* Upstash REST: 명령 여러 개를 한 번에 (pipeline). redisFetch는 시험에서 가짜로 바꿔 끼움 */
let redisFetch = (...a) => fetch(...a);
function setFetch(f) { redisFetch = f; }
async function redis(cmds) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error('no-store');
  const r = await redisFetch(url.replace(/\/$/, '') + '/pipeline', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds)
  });
  if (!r.ok) throw new Error('store ' + r.status);
  return (await r.json()).map(x => x.result);
}

function clientIp(req) { return String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown'; }
function send(res, status, body) { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(body)); }

module.exports = { config, maxPossible, dayKey, prevMonth, redis, setFetch, clientIp, send };
