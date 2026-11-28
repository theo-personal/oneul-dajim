/* GET /api/board?device=… — 이번 달 TOP N + 내 순위 + 지난달 1~3위(명예의 전당). 달은 서버의 한국 시간 */
const { config, dayKey, prevMonth, redis, send } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'GET') return send(res, 405, { error: 'GET만 받아요' });
  const C = config(), LB = C.LEADERBOARD;
  const device = String((req.query && req.query.device) || '');
  const month = dayKey(Date.now(), C.TIMEZONE).slice(0, 7), prev = prevMonth(month);
  try {
    const cmds = [['ZREVRANGE', 'board:' + month, 0, LB.topN - 1, 'WITHSCORES'], ['ZREVRANGE', 'board:' + prev, 0, LB.hallOfFameCount - 1, 'WITHSCORES']];
    if (/^[a-z0-9]{12,32}$/.test(device)) cmds.push(['ZREVRANK', 'board:' + month, device], ['ZSCORE', 'board:' + month, device]);
    const out = await redis(cmds);
    const ids = [...pairs(out[0]), ...pairs(out[1])].map(p => p.id);
    const [names, cont, prevNames, prevCont] = ids.length || out[2] != null
      ? await redis([['HGETALL', 'names:' + month], ['HGETALL', 'cont:' + month], ['HGETALL', 'names:' + prev], ['HGETALL', 'cont:' + prev]]).then(r => r.map(toObj))
      : [{}, {}, {}, {}];
    const row = (nm, ct) => (p, i) => ({ rank: i + 1, nick: nm[p.id] || '마늘', score: p.score, continued: !!ct[p.id], me: p.id === device });
    const top = pairs(out[0]).map(row(names, cont));
    const me = out[2] != null ? { rank: out[2] + 1, nick: names[device] || '마늘', score: Number(out[3]), continued: !!cont[device], me: true } : null;
    return send(res, 200, { month, top, me, fame: pairs(out[1]).map(row(prevNames, prevCont)) });
  } catch (e) {
    return send(res, e.message === 'no-store' ? 503 : 502, { error: '기록 서버에 닿지 못했어요' });
  }
};

function pairs(flat) { const o = []; for (let i = 0; i + 1 < (flat || []).length; i += 2) o.push({ id: flat[i], score: Number(flat[i + 1]) }); return o; }
function toObj(flat) { const o = {}; for (let i = 0; i + 1 < (flat || []).length; i += 2) o[flat[i]] = flat[i + 1]; return o; }
