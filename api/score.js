/* POST /api/score — 판 점수 올리기. 보내는 서류: { device, nick, score, cleared, continued }
 * 서버가 거르는 것: 이론상 최고점 초과·정수 아님, 기기·IP당 너무 잦은 등록, 금지어·길이 어긋난 닉네임.
 * 순위는 한 기기당 이번 달 최고 점수 하나 (ZADD GT). 숫자는 src/config.js LEADERBOARD.server */
const { config, maxPossible, dayKey, redis, clientIp, send } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST만 받아요' });
  const C = config(), L = C.LEADERBOARD.server, N = C.NICKNAME;
  const b = typeof req.body === 'string' ? safeJson(req.body) : (req.body || {});
  const device = String(b.device || '');
  const score = Number(b.score), cleared = Number(b.cleared);
  if (!/^[a-z0-9]{12,32}$/.test(device)) return send(res, 400, { error: '기기 표시가 이상해요' });
  if (!Number.isInteger(score) || score < 1 || score > maxPossible(C)) return send(res, 400, { error: '점수가 이상해요' });
  if (!Number.isInteger(cleared) || cleared < 0 || cleared > C.LEVELS.length) return send(res, 400, { error: '완주 수가 이상해요' });
  const nick = String(b.nick || '');
  const m = nick.match(/^(.+)#(\d+)$/);
  const name = m ? m[1] : '';
  const lower = name.toLowerCase().replace(/\s/g, '');
  const maxLen = Math.max(N.maxLength, ...N.autoPrefixes.map(p => [...(p + ' 마늘')].length));   // 자동 닉네임(「앞말 마늘」)은 직접 짓는 길이보다 길 수 있음
  if (!m || m[2].length !== N.tagDigits || [...name].length < N.minLength || [...name].length > maxLen
      || N.bannedWords.some(w => w && lower.includes(String(w).toLowerCase()))) return send(res, 400, { error: '닉네임이 이상해요' });

  const now = Date.now(), day = dayKey(now, C.TIMEZONE), month = day.slice(0, 7);
  const ipKey = 'rl:ip:' + clientIp(req), devKey = 'rl:dev:' + device + ':' + day;
  try {
    const [ipCount, , devCount] = await redis([['INCR', ipKey], ['EXPIRE', ipKey, L.ipWindowSeconds, 'NX'], ['INCR', devKey], ['EXPIRE', devKey, 86400, 'NX']]);
    if (ipCount > L.ipMaxPerWindow || devCount > L.deviceMaxPerDay) return send(res, 429, { error: '잠시 뒤에 다시 올려 주세요' });
    const board = 'board:' + month, names = 'names:' + month, cont = 'cont:' + month, keep = L.keepDays * 86400;
    const cmds = [['ZADD', board, 'GT', score, device], ['HSET', names, device, nick], ['EXPIRE', board, keep], ['EXPIRE', names, keep], ['EXPIRE', cont, keep],
                  ['ZREVRANK', board, device], ['ZSCORE', board, device]];
    if (b.continued) cmds.unshift(['HSET', cont, device, '1']);
    const out = await redis(cmds);
    const rank = out[out.length - 2], best = Number(out[out.length - 1]);
    return send(res, 200, { month, rank: rank == null ? null : rank + 1, best });
  } catch (e) {
    return send(res, e.message === 'no-store' ? 503 : 502, { error: '기록 서버에 닿지 못했어요' });
  }
};

function safeJson(s) { try { return JSON.parse(s); } catch (e) { return {}; } }
