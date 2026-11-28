/* =============================================================
 * 기록 저장, 닉네임, 리더보드 (기획서 5장)
 *
 * 지금은 이 기기(localStorage)에만 저장합니다.
 * 서버를 붙일 때는 Records.add / Records.board 안쪽만 바꾸면 됩니다
 * (SECRETS.LEADERBOARD_URL이 비어 있으면 지금처럼 기기 기록으로 동작해야 함).
 * ============================================================= */

/* localStorage 감싸기: 사생활 보호 모드 등에서 실패해도 게임은 계속 돌아가게 */
const Store = (() => {
  const PREFIX = 'dazim:';
  return {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(PREFIX + key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch (e) { /* 저장 못 해도 진행 */ }
    },
    remove(key) {
      try { localStorage.removeItem(PREFIX + key); } catch (e) { /* 무시 */ }
    }
  };
})();

const Records = (() => {
  const C = CONFIG;
  const DAY_MS = 24 * 60 * 60 * 1000;
  const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: C.TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

  /* ---------- 날짜 (한국 시간 기준) ---------- */
  function dayKey(ts) { return dayFmt.format(new Date(ts)); }          // "2026-11-14"
  function monthKey(ts) { return dayKey(ts).slice(0, 7); }              // "2026-11"
  function prevMonthKey(ts) {
    const [y, m] = monthKey(ts).split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 2, 1));
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
  }
  function lastDays(n, ts) {
    const out = [];
    for (let i = 0; i < n; i++) out.push(dayKey(ts - i * DAY_MS));
    return out;
  }

  /* ---------- 닉네임 (기획서 5-2) ---------- */
  function nick() { return Store.get('nick', null); }
  function nickText(n) { n = n || nick(); return n ? n.name + '#' + n.tag : ''; }
  function ensureNick() {
    const had = nick();
    if (had) return { nick: had, created: false };
    const N = C.NICKNAME;
    const prefix = N.autoPrefixes[Math.floor(Math.random() * N.autoPrefixes.length)];
    const tag = String(Math.floor(Math.random() * Math.pow(10, N.tagDigits))).padStart(N.tagDigits, '0');
    const made = { name: prefix + ' 마늘', tag };
    Store.set('nick', made);
    return { nick: made, created: true };
  }
  /* 문제가 있으면 안내 문구를, 괜찮으면 null을 돌려줌 */
  function checkNickName(name) {
    const N = C.NICKNAME;
    const len = [...name].length;
    if (len < N.minLength || len > N.maxLength) return N.minLength + '~' + N.maxLength + '자로 지어 주세요';
    if (name.includes('#')) return '#은 쓸 수 없어요';
    const lower = name.toLowerCase().replace(/\s/g, '');
    if (N.bannedWords.some(w => w && lower.includes(String(w).toLowerCase()))) return '쓸 수 없는 말이 들어 있어요';
    return null;
  }
  function setNickName(raw) {
    const name = String(raw || '').trim().replace(/\s+/g, ' ');
    const err = checkNickName(name);
    if (err) return err;
    const cur = ensureNick().nick;
    Store.set('nick', { name, tag: cur.tag });
    return null;
  }

  /* ---------- 판 기록 ---------- */
  function all() { return Store.get('records', []); }
  function add(rec) {
    const now = Date.now();
    const full = Object.assign({ id: now.toString(36) + Math.random().toString(36).slice(2, 6), at: now, day: dayKey(now), month: monthKey(now), menu: null }, rec);
    const list = all();
    list.push(full);
    Store.set('records', list);
    return full;
  }
  function update(id, patch) {
    const list = all();
    const r = list.find(x => x.id === id);
    if (r) { Object.assign(r, patch); Store.set('records', list); }
  }
  function clearAll() { Store.remove('records'); }

  /* ---------- 리더보드 (기획서 5-1) ----------
   * 기기 기록만 있을 때는 이 기기의 판 기록을 점수순으로 보여 줌.
   * 동점이면 먼저 기록한 판이 위. 0점은 올리지 않음. */
  /* 이론상 최고점 (기획서 3-5): config 값으로 계산.
   * 매번 크리티컬(tapValue탭)이 터지고 초당 maxTapsPerSecond번, 최대 콤보 배수일 때 */
  function maxPossible() {
    const K = C.CRITICAL, rate = C.ANTI_MACRO.maxTapsPerSecond;
    const topMult = Math.max(...C.COMBO.tiers.map(t => t.mult));
    return C.LEVELS.reduce((sum, lv) => {
      const hits = Math.ceil(lv.taps / K.tapValue);
      const speed = lv.taps / (hits / rate);
      return sum + speed * C.SCORE.perLevelBase * lv.level * topMult + hits * K.bonusPerLevel * lv.level;
    }, C.SCORE.allClearBonus);
  }

  function ranked(month) {
    const max = maxPossible();
    return all()
      .filter(r => r.month === month && (!C.LEADERBOARD.hideZeroScore || r.score > 0) && r.score <= max)
      .sort((a, b) => b.score - a.score || a.at - b.at);
  }
  /* 리더보드에 보여 줄 기록이 하나라도 있는지 (없으면 리더보드 버튼을 숨김, 기획서 5-1) */
  function hasBoard(ts) {
    return ranked(monthKey(ts)).length > 0 || ranked(prevMonthKey(ts)).length > 0;
  }
  function rankOf(rec) {
    const i = ranked(rec.month).findIndex(r => r.id === rec.id);
    return i < 0 ? null : i + 1;
  }
  function board(ts) {
    const list = ranked(monthKey(ts));
    const name = nickText();
    const row = (r, i) => ({ rank: i + 1, nick: name || '나', score: r.score, continued: !!r.continued });
    return {
      month: monthKey(ts),
      top: list.slice(0, C.LEADERBOARD.topN).map(row),
      me: list.length ? row(list[0], 0) : null,
      fame: ranked(prevMonthKey(ts)).slice(0, C.LEADERBOARD.hallOfFameCount).map(row)
    };
  }

  /* ---------- 최근 7일 ---------- */
  function recent(ts) {
    const days = lastDays(C.HISTORY.days, ts);
    const list = all();
    return days.map(d => ({ day: d, runs: list.filter(r => r.day === d).sort((a, b) => b.at - a.at) }));
  }

  return { dayKey, monthKey, nick, nickText, ensureNick, checkNickName, setNickName, add, update, clearAll, rankOf, board, recent, hasBoard, maxPossible };
})();

/* =============================================================
 * 서버 리더보드 (2026-11-28 — Vercel 함수 api/score·api/board + Upstash Redis)
 * 열쇠는 서버에만 있음. 서버에 못 닿으면(정적 서버·오프라인·시간 초과) null → 이 기기 기록으로 보여 줌.
 * 기기 표시(device): 이 브라우저에 한 번 만든 무작위 글자. 순위는 기기당 이번 달 최고 한 판.
 * ============================================================= */
const Remote = (() => {
  const C = CONFIG;
  function device() {
    let d = Store.get('device', null);
    if (!d) { d = (Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).replace(/[^a-z0-9]/g, '').slice(0, 20); Store.set('device', d); }
    return d;
  }
  async function call(path, opt) {
    const api = C.LEADERBOARD.api;
    if (!api || typeof fetch !== 'function') return null;
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl && setTimeout(() => ctl.abort(), C.LEADERBOARD.timeoutMs);
    try {
      const r = await fetch(api + path, Object.assign({ signal: ctl && ctl.signal, cache: 'no-store' }, opt));
      if (!r.ok) return null;
      return await r.json();
    } catch (e) { return null; } finally { clearTimeout(timer); }
  }
  /* 판 점수 올리기 → { month, rank, best } 또는 null */
  function submit(rec) {
    if (!(rec.score > 0)) return Promise.resolve(null);
    return call('/score', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ device: device(), nick: rec.nick, score: Math.round(rec.score), cleared: rec.level, continued: !!rec.continued }) });
  }
  /* 이번 달 순위 → { month, top, me, fame } 또는 null */
  function board() { return call('/board?device=' + device()); }
  return { submit, board, device };
})();
