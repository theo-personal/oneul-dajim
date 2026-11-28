/* 가짜 Upstash 저장소(메모리) — 시험 전용. require('./fake-redis')(lib)로 api/_lib의 fetch를 바꿔 끼움 */
module.exports = lib => {
  const db = {};
  const z = k => (db[k] = db[k] || {}), h = k => (db[k] = db[k] || {});
  lib.setFetch(async (url, opt) => {
    const out = JSON.parse(opt.body).map(([cmd, k, ...a]) => {
      switch (cmd) {
        case 'INCR': db[k] = (db[k] || 0) + 1; return { result: db[k] };
        case 'EXPIRE': return { result: 1 };
        case 'ZADD': { const [gt, sc, m] = a; const s = z(k); if (gt !== 'GT') throw new Error('GT 없음'); if (!(m in s) || Number(sc) > s[m]) s[m] = Number(sc); return { result: 1 }; }
        case 'HSET': h(k)[a[0]] = a[1]; return { result: 1 };
        case 'ZREVRANK': { const s = z(k); if (!(a[0] in s)) return { result: null }; return { result: Object.keys(s).sort((x, y) => s[y] - s[x]).indexOf(a[0]) }; }
        case 'ZSCORE': { const s = z(k); return { result: a[0] in s ? String(s[a[0]]) : null }; }
        case 'ZREVRANGE': { const s = z(k); return { result: Object.keys(s).sort((x, y) => s[y] - s[x]).slice(a[0], a[1] + 1).flatMap(m => [m, String(s[m])]) }; }
        case 'HGETALL': return { result: Object.entries(h(k)).flat() };
        default: throw new Error('모르는 명령 ' + cmd);
      }
    });
    return { ok: true, json: async () => out };
  });
  process.env.KV_REST_API_URL = 'https://fake'; process.env.KV_REST_API_TOKEN = 't';
  return db;
};
