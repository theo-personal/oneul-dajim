/* 한 판 자동 시험 — ego-browser로 실행 (게임은 이 파일을 불러오지 않음)
 * 직접 실행하지 말고 tests/smoke.sh로 실행한다. smoke.sh가 맨 앞에 `const OPTS = {...};`를 붙인다.
 * OPTS: { url, lv, motion: 'on'|'off', sound: 'on'|'off', lazy: bool }
 * 끝에 결과 JSON 한 줄을 찍고, 조건을 못 지키면 FAIL 줄을 찍고 실패 코드로 끝난다. */

const task = await taskSpace('oneul-dajim smoke', { profileId: 'Default' });
const page = (await task.pages())[0] ?? (await task.newPage());
let result, fails = [], homeMascot = false;
try {
  // 고친 파일을 매번 새로 받도록 브라우저 저장(캐시)을 끈다 — 안 끄면 옛 CSS로 시험해 거짓 통과
  await page.cdp('Network.enable');
  await page.cdp('Network.setCacheDisabled', { cacheDisabled: true });
  // 중간급 폰 흉내: CPU를 cpu배 느리게 (설계 9-4)
  // 기기 설정 「동작 줄이기」 흉내 (--motion=device)
  if (OPTS.motion === 'device') await page.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  if (OPTS.cpu > 1) await page.cdp('Emulation.setCPUThrottlingRate', { rate: OPTS.cpu });
  await page.goto(OPTS.url, { timeout: 20000 });
  // 판 수 제한·소리·흔들림 설정을 먼저 저장하고 다시 불러온다
  await page.evaluate(o => {
    localStorage.setItem('dazim:sound', JSON.stringify(o.sound !== 'off'));
    localStorage.setItem('dazim:motion', JSON.stringify(o.motion !== 'off'));   // device면 버튼은 켜 둔 채 기기 설정만
  }, OPTS);
  await page.goto(OPTS.url + (OPTS.lv ? '?lv=' + OPTS.lv : ''), { timeout: 20000 });
  await page.waitForFunction(() => typeof Game !== 'undefined' && Game.state.phase === 'home', undefined, { timeout: 10000 });

  // 작업 5: 홈 마스코트가 그림 파일로 보이는지(늦게 뜰 수 있어 최대 3초 기다림)
  homeMascot = await page.waitForFunction(() => { const i = document.querySelector('#s-home .hero .gfx img'); return !!i && /mascot-idle\.svg$/.test(i.src); }, undefined, { timeout: 3000 }).then(() => true, () => false);
  // 시작 버튼을 실제로 누름 — 브라우저가 「사용자 동작」으로 인정해야 오디오 장치가 깨어남(사파리 잠금 해제와 같은 조건)
  await page.click('#startBtn', { label: '시작하기 누르기' });
  await page.evaluate(o => {
    const T = window.__T = { done: false, errors: [], popupsShown: 0, panelSeen: '', levels: [], bigWords: 0, cleared: null, ko: null, angerEnd: null, motionAttr: null, lazyLevel: null, frames: 0, slowFrames: 0, lastFrame: 0, koMoves: 0, koLast: null, resultRelief: null, maxStains: 0, garlicImg: false, juice: 0, toolImg: {} };
    addEventListener('error', e => T.errors.push(String(e.message)));
    addEventListener('unhandledrejection', e => T.errors.push(String(e.reason)));
    const G = Game, S = Game.state;
    // 작업 6: 예약된 소리를 셈 — 오디오 노드의 start(when)을 감쌈
    Object.assign(T, { resultStarts: 0, notRunning: 0, pending: new Set(), starts: 0, sched: {}, koStarts: 0, gridAfter: 0, offGrid: 0, maxErr: 0, paused: false, afterResume: false });
    const st = AudioScheduledSourceNode.prototype.start;
    AudioScheduledSourceNode.prototype.start = function (when) {
      try {
        T.starts++;
        const ctx = this.context, w = when || 0;
        T.ctx = ctx;
        if (S.phase === 'play' && ctx.state !== 'running' && T.afterResume && w > ctx.currentTime + 0.05) T.notRunning++;   // 깨어나기 전에 미리 예약하면 박자가 밀림
        T.pending.add(this); this.addEventListener('ended', () => T.pending.delete(this));
        if (S.phase === 'ko') T.koStarts++;
        if (S.phase === 'result') T.resultStarts++;
        if (S.phase === 'play' && w > ctx.currentTime + 0.05) {
          const key = CONFIG.LEVELS[S.run.index].key;
          T.sched[key] = (T.sched[key] || 0) + 1;
          if (T.afterResume && CONFIG.LEVELS[S.run.index].mode === 'timing') {     // 일시정지 뒤 다시 예약된 소리가 음악 칸 격자 위에 있는가
            const lat = ctx.outputLatency || ctx.baseLatency || 0;
            const gt = S.lv.elapsedBefore + (performance.now() - S.lv.startedAt) / 1000 + (w - ctx.currentTime) + lat;
            const half = S.lv.chart.beat / CONFIG.MUSIC.div, r = ((gt % half) + half) % half, err = Math.min(r, half - r);   // 음악 한 칸(16분음표) 격자
            T.gridAfter++; if (err > 0.005) T.offGrid++; T.maxErr = Math.max(T.maxErr, err);
          }
        }
      } catch (e) { T.errors.push('audio spy: ' + e.message); }
      return st.apply(this, arguments);
    };
    T.apiCalls = 0;   // 순위 서버 올리기 시도 수 — fetch를 감싸 셈
    const realFetch = window.fetch;
    window.fetch = function (u) { if (/\/api\/score/.test(String(u))) T.apiCalls++; return realFetch.apply(this, arguments); };
    let lastTap = 0, side = 'L', lvIndex = -1, lastNote = -1, lastBigWordCount = 0;
    if (S.phase === 'home') G.start();   // 보통은 아래에서 시작 버튼을 실제로 눌러 이미 시작됨
    function frame() {
      const now = performance.now();
      if (S.phase === 'play') { T.frames++; if (T.lastFrame && now - T.lastFrame > 50) T.slowFrames++; }
      T.lastFrame = now;
      try {
        const ph = S.phase;
        // 팝업이 실제로 보이는 순간을 셈(미션·점수)
        const panel = document.getElementById('overlay').dataset.panel || '';
        if (panel !== T.panelSeen) {
          T.panelSeen = panel;
          const id = { intro: 'pIntro', clear: 'pClear' }[panel];
          if (id && getComputedStyle(document.getElementById(id)).display !== 'none') T.popupsShown++;
        }
        if (panel === 'ko' && T.ko === null) { const k = document.getElementById('pKo'); T.ko = !!k && getComputedStyle(k).display !== 'none' ? k.dataset.done === 'true' : 'hidden'; }
        if (ph === 'play') {
          T.maxStains = Math.max(T.maxStains, document.querySelectorAll('.stain').length);
          T.juice = Math.max(T.juice, document.querySelectorAll('.juice').length);
          const gi = document.querySelector('#target img');
          if (gi && /garlic-stage\d\.svg$/.test(gi.src)) T.garlicImg = true;
          const ti = document.querySelector('#stage .layer.tool img'), bi = document.querySelector('#stage .layer.base img');
          const key = CONFIG.LEVELS[S.run.index].key;
          if (ti && /tool-[a-z-]+\.svg$/.test(ti.src) && bi) T.toolImg[key] = true;
        }
        T.maxBurst = Math.max(T.maxBurst || 0, parseFloat(document.getElementById('s-play').style.getPropertyValue('--burst')) || 0);
        const kb = document.getElementById('koBar');
        if (kb && ph === 'play') { const v = kb.style.getPropertyValue('--p'); if (T.koLast !== null && v !== T.koLast) T.koMoves++; T.koLast = v; }
        T.bigWords += document.querySelectorAll('.big-word').length > lastBigWordCount ? 1 : 0;
        lastBigWordCount = document.querySelectorAll('.big-word').length;
        if (ph === 'pick') G.pickTarget('상사');
        else if (ph === 'mission' || ph === 'score') { if (now - lastTap > 700) { lastTap = now; G.tap(now); } }
        else if (ph === 'result' || ph === 'end') {
          T.crits = S.run.crits; T.cleared = S.run.cleared; T.angerEnd = S.run.anger; T.resultRelief = S.record ? S.record.relief : null; T.motionAttr = document.getElementById('app').dataset.motion || null;
          if (ph === 'result' && !('resultMascot' in T)) {
            T.resultMascot = null;
            // 결과 카드 저장: 내려받기 클릭만 막고, 끝난 뒤 알림 문구로 판정
            T.cardToast = null;
            const click = HTMLAnchorElement.prototype.click, toast = View.toast;
            HTMLAnchorElement.prototype.click = function () { if (!this.download) return click.call(this); };
            View.toast = m => { T.cardToast = m; toast(m); };
            G.saveImage().catch(e => T.errors.push('card: ' + e.message)).finally(() => {
              HTMLAnchorElement.prototype.click = click; View.toast = toast;
              // 그림은 비동기로 늦게 뜰 수 있어 카드 저장이 끝난 뒤 확인
              const mi = document.querySelector('#s-result .chef .gfx img');
              T.resultMascot = !!mi && /mascot-happy\.svg$/.test(mi.src); T.done = true;
            });
            return;
          }
          if (ph === 'end') T.done = true;
          if (T.done) return;
        } else if (ph === 'play') {
          const L = S.lv, lv = CONFIG.LEVELS[S.run.index];
          if (S.run.index !== lvIndex) {
            lvIndex = S.run.index; lastNote = -1;
            const cs = getComputedStyle(document.getElementById('s-play'));
            T.levels.push({ key: lv.key, bg1: cs.getPropertyValue('--bg1').trim(), stainsAtStart: document.querySelectorAll('.stain').length });
          }
          T.levels[T.levels.length - 1].taps = L.taps + '/' + lv.taps;
          if (o.pause && lv.mode === 'timing' && !T.paused && L.elapsedBefore + (now - L.startedAt) / 1000 > 2) {   // 앱 이탈 흉내
            T.paused = true; G.pause(); if (T.ctx) T.ctx.suspend(); setTimeout(() => { T.afterResume = true; G.resume(); }, 300);
            requestAnimationFrame(frame); return;
          }
          if (o.mute && lv.mode === 'timing' && !T.muted && L.elapsedBefore + (now - L.startedAt) / 1000 > 2) {   // 판 도중 소리 끄기 → 다시 켜기
            T.muted = true; document.getElementById('soundBtn').click();
            setTimeout(() => { T.pendingAfterMute = T.pending.size; T.schedBeforeUnmute = T.sched[lv.key] || 0; document.getElementById('soundBtn').click();
              setTimeout(() => { T.musicAfterUnmute = (T.sched[lv.key] || 0) - T.schedBeforeUnmute; }, 200); }, 200);
          }
          // 마지막 레벨을 0.03칸 남긴 채 손 뗌 — 손잡이 레벨처럼 진행이 소수로 남는 판(남은 화가 0.5 미만이면 반올림으로 「100%」가 되던 결함)
          if (o.nearly && S.run.index === CONFIG.LEVELS.length - 1 && (T.nudged || L.taps >= lv.taps - 3)) {
            if (!T.nudged) { T.nudged = true; L.taps = lv.taps - 0.03; }
            requestAnimationFrame(frame); return;
          }
          const lazy = o.lazy && S.run.index === CONFIG.LEVELS.length - 1 && L.taps >= lv.taps / 2;
          if (lazy) T.lazyLevel = lv.key;
          if (!lazy) {
            const t = L.elapsedBefore + (now - L.startedAt) / 1000;
            if (lv.mode === 'timing') {
              const k = L.nextBeat, n = L.notes[k];
              // 박자 시각을 지난 첫 화면에서 친다(±12ms 화면 한 장만 기다리면 끊긴 화면 하나에 박자를 통째로 놓침)
              if (n !== undefined && k !== lastNote && t >= n - 0.004) { lastNote = k; G.tap(now); }
            } else if (lv.mode === 'hold') {
              if (L.holdStart === null) { if (now - lastTap > 120) { lastTap = now; G.tap(now); } }
              else if ((now - L.holdStart) / 1000 / L.chart.fillSeconds >= (L.chart.perfect[0] + L.chart.perfect[1]) / 2) G.release(now);   // 이 판의 진한 초록 한가운데서 뗌
            } else if (lv.mode === 'alt') {
              if (now - lastTap > 200) { lastTap = now; side = side === 'L' ? 'R' : 'L'; G.tap(now, side); }
            } else if (lv.mode === 'aim') {
              const p = L.aim.pieces[0];
              if (p && now - lastTap > 150) { lastTap = now; G.tap(now, null, { x: p.x, y: p.y, touch: false }); }
            } else if (now - lastTap > 1000 / (CONFIG.ANTI_MACRO.maxTapsPerSecond - 3)) { lastTap = now; G.tap(now); }
          }
        }
      } catch (e) { T.errors.push('bot: ' + e.message); }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }, OPTS);

  await page.waitForFunction(() => window.__T && window.__T.done, undefined, { timeout: 150000 });
  result = await page.evaluate(() => {
    const T = window.__T;
    const res = performance.getEntriesByType('resource');
    const apiCalls = T.apiCalls;   // 순위 서버에 올리기를 시도했는가(정적 시험 서버엔 /api가 없어 실패가 정상 → 실패 요청에서 뺌)
    const failed = res.filter(e => e.responseStatus >= 400 && !/\/api\//.test(e.name)).map(e => e.name.replace(location.origin + '/', ''));
    const imgFails = failed.filter(n => /\.(svg|webp|png)$/.test(n)).length;
    const soundReq = performance.getEntriesByType('resource').filter(e => /assets\/sounds\//.test(e.name)).length;
    return { apiCalls, resultStarts: T.resultStarts, notRunning: T.notRunning, pendingAfterMute: T.pendingAfterMute, musicAfterUnmute: T.musicAfterUnmute, maxBurst: T.maxBurst, soundReq, starts: T.starts, sched: T.sched, koStarts: T.koStarts, gridAfter: T.gridAfter, offGrid: T.offGrid, maxErr: Math.round(T.maxErr * 1e4) / 10, afterResume: T.afterResume, resultMascot: T.resultMascot, cardToast: T.cardToast, crits: T.crits, toolImg: Object.keys(T.toolImg), imgFails, maxStains: T.maxStains, garlicImg: T.garlicImg, juice: T.juice, cleared: T.cleared, angerEnd: Math.round(T.angerEnd * 1e6) / 1e6, popupsShown: T.popupsShown, pageErrors: T.errors.length, errors: T.errors.slice(0, 5),
             failedRequests: failed.length, failedSample: failed.slice(0, 5), levels: T.levels, bigWords: T.bigWords, motionAttr: T.motionAttr, lazyLevel: T.lazyLevel, frames: T.frames, slowFrames: T.slowFrames, ko: T.ko, koMoves: T.koMoves, resultRelief: T.resultRelief };
  });
} catch (e) {
  fails.push('실행 오류: ' + e.message);
}
await task.finish({ keep: [] });

const CONFIG_KEYS = ['auto-mixer', 'hand-mixer', 'mortar', 'knife', 'fist', 'fork'];
/* ---------- 조건 (작업이 진행되며 늘어남) ---------- */
if (result) {
  // --motion=device: 시험 브라우저 창은 움직이는 것이 없으면 화면 그리기를 초당 1번으로 줄여(빈 페이지에서도 1초 끊김, 2026-11-28)
  // 동작 줄이기로 CSS 애니메이션이 멈추면 봇이 박자를 못 맞춘다 → 완주·K.O.는 판정하지 않고 번쩍임 세기·오류·실패 요청만 본다
  const full = !OPTS.lv && !OPTS.lazy && !OPTS.nearly && OPTS.motion !== 'device';
  if (full && result.cleared !== 6) fails.push('완주 ' + result.cleared + '/6');
  if (result.pageErrors !== 0) fails.push('페이지 오류 ' + result.pageErrors);
  if (full && result.popupsShown < 6) fails.push('팝업 표시 ' + result.popupsShown + '회(6회 이상이어야 함)');
  // 작업 1: 레벨마다 다른 배경색, 큰 의성어, 흔들림 끄기
  if (full) {
    const bgs = result.levels.map(l => l.bg1);
    if (bgs.some(b => !b) || new Set(bgs).size !== bgs.length) fails.push('레벨별 배경색이 비었거나 겹침 ' + JSON.stringify(bgs));
    if (result.bigWords < 1) fails.push('큰 의성어가 한 번도 안 보임');
  }
  // 작업 2: K.O. 막대 — 칠 때마다 깎이고, 다 다지면 정확히 0 + K.O.!, 덜 다지면 K.O. 없음
  if (result.koMoves < 6) fails.push('플레이 중 K.O. 막대 움직임 ' + result.koMoves + '회');
  if (full && (result.angerEnd !== 0 || result.ko !== true)) fails.push('완주했는데 화 ' + result.angerEnd + ' · K.O. ' + result.ko);
  if (OPTS.lazy && !OPTS.lv && (result.ko !== false || !(result.angerEnd > 0))) fails.push('덜 다졌는데 K.O. ' + result.ko + ' · 화 ' + result.angerEnd);
  if (result.resultRelief !== (result.angerEnd > 0 ? Math.min(99, Math.floor(100 - result.angerEnd)) : 100)) fails.push('결과 % ' + result.resultRelief + ' ≠ 100−화 ' + result.angerEnd);
  // 작업 3: 있는 그림만 찾기(그림 실패 요청 0) · 마늘 그림 파일 · 즙·얼룩(다음 레벨에서 지워짐)
  if (result.imgFails !== 0) fails.push('그림 요청 실패 ' + result.imgFails + '건');
  if (!result.garlicImg) fails.push('마늘이 그림 파일로 안 보임');
  if (result.juice < 1) fails.push('즙 방울이 안 보임');
  if (result.maxStains < 1) fails.push('즙 얼룩이 안 쌓임');
  if (result.levels.slice(1).some(l => l.stainsAtStart !== 0)) fails.push('다음 레벨 시작에 얼룩이 남음 ' + JSON.stringify(result.levels.map(l => l.stainsAtStart)));
  // 작업 4: 레벨마다 도구 그림 파일(뒤판 포함)이 보임 — 글자·임시 그림 대체 아님
  const want = OPTS.lv ? [CONFIG_KEYS[OPTS.lv - 1]] : CONFIG_KEYS;
  const noTool = want.filter(k => !result.toolImg.includes(k));
  if (noTool.length) fails.push('도구 그림 파일이 안 보이는 레벨 ' + noTool.join(','));
  // 작업 5: 홈·결과 마스코트 그림 파일, 결과 카드 저장이 오류 없이 끝남
  if (!homeMascot) fails.push('홈 마스코트가 그림 파일로 안 보임');
  if (result.resultMascot !== true) fails.push('결과 마스코트가 그림 파일로 안 보임 ' + result.resultMascot);
  if (result.cardToast !== '메뉴 카드를 저장했어요') fails.push('결과 카드 저장 ' + result.cardToast);
  // 작업 6: 소리 — 레벨마다 음악 예약, 소리 끔이면 0, 효과음 파일 요청 0, K.O. 소리, 일시정지 뒤 박자 격자 ±5ms
  if (result.soundReq !== 0) fails.push('효과음 파일 요청 ' + result.soundReq + '건');
  if (OPTS.sound === 'off') { if (result.starts !== 0) fails.push('소리 끔인데 소리 ' + result.starts + '번'); }
  else {
    const noMusic = want.filter(k => !(result.sched[k] > 0));
    if (noMusic.length) fails.push('음악 예약이 없는 레벨 ' + noMusic.join(','));
    if (full && !(result.koStarts > 0)) fails.push('K.O. 소리 없음');
    if (!(result.resultStarts > 0)) fails.push('결과 화면 소리 없음');
    if (OPTS.nearly && !(result.koStarts > 0)) fails.push('다 못 다진 판 끝 소리 없음');
  }
  if (OPTS.pause && result.notRunning !== 0) fails.push('오디오가 깨어나기 전에 예약한 소리 ' + result.notRunning + '개(박자 밀림)');
  if (OPTS.mute && result.pendingAfterMute !== 0) fails.push('소리를 껐는데 남은 소리 ' + result.pendingAfterMute + '개');
  if (OPTS.mute && !(result.musicAfterUnmute > 0)) fails.push('소리를 다시 켰는데 음악 없음 ' + result.musicAfterUnmute);
  if (OPTS.nearly && !(result.angerEnd > 0 && result.resultRelief < 100 && result.ko === false)) fails.push('거의 다 다진 판: 화 ' + result.angerEnd + ' · 결과 ' + result.resultRelief + '% · K.O. ' + result.ko);
  if (OPTS.pause && (!result.afterResume || !(result.gridAfter > 0) || result.offGrid !== 0)) fails.push('일시정지 뒤 박자 어긋남 ' + result.offGrid + '/' + result.gridAfter + ' (최대 ' + result.maxErr + 'ms)');
  // 작업 7: 실패 요청 0(그림·소리·글꼴 모두), 동작 줄이기(버튼·기기 설정)면 번쩍임 세기가 상한 이하
  if (OPTS.sound !== 'off' && full && !(result.apiCalls > 0)) fails.push('순위 서버에 점수를 올리지 않음');
  if (result.failedRequests !== 0) fails.push('실패 요청 ' + result.failedRequests + '건 ' + JSON.stringify(result.failedSample));
  if (OPTS.motion !== 'on' && result.maxBurst > 0.25 + 1e-9) fails.push('동작 줄이기인데 번쩍임 세기 ' + result.maxBurst);
  if (OPTS.motion === 'on' && !(result.maxBurst > 0.25)) fails.push('번쩍임이 약함 ' + result.maxBurst);
  if (OPTS.motion === 'off' && result.motionAttr !== 'reduced') fails.push('흔들림 끄기 표시 없음(#app[data-motion])');
}
if (result) result.homeMascot = homeMascot;
console.log(JSON.stringify(result));
if (fails.length) { console.log('FAIL ' + fails.join(' / ')); process.exitCode = 1; }
else console.log('PASS');
