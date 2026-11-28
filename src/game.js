/* =============================================================
 * 게임 상태: 레벨, 단계, 점수, 콤보, 타이머 (기획서 2~3장, v1.3)
 *
 * 여기서는 상태만 바꾸고, 화면은 View.xxx()에 맡깁니다.
 * 숫자는 모두 CONFIG에서 가져옵니다.
 *
 * phase 흐름
 *   home → mission → play → score → mission … → result
 *   (FAIL 없음: 시간 끝이면 다진 만큼 점수를 받고 다음 레벨 — 개인 사본 v1.4)
 *   화면을 벗어나면 paused → 돌아오면 3·2·1 후 이어서 (기획서 3-5)
 * ============================================================= */

const Game = (() => {
  const C = CONFIG;
  const LEVELS = C.LEVELS;
  const MS = 1000;

  const S = {
    phase: 'home',
    run: null,        // 지금 판
    lv: null,         // 지금 레벨
    record: null,     // 결과 화면에 띄운 판 기록
    menu: null,       // 결과 화면의 메뉴 { menu, group }
    timers: [],
    raf: 0,
    resumeTo: null,   // 'level' = 미션 팝업부터, 'play' = 하던 곳부터
    nickCreated: false,
    skip: null        // 안내 장면을 탭으로 넘길 때 할 일
  };

  /* ---------- 타이머 ---------- */
  function later(seconds, fn) { S.timers.push(setTimeout(fn, seconds * MS)); }
  function clearTimers() {
    S.skip = null;
    S.timers.forEach(clearTimeout);
    S.timers = [];
    cancelAnimationFrame(S.raf);
  }

  /* ---------- 하루 판 수 (기획서 2장, 3-5) ---------- */
  function playsUsed() {
    const p = Store.get('plays', null);
    return p && p.day === Records.dayKey(Date.now()) ? p.used : 0;
  }
  function plays() {
    const unlimited = noLimit();
    return { unlimited, total: C.DAILY_PLAYS, left: unlimited ? C.DAILY_PLAYS : Math.max(0, C.DAILY_PLAYS - playsUsed()) };
  }
  /* 하루 제한을 끄는 경우: 시연 모드, 또는 이 컴퓨터에서 시험할 때(로컬 주소) */
  function noLimit() {
    return !!C.DEMO.disableDailyLimit || (!!C.DEMO.localUnlimited && ['localhost', '127.0.0.1'].includes(location.hostname));
  }
  function usePlay() {
    if (noLimit()) return;
    Store.set('plays', { day: Records.dayKey(Date.now()), used: playsUsed() + 1 });
  }

  /* ---------- 화면 ---------- */
  function home() {
    clearTimers();
    S.phase = 'home'; S.run = null;
    View.overlay(null);
    View.show('home');
    View.renderHome({ plays: plays(), nick: Records.nickText(), hasBoard: Records.hasBoard(Date.now()) });
  }
  function showEnd() {
    clearTimers();
    S.phase = 'end';
    View.overlay(null);
    View.show('end');
    View.renderEnd({ plays: plays(), hasBoard: Records.hasBoard(Date.now()) });
  }

  /* ---------- 판 시작 ---------- */
  /* 비교 시험용: 주소 뒤 ?lv=3 이면 그 레벨부터 (CONFIG.DEMO.levelParam) */
  function startIndex() {
    if (!C.DEMO.levelParam) return 0;
    const n = parseInt(new URLSearchParams(location.search).get('lv'), 10);
    return n >= 1 && n <= LEVELS.length ? n - 1 : 0;
  }

  function start() {
    const p = plays();
    if (!p.unlimited && p.left <= 0) return showEnd();
    usePlay();
    S.run = {
      index: startIndex(),
      score: 0,
      levelScores: [],
      anger: C.ANGER.start,
      cleared: 0,
      combo: 0,             // 레벨이 바뀌어도 이어짐
      comboGap: 0,          // 마지막 탭 뒤로 플레이 중에 흐른 시간 (팝업 동안은 안 셈)
      crits: 0
    };
    S.record = null;
    S.menu = null;
    View.blurAll();
    View.show('play');
    View.renderCombo(comboView(false));
    // 먼저 「오늘 나를 화나게 한 것」을 고르고 시작 (개선 방향 ⑤)
    S.phase = 'pick';
    View.overlay('pick', { options: C.ANGER_TARGET.options, last: Store.get('angerTarget', null) });
  }

  /* 화나게 한 것 고르기: 보기 또는 직접 쓴 글자. 비었거나 너무 길면 null(다시 고르기) */
  function pickTarget(raw) {
    if (S.phase !== 'pick') return false;
    const t = String(raw || '').trim().replace(/\s+/g, ' ');
    if (!t || [...t].length > C.ANGER_TARGET.maxLength) return false;
    S.run.target = t;
    Store.set('angerTarget', t);
    View.overlay(null);
    startLevel();
    return true;
  }

  function level() { return LEVELS[S.run.index]; }

  /* ---------- 화 = 상대의 체력 (설계 5-3·9-1) ----------
   * 레벨 몫 = relief ÷ 전체 relief 합 × 100. 진행이 바뀔 때마다 그 레벨 시작 값에서 다진 비율만큼 깎음 */
  const RELIEF_TOTAL = LEVELS.reduce((sum, l) => sum + l.relief, 0);
  function angerShare(lv) { return lv.relief / RELIEF_TOTAL * C.ANGER.start; }
  function syncAnger() {
    const lv = level();
    const left = S.lv.angerFrom - angerShare(lv) * S.lv.taps / lv.taps;
    S.run.anger = Math.max(0, +left.toFixed(6));      // 몫을 나눠 더한 소수 오차로 0이 0.0000001이 되지 않게
    View.renderKo(S.run.anger, S.run.target);
  }

  /* ---------- 판마다 바뀌는 난이도 (CONFIG.VARY, 조사 문서 3장) ---------- */
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  function varyChart(lv) {
    const V = C.VARY;
    if (lv.mode === 'timing') { const ch = C.RHYTHM.charts[lv.chart]; return Object.assign({}, ch, { pattern: makePattern(ch.gen) }); }
    if (lv.mode === 'hold') {                            // 초록 구간을 통째로 옮기고 진한 초록 폭을 조금 바꿈
      const h = C.HOLD[lv.chart], H = V.hold, off = rand(-H.shift, H.shift);
      const c = (h.perfect[0] + h.perfect[1]) / 2 + off, half = Math.max(H.perfectMin, (h.perfect[1] - h.perfect[0]) * rand(...H.perfectScale)) / 2;
      const zone = [h.zone[0] + off, h.zone[1] + off];
      return Object.assign({}, h, { zone, perfect: [Math.max(zone[0], c - half), Math.min(zone[1], c + half)] });
    }
    if (lv.mode === 'alt') {
      const a = C.ALT[lv.chart], off = rand(-V.alt.shift, V.alt.shift);
      return Object.assign({}, a, { zone: [Math.max(V.alt.minLow, a.zone[0] + off), a.zone[1] + off] });
    }
    if (lv.mode === 'mash') {
      const m = C.MASH[lv.chart], k = rand(...V.mash.rushScale);
      return Object.assign({}, m, { rush: m.rush.map(r => Object.assign({}, r, { combo: Math.round(r.combo * k) })) });
    }
    if (lv.mode === 'aim') {
      const a = C.AIM[lv.chart], k = rand(...V.aim.speedScale), speed = {};
      Object.keys(a.speed).forEach(z => { speed[z] = a.speed[z] * k; });
      return Object.assign({}, a, { speed });
    }
    return null;
  }
  function varyMusic() { const V = C.VARY.music; return { lead: pick(V.leadShift), prog: pick(V.progShift) }; }

  /* 리듬 악보 생성 — 'x' 박자, '.' 쉼, 한 글자 = step초 */
  function makePattern(g) {
    if (g.type === 'rests') {                            // slots박 중 rests박을 쉼: 쉼 연속 금지, 처음 keep[0]박·마지막 keep[1]박은 항상 침
      const p = Array(g.slots).fill('x');
      let left = g.rests, guard = 0;
      while (left > 0 && guard++ < 1000) {
        const i = g.keep[0] + Math.floor(Math.random() * (g.slots - g.keep[0] - g.keep[1]));
        if (p[i] === '.' || p[i - 1] === '.' || p[i + 1] === '.') continue;
        p[i] = '.'; left--;
      }
      return p.join('');
    }
    // 'chunks': 셔플 가방(뽑은 조각은 가방이 빌 때까지 다시 안 나옴), 같은 조각 연속 금지, 어려운 조각 hardMax개까지
    let bag = [], prev = null, hard = 0;
    const out = [];
    while (out.length < g.bars) {
      if (!bag.length) bag = g.easy.concat(g.hard).sort(() => Math.random() - 0.5);
      const c = bag.pop();
      const isHard = g.hard.includes(c);
      if (c === prev || (isHard && hard >= g.hardMax)) continue;
      if (isHard) hard++;
      out.push(c); prev = c;
    }
    return out.join('') + g.end;
  }

  /* 미션 팝업 → 자동으로 플레이 시작 (기획서 3-5).
   * intro=false: 점수 장면에서 다음 도구를 이미 보여 줬으니 바로 시작 (개선 방향 ④) */
  function startLevel(intro = true) {
    clearTimers();
    S.lv = { taps: 0, stage: 0, elapsedBefore: 0, startedAt: 0, tapTimes: [], lastTapAt: 0, bestTier: 0, crits: 0,
             nextBeat: 0, holdUntil: 0, lastBeat: -1, chart: null, notes: [],   // 타이밍 레벨 전용
             holdStart: null,                                              // 길게 누르기 레벨: 누르기 시작한 시각
             alt: null,                                                    // 번갈아 치기 레벨 상태
             aim: null,                                                    // 조준 레벨 상태(조각 목록)
             angerFrom: S.run.anger };                                     // 이 레벨을 시작할 때 화(상대 체력)
    const lv = level();
    S.lv.chart = varyChart(lv);                          // 판마다 범위 안에서 바뀐 이 판 전용 설정 (CONFIG.VARY)
    S.lv.music = varyMusic();
    if (lv.mode === 'timing') {
      const ch = S.lv.chart;
      const lead = ch.countIn * ch.beat;                 // 카운트가 끝나는 순간 악보 시작
      [...ch.pattern].forEach((c, i) => { if (c === 'x') S.lv.notes.push(lead + i * ch.step); });
    }
    if (lv.mode === 'aim') {
      const ch = S.lv.chart, V = C.VARY.aim, w = (ch.area[2] - ch.area[0]) / ch.pieces;
      S.lv.aim = { pieces: [], nextId: 0, total: ch.pieces * (Math.pow(2, ch.size) - 1), frameAt: 0 };
      for (let i = 0; i < ch.pieces; i++)                // 고르게 퍼진 자리 ± 흔들림 → 구석에 몰리지 않음
        spawnPiece(ch.size, ch.area[0] + w * (i + 0.5) + rand(-V.jitter, V.jitter), ch.area[1] + (ch.area[3] - ch.area[1]) * rand(0.3, 0.7));
    }
    if (lv.mode === 'alt') S.lv.alt = { last: null, side: null, rate: 0, zone: 'slow', frameAt: 0, cueAt: 0 };
    View.renderLevel({ level: lv, chart: S.lv.chart, index: S.run.index, score: S.run.score, anger: S.run.anger, target: S.run.target });
    if (!intro) { View.overlay(null); beginPlay(); return; }
    S.phase = 'mission';
    View.overlay('mission', { level: lv, seconds: C.TIMING.missionPopupSeconds });
    scheduleBridge(lv, C.TIMING.missionPopupSeconds);
    wait(C.TIMING.missionPopupSeconds, () => { View.overlay(null); beginPlay(); });
  }

  /* 안내 장면 대기: 정한 시간이 지나거나, skipAfterSeconds 뒤 탭하면 바로 다음으로 */
  function wait(seconds, fn) {
    S.skip = { fn, after: performance.now() + C.TIMING.skipAfterSeconds * MS };
    later(seconds, () => { S.skip = null; fn(); });
  }
  function skipWait(at) {
    const sk = S.skip;
    if (!sk || (at || performance.now()) < sk.after) return;
    S.skip = null;
    clearTimers();
    sk.fn();
  }

  /* 3·2·1 (앱을 벗어났다 돌아왔을 때만) */
  function countdown(done) {
    S.phase = 'count';
    let n = C.TIMING.countdownFrom;
    const step = () => {
      if (n <= 0) { View.overlay(null); done(); return; }
      View.overlay('count', { n, note: '다시 시작!' });
      n -= 1;
      later(C.TIMING.countStepSeconds, step);
    };
    step();
  }

  function beginPlay() {
    S.phase = 'play';
    const now = performance.now();
    S.lv.startedAt = now;
    S.lv.lastTapAt = now - S.run.comboGap * MS; // 팝업 동안 멈춘 시간은 콤보 간격에 안 넣음
    View.stopGroove();                          // 안내 화면 소리(넘기기로 일찍 끝났을 때)를 끊고 레벨 음악으로
    scheduleMusic(true);
    loop();
  }

  /* 레벨 음악을 오디오 시계로 미리 예약 (지금 시각부터 제한시간까지). 일시정지·레벨 끝에 View.stopGroove()
   * 리듬 레벨: 카운트 박자에 딸깍, 그 뒤 악보 beat 격자에 음악 → 판정 박자와 같은 시계 (설계 5-7, 확정 5)
   * 마디 첫 칸 바탕음 + 16분 베이스, 남은 시간이 줄면 하이햇·경보음이 붙음 (config.js MUSIC) */
  const DRUM = { k: 'kick', s: 'snare', h: 'hat' };
  /* reset=true: 지금 시각부터 새로 시작(레벨 시작·일시정지 뒤·소리 켬). 그 뒤엔 매 화면마다 불러 ahead초 앞까지만 이어 예약 */
  function scheduleMusic(reset) {
    const lv = level(), M = C.MUSIC, song = M.levels[lv.key], ch = lv.mode === 'timing' ? S.lv.chart : null;   // 리듬 레벨만 악보 박자
    if (!song) return;
    const beat = ch ? ch.beat : 60 / song.bpm, step = beat / M.div, bar = 16;
    const t = elapsed(), lim = lv.timeLimit, ev = [], V = M.volume, T = M.tension, mv = S.lv.music;
    const from = ch ? ch.countIn * beat : 0;
    const add = (pos, voice, vol, freq, len) => { if (pos >= t) ev.push({ pos, voice, vol, freq, len }); };   // pos = 곡 안의 초
    if (reset) {
      S.lv.musicK = Math.max(0, Math.ceil((t - from) / step - 1e-9));
      if (ch) for (let i = 0; i < ch.countIn; i++) add(i * beat, 'click', C.RHYTHM.volume.click);
    }
    for (let k = S.lv.musicK; from + k * step <= Math.min(lim, t + M.ahead); k++) {
      S.lv.musicK = k + 1;
      const pos = from + k * step, p = pos / lim, i = k % bar;
      const shift = song.prog[(Math.floor(k / bar) + mv.prog) % song.prog.length], root = song.root * Math.pow(2, shift / 12);
      if (i === 0) add(pos, 'pad', V.pad, root, Math.min(bar * step, lim - pos));   // 마디 첫 칸: 바탕음이 그 마디 내내(일시정지 뒤엔 다음 마디부터 — 박자 격자 유지)
      const d = DRUM[song.drum[i]];
      if (d) add(pos, d, V[d]);
      if (p >= T.hatsAt) {
        if (d !== 'hat') add(pos, 'hat', V.hat);              // 막판: 하이햇 16분으로 촘촘하게
        if ((pos - step) / lim < T.hatsAt) add(pos, 'crash', V.crash);   // 막판에 들어서는 첫 칸 「촤아」
      }
      if (p >= T.alarmAt && k % M.div === 0) add(pos, 'alarm', V.alarm);
      const b = song.bass[i], l = song.lead[(i + mv.lead) % song.lead.length];
      if (b != null) add(pos, 'bass', V.bass, root * Math.pow(2, b / 12));
      if (l != null) add(pos, 'lead', V.lead, root * 2 * Math.pow(2, l / 12));
    }
    if (ev.length || reset) View.schedule(ev, { t, reset: !!reset });
  }

  /* 미션·점수 안내 화면 동안: 다음 레벨 근음으로 8분음표 베이스 + 차오르는 「쉬이익」 (음악이 끊기지 않게) */
  function scheduleBridge(lv, seconds) {
    const M = C.MUSIC, song = M.levels[lv.key];
    if (!song) return;
    const ch = lv.mode === 'timing' ? C.RHYTHM.charts[lv.chart] : null;
    const step = (ch ? ch.beat : 60 / song.bpm) / M.bridge.div, ev = [{ at: 0, voice: 'riser', vol: M.volume.riser, len: seconds }];
    for (let at = 0; at < seconds - step / 2; at += step) ev.push({ at, voice: 'bass', vol: M.volume.bass, freq: song.root });
    View.schedule(ev);
  }

  function elapsed() {
    const lv = S.lv;
    return lv.elapsedBefore + (S.phase === 'play' ? (performance.now() - lv.startedAt) / MS : 0);
  }

  /* ---------- 콤보 (기획서 3-3) ---------- */
  function tierIndex(combo) {
    let i = 0;
    C.COMBO.tiers.forEach((t, k) => { if (combo >= t.min) i = k; });
    return i;
  }
  function comboView(bumped, tierUp) {
    const combo = S.run ? S.run.combo : 0;
    const i = tierIndex(combo);
    const tier = C.COMBO.tiers[i];
    return { combo, mult: tier.mult, fx: tier.fx, bumped: !!bumped, tierUp: !!tierUp };
  }
  function breakCombo() {
    if (!S.run || S.run.combo === 0) return;
    S.run.combo = 0;
    View.renderCombo(comboView(false));
  }
  function freezeComboGap() {
    if (S.phase === 'play') S.run.comboGap = (performance.now() - S.lv.lastTapAt) / MS;
  }

  function loop() {
    if (S.phase !== 'play') return;
    const limit = level().timeLimit;
    const t = elapsed();
    const mode = level().mode;
    const timing = mode === 'timing';
    if ((timing || mode === 'hold' || mode === 'alt' || mode === 'aim') && S.lv.taps >= level().taps && performance.now() >= S.lv.holdUntil) { clear(true); return; }
    if (t >= limit) { View.renderTime(0, limit); clear(false); return; }
    View.renderTime(limit - t, limit);
    scheduleMusic(false);                       // 음악을 ahead초 앞까지 이어 예약
    if (timing) rhythmFrame(t);
    else if (mode === 'hold') holdFrame();
    else if (mode === 'alt') altFrame();
    else if (mode === 'aim') aimFrame();
    else if (S.run.combo > 0 && performance.now() - S.lv.lastTapAt > C.COMBO.gapSeconds * MS) breakCombo();
    S.raf = requestAnimationFrame(loop);
  }

  /* ---------- 다지기 ---------- */
  function tap(at, side, pos) {
    if (S.phase === 'mission' || S.phase === 'score' || S.phase === 'ko') { skipWait(at); return; }
    if (S.phase !== 'play') return;
    const lv = level();
    const run = S.run;
    const now = performance.now();
    if (elapsed() >= lv.timeLimit) { clear(false); return; }
    if (lv.mode === 'timing') { tapTiming(lv, at || now); return; }
    if (lv.mode === 'alt') { tapAlt(at || now, side); return; }
    if (lv.mode === 'aim') { tapAim(pos); return; }
    if (lv.mode === 'hold') { if (S.lv.holdStart === null && S.lv.taps < lv.taps) { S.lv.holdStart = at || now; View.holdStart(); } return; }

    // 매크로 방지: 최근 1초 동안 maxTapsPerSecond번을 넘으면 무시하고 콤보도 끊음 (기획서 3-5)
    S.lv.tapTimes = S.lv.tapTimes.filter(t => now - t < MS);
    if (S.lv.tapTimes.length >= C.ANTI_MACRO.maxTapsPerSecond) { breakCombo(); return; }
    S.lv.tapTimes.push(now);

    // 콤보: 탭 사이가 gapSeconds 이내면 이어짐
    const before = tierIndex(run.combo);
    run.combo = now - S.lv.lastTapAt <= C.COMBO.gapSeconds * MS ? run.combo + 1 : 1;
    S.lv.lastTapAt = now;
    const tier = tierIndex(run.combo);
    S.lv.bestTier = Math.max(S.lv.bestTier, tier);

    // 크리티컬: 확률로 터지고, 그 탭은 tapValue탭으로 인정
    const critical = Math.random() < C.CRITICAL.chance;
    if (critical) { S.lv.crits += 1; run.crits += 1; }
    // 연타 레벨(MASH): 입력 기기별 진행량 × 러시 배수 (개선 방향 7장, 테스트 의견 T1)
    let value = critical ? C.CRITICAL.tapValue : 1;
    let rushUp = false;
    if (lv.mode === 'mash') {
      const M = S.lv.chart;                                // 이 판 전용(러시 기준이 판마다 조금 다름)
      const input = pos ? (pos.touch ? 'touch' : 'mouse') : 'key';
      const rush = M.rush.filter(r => run.combo >= r.combo).pop();
      const prevRush = M.rush.filter(r => run.combo - 1 >= r.combo).pop();
      rushUp = !!rush && rush !== prevRush;
      value *= M.power[input] * (rush ? rush.mult : 1);
    }
    S.lv.hits = (S.lv.hits || 0) + 1;
    S.lv.taps = Math.min(lv.taps, S.lv.taps + value);

    const ratio = S.lv.taps / lv.taps;
    let stage = 0;
    C.GARLIC_STAGES.forEach((s, i) => { if (ratio >= s.at) stage = i; });
    const stageChanged = stage !== S.lv.stage;
    S.lv.stage = stage;

    View.renderTap({ level: lv, taps: S.lv.taps, hits: S.lv.hits, stage, stageChanged, critical, rushUp });
    syncAnger();
    View.renderCombo(comboView(true, tier > before));

    if (S.lv.taps >= lv.taps) clear(true);
  }

  /* ---------- 타이밍 레벨 (개선 방향 7장 — 리듬게임식, 악보는 CONFIG.RHYTHM.charts) ----------
   * S.lv.notes = 박자 시각 목록. 박자는 멈추지 않는다(맞는 순간 멈춤은 화면만).
   * nextBeat = 아직 판정하지 않은 첫 박자. 탭은 nextBeat와 그다음 박자 중 더 가까운 쪽으로
   * 판정 창(judge) 안에서만 판정하고, 창이 지나도록 안 친 박자는 「놓침」. */
  function noteTime(k) { const n = S.lv.notes[k]; return n === undefined ? Infinity : n; }

  /* 탭한 순간(이벤트 시각)의 레벨 경과 시간 */
  function timeAt(at) {
    const lv = S.lv;
    return lv.elapsedBefore + (at - lv.startedAt) / MS + C.RHYTHM.inputOffsetMs / MS;
  }

  function judgeBeat(lv, judge, dt, sideWord) {
    const R = C.RHYTHM;
    const run = S.run;
    const before = tierIndex(run.combo);
    run.combo = judge === 'perfect' || judge === 'good' ? run.combo + 1 : 0;
    const tier = tierIndex(run.combo);
    S.lv.bestTier = Math.max(S.lv.bestTier, tier);
    if (judge === 'perfect') { S.lv.crits += 1; run.crits += 1; }   // 점수는 크리티컬 보너스와 같게
    const hold = R.holdMs[judge] || 0;
    if (hold) S.lv.holdUntil = performance.now() + hold;

    S.lv.taps = Math.max(0, Math.min(lv.taps, S.lv.taps + (S.lv.chart.power[judge] || 0)));
    const ratio = S.lv.taps / lv.taps;
    let stage = S.lv.stage;                            // 헛손질로 진행이 깎여도 다진 그림은 되돌리지 않음
    C.GARLIC_STAGES.forEach((s, i) => { if (ratio >= s.at && i > stage) stage = i; });
    const stageChanged = stage !== S.lv.stage;
    S.lv.stage = stage;
    const side = sideWord !== undefined ? sideWord : judge === 'miss' || judge === 'good' ? (dt < 0 ? 'early' : 'late') : '';
    View.renderJudge({ level: lv, taps: S.lv.taps, stage, stageChanged, judge, side, hit: S.lv.chart.hit });
    syncAnger();
    View.renderCombo(comboView(judge === 'perfect' || judge === 'good', tier > before));
  }

  function tapTiming(lv, at) {
    const ch = S.lv.chart;
    if (S.lv.taps >= lv.taps) return;                  // 다 채운 뒤 탭은 무시
    const t = timeAt(at);
    let k = S.lv.nextBeat;
    // 다음 박자가 더 가까우면 그쪽으로 (빠른 패턴에서 앞 박자를 늦게 친 것으로 잘못 보지 않게)
    if (Math.abs(t - noteTime(k + 1)) < Math.abs(t - noteTime(k))) k += 1;
    const dt = t - noteTime(k);
    if (Math.abs(dt) > ch.judge) { judgeBeat(lv, 'empty', 0); return; }  // 박자 밖 탭 = 헛손질
    while (S.lv.nextBeat < k) { S.lv.nextBeat += 1; judgeBeat(lv, 'missed', 0); }  // 건너뛴 박자는 놓침
    S.lv.nextBeat = k + 1;
    S.lv.lastTapAt = at;
    const off = Math.abs(dt);
    judgeBeat(lv, off <= ch.perfect ? 'perfect' : off <= ch.good ? 'good' : 'miss', dt);
  }

  /* 매 프레임: 지나간 박자는 놓침 처리, 박자 안내 소리, 화면(고리·공이 / 음표 줄) */
  function rhythmFrame(t) {
    const R = C.RHYTHM;
    const ch = S.lv.chart;
    const lv = level();
    while (S.lv.taps < lv.taps && t > noteTime(S.lv.nextBeat) + ch.judge) {
      S.lv.nextBeat += 1;
      judgeBeat(lv, 'missed', 0);
    }
    const bi = Math.floor(t / ch.beat);                // 박자 맥박(화면): 카운트 박자면 숫자
    if (bi > S.lv.lastBeat) { S.lv.lastBeat = bi; View.beat(bi, ch.countIn); }
    const done = S.lv.taps >= lv.taps;

    if (ch.view === 'lane') {
      View.renderLane(S.lv.notes.map(n => (n - t) / ch.approachSeconds), S.lv.nextBeat, done);
      return;
    }
    // ring: 공이는 박자 직후 올라갔다가(pestleRise 구간) 가속하며 떨어져 다음 박자에 바닥
    const x = (t - ch.countIn * ch.beat) / ch.step;
    const u = x >= 0 ? x - Math.floor(x) : Math.max(R.pestleRise, 1 + x);
    let pestle = u < R.pestleRise
      ? 1 - (1 - Math.pow(1 - u / R.pestleRise, 2))
      : Math.pow((u - R.pestleRise) / (1 - R.pestleRise), 2);
    if (performance.now() < S.lv.holdUntil) pestle = 1;
    // 고리: 다음 박자까지 남은 시간이 한 박자 이내면 일정 속도로 줄어들어 박자 순간 1배
    const left = Math.max(0, Math.min(1, (noteTime(S.lv.nextBeat) - t) / ch.step));
    View.renderPestle(pestle, 1 + left * (R.ringScale - 1), done ? 0 : 1 - left);
  }

  /* ---------- 길게 누르기 레벨 (개선 방향 7장 — LV1 자동 믹서기, 규칙은 CONFIG.HOLD) ----------
   * 누르는 동안 게이지 g가 차고, 떼는 순간(release) g 위치로 판정. 끝까지 누르고 있으면 과열. */
  function holdGauge(at) { return S.lv.holdStart === null ? 0 : (at - S.lv.holdStart) / MS / S.lv.chart.fillSeconds; }

  function release(at) {
    if (S.phase !== 'play' || level().mode !== 'hold' || S.lv.holdStart === null) return;
    const ch = S.lv.chart;
    const g = holdGauge(at || performance.now());
    S.lv.holdStart = null;
    View.holdEnd();
    if (g >= ch.perfect[0] && g <= ch.perfect[1]) judgeBeat(level(), 'perfect', 0, '');
    else if (g >= ch.zone[0] && g <= ch.zone[1]) judgeBeat(level(), 'good', 0, '');
    else judgeBeat(level(), 'miss', 0, 'weak');
  }

  function holdFrame() {
    const g = holdGauge(performance.now());
    if (g >= 1) {                                       // 끝까지 누르고 있음 = 과열
      S.lv.holdStart = null;
      View.holdEnd();
      judgeBeat(level(), 'miss', 0, 'overheat');
    }
    View.renderHold(Math.min(1, g), S.lv.chart.motor);
  }

  /* ---------- 번갈아 치기 레벨 (개선 방향 7장 — LV2 수동 믹서기, 규칙은 CONFIG.ALT) ----------
   * side = 'L' / 'R'. 같은 쪽 연속은 무효. 빠르기 = 탭 간격으로 구한 초당 번수의 이동 평균.
   * 빠르기가 zone 안이면 매 프레임 진행이 오르고 콤보가 쌓임. */
  function addProgress(lv, units) {
    S.lv.taps = Math.max(0, Math.min(lv.taps, S.lv.taps + units));
    const ratio = S.lv.taps / lv.taps;
    let stage = S.lv.stage;
    C.GARLIC_STAGES.forEach((st, i) => { if (ratio >= st.at && i > stage) stage = i; });
    const stageChanged = stage !== S.lv.stage;
    S.lv.stage = stage;
    View.renderProgress({ level: lv, taps: S.lv.taps, stage, stageChanged });
    syncAnger();
  }

  function tapAlt(at, side) {
    const a = S.lv.alt, ch = S.lv.chart;
    if (!side || S.lv.taps >= level().taps) return;
    if (side === a.side) { breakCombo(); View.altCue('same'); return; }   // 같은 쪽 연속
    if (a.last !== null) {
      const inst = MS / Math.max(1, at - a.last);
      a.rate = a.rate ? a.rate * (1 - ch.smooth) + inst * ch.smooth : inst;
    }
    a.last = at;
    a.side = side;
    S.lv.lastTapAt = at;
    // 치고는 있는데 계속 느리면 가끔 「느려요」 (구간이 바뀔 때만 알려 주면 느린 사람은 아무 안내도 못 받음)
    if (a.zone === 'slow' && a.rate > 0 && at - a.cueAt > ch.slowCueSeconds * MS) { a.cueAt = at; View.altCue('slow'); }
    if (a.zone === 'ok') {
      const before = tierIndex(S.run.combo);
      S.run.combo += 1;
      const tier = tierIndex(S.run.combo);
      S.lv.bestTier = Math.max(S.lv.bestTier, tier);
      View.renderCombo(comboView(true, tier > before));
    }
    View.altTap(side, ch.hit);
  }

  function altFrame() {
    const a = S.lv.alt, ch = S.lv.chart, lv = level();
    const now = performance.now();
    const dt = a.frameAt ? (now - a.frameAt) / MS : 0;
    a.frameAt = now;
    let rate = 0;
    if (a.last !== null && (now - a.last) / MS < ch.stallSeconds) rate = Math.min(a.rate, MS / Math.max(1, now - a.last));
    else a.rate = 0;
    const zone = rate < ch.zone[0] ? 'slow' : rate > ch.zone[1] ? 'fast' : 'ok';
    if (zone !== a.zone) {
      if (zone === 'ok') View.holdStart(); else { View.holdEnd(); breakCombo(); }
      if (a.last !== null) View.altCue(zone === 'ok' ? 'inZone' : zone);
      a.zone = zone;
    }
    if (zone === 'ok' && S.lv.taps < lv.taps) addProgress(lv, dt * ch.gain);
    View.renderHold(Math.min(1, rate / ch.max), ch.motor);
  }

  /* ---------- 조준 레벨 (개선 방향 7장 — LV6 포크, 규칙은 CONFIG.AIM) ----------
   * pos = { x, y (무대 기준 0~1), touch }. 가장 가까운 조각이 명중 범위 안이면 찌름 → 쪼개지거나 사라짐. */
  function spawnPiece(size, x, y) {
    const ch = S.lv.chart, a = S.lv.aim;
    const ang = Math.random() * Math.PI * 2, sp = ch.speed[size];
    a.pieces.push({ id: a.nextId++, size, x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp });
  }

  function tapAim(pos) {
    const ch = S.lv.chart, a = S.lv.aim, lv = level();
    if (!pos || S.lv.taps >= lv.taps) return;
    let best = null, bestD = Infinity;
    a.pieces.forEach(p => {
      const d = Math.hypot(p.x - pos.x, p.y - pos.y) - ch.radius[p.size] - (pos.touch ? ch.touchSlop : 0);
      if (d <= 0 && d < bestD) { best = p; bestD = d; }
    });
    if (!best) { breakCombo(); View.aimStab(pos, false); return; }      // 헛찌름
    a.pieces = a.pieces.filter(p => p !== best);
    if (best.size > 1) { spawnPiece(best.size - 1, best.x, best.y); spawnPiece(best.size - 1, best.x, best.y); }
    const before = tierIndex(S.run.combo);
    S.run.combo += 1;
    const tier = tierIndex(S.run.combo);
    S.lv.bestTier = Math.max(S.lv.bestTier, tier);
    View.renderCombo(comboView(true, tier > before));
    View.aimStab({ x: best.x, y: best.y }, true, ch.hit);
    // 마지막 조각이면 정확히 다 채움(나눗셈 오차 방지)
    addProgress(lv, a.pieces.length ? lv.taps / a.total : lv.taps);
    View.renderPieces(a.pieces, ch.radius);
  }

  function aimFrame() {
    const ch = S.lv.chart, a = S.lv.aim, [x0, y0, x1, y1] = ch.area;
    const now = performance.now();
    const dt = a.frameAt ? Math.min(0.05, (now - a.frameAt) / MS) : 0;
    a.frameAt = now;
    a.pieces.forEach(p => {                              // 도마 영역 안에서 튕기며 굴러다님
      p.x += p.vx * dt; p.y += p.vy * dt;
      const r = ch.radius[p.size];
      if (p.x < x0 + r) { p.x = x0 + r; p.vx = Math.abs(p.vx); }
      if (p.x > x1 - r) { p.x = x1 - r; p.vx = -Math.abs(p.vx); }
      if (p.y < y0 + r) { p.y = y0 + r; p.vy = Math.abs(p.vy); }
      if (p.y > y1 - r) { p.y = y1 - r; p.vy = -Math.abs(p.vy); }
    });
    View.renderPieces(a.pieces, ch.radius);
  }

  /* ---------- 레벨 클리어 (기획서 3-1, 3-2) ---------- */
  /* done = 다 다짐(완주), false = 시간 끝 — FAIL 없이 다진 만큼 점수를 받고 다음 도구로 (개선 방향 ①) */
  function clear(done) {
    const lv = level();
    const t = Math.max(done ? elapsed() : lv.timeLimit, Number.EPSILON);
    freezeComboGap();
    S.phase = 'score';
    cancelAnimationFrame(S.raf);
    View.stopGroove();
    if (S.lv.holdStart !== null || S.lv.alt) { S.lv.holdStart = null; View.holdEnd(); }  // 누르던·돌리던 중 끝

    const speed = S.lv.taps / t;
    const mult = C.COMBO.tiers[S.lv.bestTier].mult;
    const critBonus = S.lv.crits * C.CRITICAL.bonusPerLevel * lv.level;
    const points = Math.round(speed * C.SCORE.perLevelBase * lv.level * mult + critBonus);
    const run = S.run;
    run.levelScores[run.index] = points;
    run.score += points;
    syncAnger();                                                           // 다진 만큼 화가 풀림(칠 때마다 이미 깎였고, 여기서 한 번 더 맞춤)
    if (done) run.cleared += 1;                                            // 완주한 레벨 수 (0~6)

    const last = run.index === LEVELS.length - 1;
    const bonus = last && run.cleared === LEVELS.length ? C.SCORE.allClearBonus : 0;
    run.score += bonus;

    View.renderScore(run.score);
    // 점수와 다음 도구 안내를 한 장면에 (개선 방향 ④)
    View.overlay('score', { level: lv, index: run.index, points, bonus, done, next: last ? null : LEVELS[run.index + 1], seconds: C.TIMING.scorePopupSeconds });
    if (!last) scheduleBridge(LEVELS[run.index + 1], C.TIMING.scorePopupSeconds);

    wait(C.TIMING.scorePopupSeconds, () => {
      if (last) { finish(); return; }
      run.index += 1;
      startLevel(false);
    });
  }

  /* ---------- 일시정지 (기획서 3-5 앱 이탈) ---------- */
  function pause() {
    if (S.phase === 'play') {
      View.stopGroove();
      if (S.lv.holdStart !== null) { S.lv.holdStart = null; View.holdEnd(); }  // 누르던 중이면 취소
      if (S.lv.alt) { Object.assign(S.lv.alt, { last: null, rate: 0, zone: 'slow', frameAt: 0 }); View.holdEnd(); }  // 돌리던 손잡이 멈춤
      if (S.lv.aim) S.lv.aim.frameAt = 0;                                  // 돌아왔을 때 조각이 순간이동하지 않게
      freezeComboGap();
      S.lv.elapsedBefore = elapsed();
      clearTimers();
      S.phase = 'paused';
      S.resumeTo = 'play';
    } else if (S.phase === 'count') {
      clearTimers();
      View.overlay(null);
      S.phase = 'paused';
    } else if (S.phase === 'mission') {
      View.stopGroove();
      clearTimers();
      View.overlay(null);
      S.phase = 'paused';
      S.resumeTo = 'level';
    } else if (S.phase === 'score') {
      // 점수 팝업 중에 나가면 다음 레벨은 돌아온 뒤 미션 팝업부터
      View.stopGroove();
      clearTimers();
      View.overlay(null);
      if (S.run.index === LEVELS.length - 1) { finish(); return; }
      S.run.index += 1;
      S.phase = 'paused';
      S.resumeTo = 'level';
    }
  }

  function resume() {
    if (S.phase !== 'paused' || document.hidden) return;
    if (S.resumeTo === 'level') startLevel();
    else { View.wakeAudio(); countdown(beginPlay); }   // 3·2·1 동안 오디오 장치가 먼저 깨어나게
  }

  /* 소리를 판 도중에 다시 켰을 때: 지금 레벨 음악을 지금 시각부터 다시 예약(박자 기준이 elapsed()라 같은 격자) */
  function soundOn() { if (S.phase === 'play') scheduleMusic(true); }

  function quit() {
    if (!S.run) return home();
    const wasPlaying = ['play', 'mission', 'count'].includes(S.phase);
    pause();
    if (window.confirm('그만하고 홈으로 갈까요?\n이번 판은 돌려받을 수 없어요.')) { home(); return; }
    if (wasPlaying) resume();
  }

  /* ---------- 결과 (기획서 2장, 4장, 6장) ---------- */
  function reliefPercent(run) {
    // 화가 조금이라도 남았으면 100%로 올리지 않음(버림, 최대 99) — K.O.가 아닌데 「100% 다짐」이 뜨던 것
    if (run.anger <= 0) return 100;
    return Math.min(99, Math.floor((C.ANGER.start - run.anger) / C.ANGER.start * 100));
  }

  /* 오늘의 저녁: 결과 화면이 열리면 바로 뽑음. 직전 판 메뉴는 뺌 (기획서 4장) */
  function pickMenu(levelReached) {
    const group = C.MENU_GROUPS.find(g => levelReached >= g.minLevel && levelReached <= g.maxLevel) || C.MENU_GROUPS[0];
    const lastMenu = Store.get('lastMenu', null);
    const pool = group.menus.filter(m => m.name !== lastMenu);
    const list = pool.length ? pool : group.menus;
    const menu = list[Math.floor(Math.random() * list.length)];
    Store.set('lastMenu', menu.name);
    return { group, menu };
  }

  function resultData() {
    const run = S.run, rec = S.record;
    const relief = reliefPercent(run);
    const metaText = '완주 ' + run.cleared + '/' + LEVELS.length + ' · 화 ' + relief + '% 해소';
    return {
      score: run.score, relief, metaText,
      target: run.target || '',
      targetLine: run.target ? (relief >= 100 ? C.ANGER_TARGET.resultLine : C.ANGER_TARGET.resultLinePartial.replace('{n}', relief)).replace('{target}', run.target) : '',
      allClear: run.cleared === LEVELS.length,
      crits: run.crits,
      nick: Records.nickText(),
      nickCreated: S.nickCreated,
      rank: Records.rankOf(rec),
      menu: S.menu.menu, menuGroup: S.menu.group.label,
      plays: plays(),
      hasBoard: Records.hasBoard(Date.now())
    };
  }

  /* 판 끝: 상대 체력이 0이면 「K.O.!」, 아니면 「○○% 다짐」 장면 → 결과 (설계 5-3) */
  function finish() {
    clearTimers();
    S.phase = 'ko';
    const run = S.run;
    View.overlay('ko', { done: run.anger <= 0, percent: reliefPercent(run), target: run.target });
    wait(C.TIMING.koSeconds, showResult);
  }

  function showResult() {
    clearTimers();
    View.overlay(null);
    S.phase = 'result';
    const run = S.run;
    const made = Records.ensureNick();
    S.nickCreated = made.created;
    S.menu = pickMenu(run.cleared);
    S.record = Records.add({
      nick: Records.nickText(made.nick),
      score: run.score,
      level: run.cleared,
      relief: reliefPercent(run),
      menu: S.menu.menu.name,
      target: run.target || ''
    });
    View.show('result');
    View.renderResult(resultData());
    const rec = S.record;                                   // 서버 순위에 올리고, 닿으면 결과 화면에 「이번 달 전체 N위」
    Remote.submit(rec).then(r => { if (r && r.rank && S.record === rec && S.phase === 'result') View.renderOnlineRank(r.rank, Records.nickText()); });
  }

  /* ---------- 결과 공유, 메뉴 카드 저장 ---------- */
  async function shareResult() {
    if (!S.record) return;
    const d = resultData();
    const res = await Share.share(Share.resultText({ score: d.score.toLocaleString('ko-KR'), relief: d.relief, menu: d.menu.name, level: S.run.cleared, target: d.target || '하루' }));
    if (res.method === 'copy') View.toast(C.SHARE.copiedToast);
  }

  async function saveImage() {
    if (!S.record) return;
    const d = resultData();
    const ok = await Share.saveImage({
      score: d.score, metaText: d.metaText, targetLine: d.targetLine, nick: d.nick,
      menu: d.menu.name, menuGroup: d.menuGroup, menuPs: d.menu.ps,
      menuArtSrc: await View.gfxSource(d.menu.image)
    });
    View.toast(ok ? '메뉴 카드를 저장했어요' : '이미지를 만들지 못했어요');
  }

  function retry() {
    const p = plays();
    if (!p.unlimited && p.left <= 0) return showEnd();
    start();
  }

  /* ---------- 리더보드, 기록, 닉네임 ---------- */
  /* 이 기기 기록을 먼저 보여 주고, 서버 순위가 오면 바꿔 그림(서버에 못 닿으면 이 기기 기록 그대로) */
  function openBoard() {
    const b = Records.board(Date.now());
    b.nick = Records.nickText();
    View.renderBoard(b);
    Remote.board().then(r => { if (r && r.top) View.renderBoard(Object.assign(r, { nick: Records.nickText(), online: true }), true); });
  }
  function openHistory() { View.renderHistory(Records.recent(Date.now())); }
  function clearHistory() {
    if (!window.confirm('이 기기에 저장된 기록을 모두 지울까요?\n최근 7일 기록과 내 최고 기록이 함께 지워져요.')) return;
    Records.clearAll();
    View.closeSheets();
    View.toast('기록을 지웠어요');
    if (S.phase === 'home') home();
  }
  function editNick() { View.openNick(Records.ensureNick().nick); }
  function saveNick(name) {
    const err = Records.setNickName(name);
    if (err) { View.nickError(err); return; }
    View.closeNick();
    View.toast('닉네임을 바꿨어요');
    if (S.phase === 'home') home();
    if (S.phase === 'result') View.renderResult(resultData());
    if (document.getElementById('board').classList.contains('open')) openBoard();
  }
  function resetPlays() {
    Store.remove('plays');
    View.toast('오늘 판 수를 다시 채웠어요');
    home();
  }

  function init() {
    View.init(api);
    home();
  }

  const api = {
    start, pickTarget, tap, release, quit, pause, resume, soundOn, shareResult, saveImage, retry, home,
    openBoard, openHistory, clearHistory, editNick, saveNick, resetPlays,
    get state() { return S; } // 개발자 도구에서 확인용
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return api;
})();
