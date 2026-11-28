/* =============================================================
 * 화면 반영 (상태 → DOM), 그래픽 불러오기, 입력, 효과음
 *
 * game.js가 View.xxx()를 불러서 화면을 바꿉니다.
 * 보이는 모습은 style.css의 클래스와 src/assets/images/ 그래픽이 정합니다.
 * ============================================================= */

const View = (() => {
  const C = CONFIG;
  const $ = id => document.getElementById(id);
  let G = null;           // Game
  let toastTimer = 0;

  /* ---------- 그래픽 ----------
   * 1) src/assets/images/<이름>.svg|webp|png 가 있으면 그 파일
   * 2) 없으면 index.html 안의 임시 그래픽(<symbol>)
   * 3) 그것도 없으면 이름 글자 */
  const SPRITES = {
    'tool-auto-mixer-back': 'sym-blend-back', 'tool-auto-mixer-front': 'sym-blend-front', 'tool-auto-mixer': 'sym-blend-lid',
    'tool-hand-mixer-back': 'sym-chop-back',  'tool-hand-mixer-front': 'sym-chop-front',  'tool-hand-mixer': 'sym-chop-lid',
    'tool-mortar-back': 'sym-mortar-back',    'tool-mortar-front': 'sym-mortar-front',    'tool-mortar': 'sym-pestle',
    'tool-knife-back': 'sym-board', 'tool-knife': 'sym-knife',
    'tool-fist-back': 'sym-board',  'tool-fist': 'sym-fist',
    'tool-fork-back': 'sym-board',  'tool-fork': 'sym-fork'
  };
  const found = {};       // 이름 → 파일 주소(있음) | false(없음)
  const probing = {};     // 이름 → Promise

  function spriteId(name) {
    if (SPRITES[name]) return SPRITES[name];
    if (/^mascot-/.test(name)) return 'sym-mascot';
    const g = name.match(/^garlic-stage(\d+)$/);
    if (g) return 'sym-g' + g[1];
    if (/^menu-/.test(name)) return 'sym-' + name;
    return null;
  }

  function probe(name) {
    if (name in found) return Promise.resolve(found[name]);
    if (probing[name]) return probing[name];
    const file = C.ASSETS.aliases[name] || name;
    if (!C.ASSETS.available.includes(file)) { found[name] = false; return Promise.resolve(false); }  // 없는 파일은 요청하지 않음
    const exts = C.ASSETS.extensions.slice();
    probing[name] = new Promise(resolve => {
      const next = () => {
        if (!exts.length) { found[name] = false; return resolve(false); }
        const src = C.ASSETS.imageDir + file + '.' + exts.shift();
        const img = new Image();
        img.onload = () => { found[name] = src; resolve(src); };
        img.onerror = next;
        img.src = src;
      };
      next();
    });
    return probing[name];
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function paint(el, name, label) {
    if (found[name]) { el.innerHTML = '<img src="' + esc(found[name]) + '" alt="" draggable="false">'; return; }
    const sym = spriteId(name);
    if (sym && document.getElementById(sym)) { el.innerHTML = '<svg aria-hidden="true"><use href="#' + sym + '"/></svg>'; return; }
    el.innerHTML = label && C.ASSETS.fallbackToText ? '<span class="gfx-text">' + esc(label) + '</span>' : '';
  }

  /* el 칸에 name 그래픽을 넣음. label은 그래픽이 하나도 없을 때 띄울 이름 */
  function setGfx(el, name, label) {
    if (!el) return;
    if (!name) { el.innerHTML = ''; el.dataset.gfx = ''; return; }
    if (el.dataset.gfx === name && el.firstChild) return;
    el.dataset.gfx = name;
    paint(el, name, label);
    if (!(name in found)) probe(name).then(src => { if (src && el.dataset.gfx === name) paint(el, name, label); });
  }

  /* 이미지 저장용: 파일이 있으면 그 주소, 없으면 임시 그래픽을 SVG 데이터로 */
  async function gfxSource(name) {
    const src = await probe(name);
    if (src) return src;
    const sym = document.getElementById(spriteId(name) || '');
    if (!sym) return null;
    const vb = sym.getAttribute('viewBox');
    const size = vb.split(/\s+/);
    const defs = document.querySelector('svg.sprite defs');
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '" width="' + size[2] + '" height="' + size[3] + '">' +
      (defs ? defs.outerHTML : '') + sym.innerHTML + '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function toolLayers(comp, lv) {
    comp.dataset.tool = lv.key;
    setGfx(comp.querySelector('.layer.base'), lv.image + '-back');
    setGfx(comp.querySelector('.layer.front'), lv.image + '-front');
    setGfx(comp.querySelector('.layer.tool'), lv.image, lv.name);
  }

  /* ---------- 효과음 ---------- */
  const Sound = (() => {
    const cache = {};
    let ctx = null;
    let on = Store.get('sound', true);
    function tone(opt) {
      const T = opt || C.SOUND.fallbackTone;
      try {
        ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.value = T.freq * (1 + (Math.random() * 2 - 1) * (T.jitter || 0));
        g.gain.setValueAtTime(T.volume, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(T.volume / 100, ctx.currentTime + T.seconds);
        o.connect(g).connect(ctx.destination);
        o.start();
        o.stop(ctx.currentTime + T.seconds);
      } catch (e) { /* 소리 없이 진행 */ }
    }
    function load(name) {
      if (cache[name] !== undefined) return cache[name];
      if (!C.SOUND.files.includes(name)) { cache[name] = false; return false; }   // 없는 파일은 요청하지 않음
      const a = new Audio(C.ASSETS.soundDir + name + '.' + C.SOUND.ext);
      a.preload = 'auto';
      a.addEventListener('error', () => { cache[name] = false; });
      cache[name] = a;
      return a;
    }
    /* 합성 악기 (CONFIG.RHYTHM.voices). when = 오디오 시계 시각. 예약한 소리는 stopAll()로 끌 수 있게 기억 */
    let noiseBuf = null;
    const live = new Set();
    function ac() {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume();   // 아이폰은 앱 복귀 뒤 'interrupted'
      return ctx;
    }
    let songBase = null;   // 곡 0초에 해당하는 오디오 시계 시각 (레벨마다 reset)
    let gen = 0;   // stopAll마다 늘림 — 깨어나기를 기다리던 예약이 멈춘 뒤에 울리지 않게
    function track(node, end) { live.add(node); node.onended = () => live.delete(node); node.stop(end); }
    /* len: 이번 한 번만 길이(초)를 바꿈 — 한 마디 내내 이어지는 바탕음·안내 화면 내내 올라가는 소리 */
    function voice(name, when, vol, jitter, freq, len) {
      const v = C.RHYTHM.voices[name];
      if (!v) return;
      const c = ac();
      const j = 1 + (Math.random() * 2 - 1) * (jitter || 0);
      const sec = len || v.seconds;
      const g = c.createGain();
      if (v.attack) {                       // 서서히 커졌다가(attack) 끝으로 갈수록 작아짐
        g.gain.setValueAtTime(vol / 200, when);
        g.gain.linearRampToValueAtTime(vol, when + v.attack * sec);
      } else g.gain.setValueAtTime(vol, when);
      g.gain.exponentialRampToValueAtTime(vol / 200, when + sec);
      g.connect(c.destination);
      if (v.type === 'tone' || v.type === 'note') {
        const o = c.createOscillator();
        if (v.wave) o.type = v.wave;
        const from = v.type === 'note' ? freq : v.from * j, to = v.type === 'note' ? freq : v.to * j;
        o.frequency.setValueAtTime(from, when);
        o.frequency.exponentialRampToValueAtTime(to, when + sec);
        let out = o;
        if (v.lowpass) {                    // 거친 톱니파를 깎아 「두두두」 묵직하게
          const lp = c.createBiquadFilter();
          lp.type = 'lowpass'; lp.frequency.value = v.lowpass;
          out = o.connect(lp);
        }
        out.connect(g); o.start(when); track(o, when + sec);
        if (v.fifth) {                      // 바탕음: 5도 위 음을 겹쳐 화음처럼
          const o2 = c.createOscillator();
          o2.type = o.type; o2.frequency.setValueAtTime(from * 1.5, when);
          o2.connect(out === o ? g : out); o2.start(when); track(o2, when + sec);
        }
      }
      if (v.type === 'noise' || v.noise) {
        if (!noiseBuf) {
          noiseBuf = c.createBuffer(1, c.sampleRate / 2, c.sampleRate);
          const d = noiseBuf.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        const n = c.createBufferSource();
        n.buffer = noiseBuf;
        n.loop = true;                      // 0.5초보다 긴 잡음(올라가는 「쉬이익」)도 끊기지 않게
        const f = c.createBiquadFilter();
        f.type = v.filter || 'lowpass';
        if (v.sweep) {                      // 걸러 내는 높이가 점점 올라감 → 긴장이 차오르는 소리
          f.frequency.setValueAtTime(v.sweep[0], when);
          f.frequency.exponentialRampToValueAtTime(v.sweep[1], when + sec);
        } else f.frequency.value = (v.freq || 400) * j;
        if (v.q) f.Q.value = v.q;
        const ng = c.createGain();
        ng.gain.value = v.type === 'noise' ? 1 : v.noise;
        n.connect(f).connect(ng).connect(g); n.start(when); track(n, when + sec);
      }
    }

    return {
      get on() { return on; },
      toggle() {
        on = !on; Store.set('sound', on);
        if (!on) { this.stopAll(); this.motorStop(); }   // 판 도중에 꺼도 미리 예약한 음악까지 멈춤
        return on;
      },
      /* 사용자 동작(시작 버튼·탭) 안에서 오디오 장치를 깨움 — 사파리는 동작 밖에서 만든 장치를 멈춘 채로 둠 */
      wake() {
        if (!on) return;
        try {
          const c = ac();
          if (!this._unlocked) { const b = c.createBufferSource(); b.buffer = c.createBuffer(1, 1, c.sampleRate); b.connect(c.destination); b.start(); this._unlocked = true; }
        } catch (e) { /* 소리 없이 진행 */ }
      },
      preload(names) { names.forEach(load); },
      tone(opt) { if (on) tone(opt); },
      /* 지금 바로 한 번 (치는 소리) */
      hit(name, vol, jitter) { if (!on) return; try { voice(name, ac().currentTime, vol, jitter); } catch (e) { /* 소리 없이 진행 */ } },
      /* 겹친 타격음: CONFIG.IMPACT[kind] + 도구 소리(tool, toolVol) 한꺼번에 */
      impact(kind, tool, toolVol) {
        if (!on) return;
        try {
          const now = ac().currentTime;
          (C.IMPACT[kind] || []).forEach(([v, vol]) => voice(v, now, vol, C.RHYTHM.pitchJitter));
          if (tool) voice(tool, now, toolVol, C.RHYTHM.pitchJitter);
        } catch (e) { /* 소리 없이 진행 */ }
      },
      /* 음악·박자 예약: ev = [{ at: 지금부터 초, voice, vol, freq? }] */
      /* 곡 예약: song = { t: 지금 곡 안의 초, reset }. ev의 pos(곡 안의 초)를 「곡 0초 = 오디오 시계 songBase」 하나로 환산 →
       * 조금씩 나눠 예약해도 모든 소리가 같은 격자 위 (오디오 시계는 약 3ms 단위로만 넘어가서, 매번 새로 읽으면 어긋남) */
      schedule(ev, song) {
        if (!on) return;
        try {
          const c = ac();
          if (c.state !== 'running') {     // 아직 깨어나는 중: 시계가 멈춰 있어 지금 예약하면 박자가 밀림 → 깬 뒤 기다린 만큼 당겨 예약
            const asked = performance.now(), my = gen;
            c.resume().then(() => {
              if (!on || my !== gen) return;
              const waited = (performance.now() - asked) / 1000;
              if (song) Sound.schedule(ev.filter(e => e.pos >= song.t + waited), { t: song.t + waited, reset: song.reset });
              else Sound.schedule(ev.map(e => Object.assign({}, e, { at: e.at - waited })).filter(e => e.at >= 0));
            }).catch(() => {});
            return;
          }
          const lat = c.outputLatency || c.baseLatency || 0;   // 스피커까지 늦는 만큼 당겨서 예약 → 화면 박자와 소리가 같은 순간
          const now = c.currentTime;   // 한 번만 읽음 — 예약 도중 오디오 시계가 넘어가도 모든 소리가 같은 기준
          if (song && (song.reset || songBase === null)) songBase = now - lat - song.t;
          ev.forEach(e => voice(e.voice, Math.max(now, song ? songBase + e.pos : now + e.at - lat), e.vol, 0, e.freq, e.len));
        } catch (e) { /* 소리 없이 진행 */ }
      },
      stopAll() { gen++; songBase = null; live.forEach(n => { try { n.stop(); } catch (e) { /* 이미 멈춤 */ } }); live.clear(); },
      /* 모터 소리: 누르는 동안 계속, g(0~1)에 따라 높아짐 */
      motor(m, g) {
        if (!on) return;
        try {
          const c = ac();
          if (!this._m) {
            const o = c.createOscillator(), f = c.createBiquadFilter(), mg = c.createGain();
            o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 1200; mg.gain.value = m.volume;
            o.connect(f).connect(mg).connect(c.destination); o.start();
            live.add(o); this._m = o;
          }
          this._m.frequency.setTargetAtTime(m.from + (m.to - m.from) * g, c.currentTime, 0.02);
        } catch (e) { /* 소리 없이 진행 */ }
      },
      motorStop() { if (this._m) { try { this._m.stop(); } catch (e) { /* 이미 멈춤 */ } live.delete(this._m); this._m = null; } },
      play(name, fallback) {
        if (!on) return;
        const a = load(name);
        if (a && a.readyState >= 2) {
          try { a.currentTime = 0; a.play().catch(() => {}); } catch (e) { /* 무시 */ }
        } else if (fallback) tone();
      }
    };
  })();

  /* ---------- 공통 ---------- */
  function show(screen) {
    if ($('app').dataset.screen === 'result' && screen !== 'result') {   // 결과 화면을 떠나면 남은 축하 곡·숫자 올리기를 멈춤
      cancelAnimationFrame(countRaf); clearTimeout(stampTimer); Sound.stopAll();
    }
    $('app').dataset.screen = screen;
    closeSheets();
  }

  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), C.TIMING.toastSeconds * 1000);
  }

  function restartClass(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth; // 애니메이션을 처음부터 다시
    el.classList.add(cls);
  }

  /* ---------- 만화 액션 연출 (그림·효과음 개편 1단계) ---------- */
  let curLv = null;        // 지금 레벨(LEVELS 항목) — 의성어·배경색
  let wordCount = 0;       // 연타·번갈아 레벨에서 큰 의성어 간격 세기
  let doneBurst = false;   // 레벨 완주 섬광은 한 번만
  // 게임 안 「흔들림 끄기」 버튼 또는 기기 설정 「동작 줄이기」면 섬광·집중선을 약하게 (config.js MOTION)
  const deviceReduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function motionScale() { return $('app').dataset.motion === 'reduced' || deviceReduced.matches ? C.MOTION.reducedScale : 1; }
  /* 집중선이 진해지고 흰 섬광 한 번. strength 0~1 (CONFIG.LOOK.burst) */
  function burst(strength) {
    const p = $('s-play');
    p.style.setProperty('--burst', strength * motionScale());
    restartClass(p, 'bursting');
  }
  /* 화면 가운데 크게 터지는 의성어 */
  function bigWord(text, strength) {
    if (!text) return;
    const w = document.createElement('span');
    $('fx').querySelectorAll('.big-word').forEach(o => o.remove());   // 한 번에 하나만 — 앞 글자가 잔상처럼 겹치지 않게 (점검 5번)
    w.className = 'big-word';
    w.textContent = text;
    w.style.setProperty('--s', strength);
    w.style.setProperty('--rx', Math.random());
    w.addEventListener('animationend', () => w.remove());
    $('fx').appendChild(w);
  }
  /* 여러 번 칠 때 wordEvery번마다 한 번만 큰 의성어 */
  function everyWord(strength) {
    if (wordCount++ % C.LOOK.wordEvery === 0) bigWord(curLv && curLv.word, strength);
  }
  /* 마늘즙: 마늘 자리(또는 at={x,y} 0~1)에서 사방으로 튀는 방울. stainEvery번마다 얼룩 하나 */
  let juiceCount = 0;
  function juice(count, at) {
    const F = C.FX, fx = $('fx');
    for (let i = 0; i < count; i++) {
      const j = document.createElement('i');
      j.className = 'juice';
      j.style.setProperty('--rx', Math.random());
      j.style.setProperty('--ry', Math.random());
      j.style.setProperty('--c', F.juiceColors[i % F.juiceColors.length]);
      if (at) { j.style.left = (at.x * 100) + '%'; j.style.top = (at.y * 100) + '%'; }
      j.addEventListener('animationend', () => j.remove());   // 다 튄 방울은 스스로 지움(개수 상한으로 지우면 방금 뜬 의성어까지 지워짐)
      fx.appendChild(j);
    }
    if (count && juiceCount++ % F.stainEvery === 0) stain(at);
  }
  function stain(at) {
    const box = $('stains');
    if (box.children.length >= C.FX.stainMax) return;
    const s = document.createElement('i');
    s.className = 'stain';
    const x = at ? at.x : 0.5, y = at ? at.y : 0.66;
    s.style.left = ((x + (Math.random() - 0.5) * 0.36) * 100) + '%';
    s.style.top = ((y + (Math.random() - 0.3) * 0.16) * 100) + '%';
    s.style.setProperty('--size', 0.6 + Math.random() * 0.8);
    s.style.setProperty('--rot', Math.round(Math.random() * 360) + 'deg');
    box.appendChild(s);
  }
  function levelDone(d) {
    if (doneBurst || d.taps < d.level.taps) return;
    doneBurst = true;
    burst(C.LOOK.burst.done);
  }

  /* 진행 막대 + 이름표가 찢어지는 정도(--crack 0~1) */
  function setProg(ratio) {
    setBar($('progBar'), ratio);
    $('stage').style.setProperty('--crack', Math.max(0, Math.min(1, ratio)));
  }

  function setBar(el, ratio) {
    el.style.setProperty('--p', Math.max(0, Math.min(1, ratio)));
  }

  function playsText(p) {
    return p.unlimited ? '시연 모드 · 판 수 제한 없음' : '오늘 ' + p.left + '/' + p.total + '판 남음';
  }

  /* 받침 있는 숫자/글자 뒤에는 '으로', 없거나 ㄹ이면 '로' */
  function ro(word) {
    const last = String(word).slice(-1);
    if (/[0-9]/.test(last)) return '036'.includes(last) ? '으로' : '로';
    const code = last.charCodeAt(0) - 0xAC00;
    if (code < 0 || code > 11171) return '로';
    const jong = code % 28;
    return jong === 0 || jong === 8 ? '로' : '으로';
  }

  /* ---------- ① 홈 ---------- */
  /* 리더보드에 보여 줄 기록이 없으면 리더보드 버튼을 숨김 (기획서 5-1) */
  function boardButton(id, rowId, hasBoard, singleClass) {
    $(id).hidden = !hasBoard;
    $(rowId).classList.toggle(singleClass, !hasBoard);
  }

  function renderHome(d) {
    $('homeTitle').textContent = C.GAME_NAME;
    boardButton('homeBoard', 'homeActions', d.hasBoard, 'single');
    $('homeSub').textContent = C.TEXT.tagline;
    const plays = $('homePlays');
    plays.innerHTML = '<i></i>' + esc(playsText(d.plays));
    plays.classList.toggle('empty', !d.plays.unlimited && d.plays.left === 0);
    $('resetPlays').hidden = !C.DEMO.showResetButton;
    $('homeNick').hidden = !d.nick;
    $('homeNickName').textContent = d.nick || '';
  }

  /* ---------- ③ 플레이 ---------- */
  function renderDots(index) {
    const box = $('lvDots');
    if (box.children.length !== C.LEVELS.length) box.innerHTML = C.LEVELS.map(() => '<span></span>').join('');
    [...box.children].forEach((s, i) => {
      s.className = i < index ? 'done' : i === index ? 'now' : '';
    });
  }

  function renderLevel(d) {
    const lv = d.level;
    $('lvName').textContent = 'LV' + lv.level + ' ' + lv.name;
    renderScore(d.score);
    renderDots(d.index);
    const stage = $('stage');
    stage.classList.remove('hit', 'done');
    curLv = lv; wordCount = 0; doneBurst = false; juiceCount = 0;
    $('stains').innerHTML = '';                     // 얼룩은 레벨마다 새로
    $('s-play').style.setProperty('--bg1', lv.bg[0]);
    $('s-play').style.setProperty('--bg2', lv.bg[1]);
    toolLayers(stage, lv);
    stage.dataset.mode = lv.mode || '';
    stage.classList.remove('holding');
    $('pieces').innerHTML = '';
    const tag = $('angerTag');                      // 마늘에 붙은 「화나게 한 것」 이름표
    tag.textContent = d.target || '';
    tag.hidden = !d.target;
    stage.style.setProperty('--crack', 0);
    restartClass(tag, 'fresh');
    const tool = stage.querySelector('.layer.tool');
    tool.style.left = ''; tool.style.top = '';      // 조준 레벨에서 옮긴 포크 자리 되돌림
    if (lv.mode === 'hold') {
      const h = d.chart;                           // 이 판 전용(초록 구간이 판마다 조금 다름)
      stage.style.setProperty('--z0', h.zone[0]); stage.style.setProperty('--z1', h.zone[1]);
      stage.style.setProperty('--p0', h.perfect[0]); stage.style.setProperty('--p1', h.perfect[1]);
      stage.style.setProperty('--g', 0);
    }
    if (lv.mode === 'alt') {                       // 빠르기 게이지: 초록 = zone, 진한 초록 없음
      const a = d.chart;
      stage.style.setProperty('--z0', a.zone[0] / a.max); stage.style.setProperty('--z1', a.zone[1] / a.max);
      stage.style.setProperty('--p0', 0); stage.style.setProperty('--p1', 0);
      stage.style.setProperty('--g', 0);
      stage.dataset.next = '';
    }
    const chart = lv.mode === 'timing' ? d.chart : null;   // 이 판에 새로 짠 악보
    stage.dataset.rhythm = chart ? chart.view : '';
    stage.style.setProperty('--pestle', 0);
    stage.style.setProperty('--ring-op', 0);
    // 음표 줄(lane): 판정선 + 악보의 박자 수만큼 음표
    const lane = $('lane');
    lane.innerHTML = '';
    if (chart && chart.view === 'lane') {
      lane.innerHTML = '<i class="hitline"></i>' + [...chart.pattern].filter(c => c === 'x').map(() => '<b class="note"></b>').join('');
    }
    stage.setAttribute('aria-label', lv.name + '로 마늘 패기 (탭 또는 스페이스바)');
    const H = C.TEXT.hint[lv.mode] || C.TEXT.hint.default;   // 조작법에 맞는 안내 (점검 6번)
    document.querySelector('#s-play .hint').innerHTML = esc(H[0]) + '<span class="pc"> / ' + esc(H[1]) + '</span>';
    renderGarlic(0, false);
    $('fx').innerHTML = '';
    setBar($('progBar'), 0);
    renderTime(lv.timeLimit, lv.timeLimit);
    renderKo(d.anger, d.target);
  }

  function renderGarlic(stageIndex, animate) {
    const st = C.GARLIC_STAGES[stageIndex];
    const target = $('target');
    setGfx(target.querySelector('.gfx'), st.image, st.name);
    $('stageName').textContent = st.name;
    if (animate) restartClass(target, 'changed');
  }

  function renderScore(score) { $('score').textContent = score.toLocaleString('ko-KR') + '점'; }

  /* 시간·진행·화는 막대로만 (기획서 3-5) */
  function renderTime(left, limit) {
    setBar($('timeBar'), left / limit);
    $('timeRow').classList.toggle('low', left / limit < C.TIMING.lowTimeRatio);
  }

  /* 화면 맨 위 K.O. 막대: 이름칸 = 화나게 한 것, 막대 = 남은 화(상대 체력) */
  function renderKo(anger, target) {
    setBar($('koBar'), anger / C.ANGER.start);
    $('koName').textContent = target || C.TEXT.koDefault;
  }

  function renderTap(d) {
    const lv = d.level;
    const stage = $('stage');
    setProg(d.taps / lv.taps);
    if (d.stageChanged) renderGarlic(d.stage, true);
    restartClass(stage, 'hit');
    if (d.critical) restartClass($('s-play'), 'shake-crit');
    else if (lv.shake) restartClass($('s-play'), 'shake-' + lv.shake);
    if (d.taps >= lv.taps) stage.classList.add('done');

    const fx = $('fx');
    burst(C.LOOK.burst.mash);
    everyWord(C.LOOK.burst.mash);
    juice(C.FX.juice.mash);
    levelDone(d);
    if (d.rushUp) {
      burst(C.LOOK.burst.rush);
      Sound.impact('rush');                                 // 연타 레벨: 러시 구간에 들어선 순간
      const rush = document.createElement('span');
      rush.className = 'pop judge perfect';
      rush.textContent = C.RHYTHM.words.rush;
      fx.appendChild(rush);
      restartClass($('s-play'), 'shake-crit');
    }
    if (d.critical) {
      const crit = document.createElement('span');
      crit.className = 'pop crit';
      crit.textContent = C.TEXT.critical;
      crit.style.setProperty('--rx', Math.random());
      fx.appendChild(crit);
      if (navigator.vibrate) { try { navigator.vibrate(C.CRITICAL.vibrateMs); } catch (e) { /* 진동 없음 */ } }
      Sound.impact('crit');
    }
    for (let i = 0; i < C.FX.crumbsPerTap; i++) {
      const c = document.createElement('i');
      c.className = 'crumb';
      c.style.setProperty('--rx', Math.random());
      c.style.setProperty('--ry', Math.random());
      fx.appendChild(c);
    }
    Sound.impact('mash');
    // 다 쓴 효과 글자는 지움
    while (fx.children.length > 40) fx.firstChild.remove();
  }

  /* 타이밍 레벨: 공이 높이(0=위, 1=바닥), 다가오는 고리 크기·진하기 */
  function renderPestle(pestle, ringScale, ringOp) {
    const stage = $('stage');
    stage.style.setProperty('--pestle', pestle);
    stage.style.setProperty('--ring-scale', ringScale);
    stage.style.setProperty('--ring-op', ringOp);
  }
  /* 박자 맥박: 판정선·고리가 박자마다 한 번 뛰고, 카운트 박자에는 「하나 둘 셋 넷」 */
  function beat(i, countIn) {
    const stage = $('stage');
    restartClass(stage, 'pulse');
    if (i < countIn) {
      const w = C.RHYTHM.countWords;
      const pop = document.createElement('span');
      pop.className = 'pop judge count';
      pop.textContent = w[(i + w.length - countIn) % w.length];   // 2박 카운트면 「셋 넷」
      $('fx').appendChild(pop);
    }
  }

  /* 길게 누르기: 게이지(0~1), 누르는 동안 믹서기가 돌고 모터 소리 */
  function holdStart() { $('stage').classList.add('holding'); }
  function holdEnd() { $('stage').classList.remove('holding'); $('stage').style.setProperty('--g', 0); Sound.motorStop(); }
  function renderHold(g, motor) {
    $('stage').style.setProperty('--g', g);
    if ($('stage').classList.contains('holding')) Sound.motor(motor, g);
  }

  /* 번갈아 치기: 진행(연속값)·좌우 신호·안내 글자 */
  function renderProgress(d) {
    setProg(d.taps / d.level.taps);
    if (d.stageChanged) renderGarlic(d.stage, true);
    if (d.taps >= d.level.taps) $('stage').classList.add('done');
    levelDone(d);
  }
  function altTap(side, hit) {
    const stage = $('stage');
    burst(C.LOOK.burst.alt);
    everyWord(C.LOOK.burst.alt);
    juice(C.FX.juice.alt);
    stage.dataset.next = side === 'L' ? 'R' : 'L';     // 다음에 칠 쪽을 밝힘
    restartClass(stage, 'hit');
    Sound.impact('alt', hit, C.RHYTHM.volume.ratchet);
  }
  function altCue(kind) {
    const pop = document.createElement('span');
    pop.className = 'pop judge ' + (kind === 'inZone' ? 'good' : 'miss');
    pop.textContent = C.RHYTHM.words[kind];
    $('fx').appendChild(pop);
    while ($('fx').children.length > 40) $('fx').firstChild.remove();
  }

  /* 조준: 조각 그리기(id로 맞춰 재사용), 찌르기(포크가 그 자리로 가서 콕) */
  function renderPieces(pieces, radius) {
    const box = $('pieces');
    const els = {};
    box.querySelectorAll('.piece').forEach(el => { els[el.dataset.id] = el; });
    pieces.forEach(p => {
      let el = els[p.id];
      if (!el) { el = document.createElement('i'); el.className = 'piece'; el.dataset.id = p.id; box.appendChild(el); }
      delete els[p.id];
      el.style.left = (p.x * 100) + '%';
      el.style.top = (p.y * 100) + '%';
      el.style.width = (radius[p.size] * 200) + '%';
    });
    Object.values(els).forEach(el => el.remove());   // 찔려서 없어진 조각
  }
  function aimStab(pos, hit, voice) {
    const stage = $('stage');
    const tool = stage.querySelector('.layer.tool');
    // 포크 끝(아래 가운데)이 pos에 오도록: 포크 크기는 style.css .comp[data-tool="fork"] .layer.tool
    tool.style.left = (pos.x * 100 - 6.5) + '%';
    tool.style.top = (pos.y * 100 - 47.7) + '%';
    stage.dataset.judge = hit ? 'good' : 'empty';
    restartClass(stage, 'hit');
    const pop = document.createElement('span');
    pop.className = 'pop judge ' + (hit ? 'good' : 'empty');
    pop.textContent = C.RHYTHM.words[hit ? 'stab' : 'aimMiss'];
    $('fx').appendChild(pop);
    if (hit) {
      burst(C.LOOK.burst.stab);
      bigWord(curLv && curLv.word, C.LOOK.burst.stab);
      juice(C.FX.juice.stab, pos);
      for (let i = 0; i < C.RHYTHM.crumbs.good; i++) {
        const c = document.createElement('i');
        c.className = 'crumb';
        c.style.left = (pos.x * 100) + '%'; c.style.top = (pos.y * 100) + '%';
        c.style.setProperty('--rx', Math.random()); c.style.setProperty('--ry', Math.random());
        $('fx').appendChild(c);
      }
      Sound.impact('stab', voice, C.RHYTHM.volume.hit.good);
      if (navigator.vibrate) { try { navigator.vibrate(C.RHYTHM.vibrateMs.good); } catch (e) { /* 진동 없음 */ } }
    } else Sound.hit('miss', C.RHYTHM.volume.miss);
    while ($('fx').children.length > 40) $('fx').firstChild.remove();
  }

  /* 음표 줄: xs[k] = 박자 k까지 남은 거리(0=판정선, 1=오른쪽 끝). next보다 앞의 박자는 판정이 끝나 숨김 */
  function renderLane(xs, next, done) {
    const notes = $('lane').querySelectorAll('.note');
    xs.forEach((x, k) => {
      const el = notes[k];
      if (!el) return;
      const show = !done && k >= next && x <= 1;
      el.classList.toggle('on', show);
      if (show) el.style.setProperty('--x', Math.max(-0.1, x));
    });
  }

  /* 타이밍 판정: 완벽 / 좋아 / 빗나감 */
  function renderJudge(d) {
    const R = C.RHYTHM;
    const lv = d.level;
    const stage = $('stage');
    setProg(d.taps / lv.taps);
    if (d.stageChanged) renderGarlic(d.stage, true);
    if (d.taps >= lv.taps) stage.classList.add('done');
    stage.dataset.judge = d.judge;
    restartClass(stage, 'hit');
    if (d.judge === 'perfect' || d.judge === 'good') {
      burst(C.LOOK.burst[d.judge]);
      bigWord(lv.word, C.LOOK.burst[d.judge]);
      juice(C.FX.juice[d.judge]);
    }
    levelDone(d);
    if (d.judge === 'perfect') restartClass($('s-play'), 'shake-crit');
    else if (d.judge === 'good') restartClass($('s-play'), 'shake-soft');

    const fx = $('fx');
    const pop = document.createElement('span');
    pop.className = 'pop judge ' + d.judge;
    pop.textContent = R.words[d.judge];
    if (d.side) {
      const sub = document.createElement('small');
      sub.textContent = R.words[d.side];
      pop.appendChild(sub);
    }
    fx.appendChild(pop);
    const crumbs = R.crumbs[d.judge] || 0;
    for (let i = 0; i < crumbs; i++) {
      const c = document.createElement('i');
      c.className = 'crumb';
      c.style.setProperty('--rx', Math.random());
      c.style.setProperty('--ry', Math.random());
      fx.appendChild(c);
    }
    const ms = R.vibrateMs[d.judge];
    if (ms && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { /* 진동 없음 */ } }
    if (d.judge === 'perfect' || d.judge === 'good') Sound.impact(d.judge, d.hit, R.volume.hit[d.judge]);
    else if (d.judge === 'miss' || d.judge === 'empty') Sound.hit('miss', R.volume.miss);
    while (fx.children.length > 40) fx.firstChild.remove();
  }

  /* 연타 콤보 (기획서 3-3): 0~9는 안 보임, 구간마다 연출이 달라짐 */
  function renderCombo(d) {
    const play = $('s-play');
    const box = $('combo');
    const prevFx = play.dataset.combo || '';
    play.dataset.combo = d.fx;
    $('comboNum').textContent = d.fx === 'max' ? '' : d.combo;
    $('comboWord').textContent = d.fx === 'max' ? C.TEXT.maxCombo : 'COMBO';
    $('comboMult').textContent = '×' + d.mult.toFixed(1);
    if (d.bumped) restartClass(box, 'bump');
    if (d.tierUp) {
      restartClass(box, 'tier-up');
      if (d.fx === 'flash' || d.fx === 'max') restartClass($('comboFlash'), 'flash');
    }
    if (!d.fx && prevFx) box.classList.remove('bump', 'tier-up');
  }

  /* ---------- 겹침 화면 ---------- */
  /* game.js의 이름 → HTML 패널 */
  const PANELS = { mission: 'intro', count: 'count', score: 'clear', pick: 'pick', ko: 'ko' };

  function autoBar(panelId, seconds) {
    const bar = $(panelId).querySelector('.auto-bar');
    if (!bar) return;
    bar.style.setProperty('--dur', seconds + 's');
    const i = bar.querySelector('i');
    i.style.animation = 'none';
    void i.offsetWidth;
    i.style.animation = '';
  }

  function overlay(panel, d) {
    const o = $('overlay');
    if (!panel) { delete o.dataset.panel; return; }
    if (panel === 'pick') {                         // 오늘 나를 화나게 한 것 (개선 방향 ⑤)
      const A = C.ANGER_TARGET;
      $('pickTitle').textContent = A.title;
      const opts = d.last && !d.options.includes(d.last) ? [d.last].concat(d.options) : d.options.slice();
      $('pickList').innerHTML = opts.map((o, i) => '<button class="chip' + (o === d.last ? ' last' : '') + '" data-pick="' + esc(o) + '">' +
        (i < 9 ? '<small>' + (i + 1) + '</small>' : '') + esc(o) + '</button>').join('');
      $('pickInput').value = '';
      $('pickInput').placeholder = A.customPlaceholder;
      $('pickInput').maxLength = A.maxLength;
    }
    if (panel === 'ko') {                           // 판 끝 K.O.! / ○○% 다짐 (설계 5-3)
      const T = C.TEXT;
      $('pKo').dataset.done = String(d.done);
      $('koWord').textContent = d.done ? T.ko : T.partial.replace('{n}', d.percent);
      $('koSub').textContent = d.done ? T.koSub.replace('{target}', d.target || T.koDefault) : T.partialSub;
      if (d.done) { burst(C.LOOK.burst.done); Sound.impact('ko'); }
      else Sound.impact('partial');                 // 다 못 다진 판도 끝맺는 소리
    }
    if (panel === 'mission') {
      const lv = d.level;
      $('introLevel').textContent = 'LEVEL ' + lv.level;
      toolLayers($('introMini'), lv);
      $('introTool').textContent = '도구: ' + lv.name;
      $('introMission').textContent = lv.mission;
      $('introTaste').textContent = lv.taste;
      autoBar('pIntro', d.seconds);
    }
    if (panel === 'count') {
      const n = $('countNum');
      n.textContent = d.n;
      restartClass(n, 'num');
      $('countNote').textContent = d.note;
      Sound.play('sfx-countdown', false);
    }
    if (panel === 'score') {
      $('clearTitle').textContent = 'LV' + d.level.level + ' ' + (d.done ? C.TEXT.levelDone : C.TEXT.timeUp);
      $('clearNext').hidden = !d.next;
      if (d.next) {
        $('clearNextTool').textContent = C.TEXT.nextLabel + ' · LV' + d.next.level + ' ' + d.next.name;
        $('clearNextMission').textContent = d.next.mission;
      }
      $('clearSkip').textContent = d.next ? C.TEXT.skipHint : '';
      $('clearPts').textContent = '+' + d.points.toLocaleString('ko-KR') + '점';
      $('clearBonus').hidden = !d.bonus;
      $('clearBonus').textContent = '6쪽 완주 보너스 +' + (d.bonus || 0).toLocaleString('ko-KR') + '점';
      autoBar('pClear', d.seconds);
      renderDots(d.index + 1);
      if (d.done) Sound.play('sfx-clear', false);
    }
    o.dataset.panel = PANELS[panel] || panel;
  }

  /* ---------- ⑥ 결과 ---------- */
  function renderResult(d) {
    setGfx(document.querySelector('#s-result .chef .gfx'), 'mascot-happy');
    countUp(d.score, d.relief >= 100);
    $('resMeta').textContent = d.metaText;
    $('resTarget').textContent = d.targetLine;     // 「오늘의 상사, 다진 마늘이 됐어요」
    $('resTarget').hidden = !d.targetLine;
    const badges = [];
    if (d.allClear) badges.push('<span class="badge gold">🏆 6쪽 완주</span>');
    if (d.crits) badges.push('<span class="badge">💥 크리티컬 ' + d.crits + '번</span>');
    if (d.nickCreated) badges.push('<span class="badge">🎉 첫 기록</span>');
    $('resBadges').innerHTML = badges.join('');
    renderRank(d);
    renderDinner(d.menu, d.menuGroup);
    $('resBoard').hidden = !d.hasBoard;
    $('resActions').classList.toggle('no-board', !d.hasBoard);
    $('resLeft').textContent = playsText(d.plays);
    $('resultCard').querySelector('.scroll').scrollTop = 0;
  }

  /* 결과 점수: 0부터 올라가며 「따라락」 → 다 오르면 「쾅」 + 축하 곡 (config.js ENDING) */
  let countRaf = 0, stampTimer = 0;
  function countUp(score, win) {
    const E = C.ENDING, F = E.fanfare, el = $('resScore'), dur = E.countSeconds;
    cancelAnimationFrame(countRaf); clearTimeout(stampTimer);
    el.classList.remove('stamp');
    const t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / (dur * 1000));
      el.textContent = Math.round(score * (1 - Math.pow(1 - k, 3))).toLocaleString('ko-KR');   // 처음 빠르고 끝에서 느려짐
      if (k < 1) countRaf = requestAnimationFrame(step);
    };
    el.textContent = '0';
    countRaf = requestAnimationFrame(step);
    stampTimer = setTimeout(() => { el.textContent = score.toLocaleString('ko-KR'); restartClass(el, 'stamp'); }, dur * 1000);
    const ev = [], n = Math.round(dur / E.tickSeconds);
    for (let i = 0; i < n; i++) ev.push({ at: i * E.tickSeconds, voice: 'tick', vol: E.volume.tick, freq: E.tickRoot * Math.pow(2, E.rise * i / n / 12) });
    C.IMPACT.stamp.forEach(([v, vol]) => ev.push({ at: dur, voice: v, vol }));
    const notes = win ? F.win : F.soft;
    notes.forEach((st, i) => { if (st != null) ev.push({ at: dur + i * F.step, voice: 'fan', vol: E.volume.fan, freq: F.root * Math.pow(2, st / 12) }); });
    ev.push({ at: dur, voice: 'pad', vol: E.volume.pad, freq: F.root / 4, len: notes.length * F.step });
    Sound.schedule(ev);
  }

  function renderRank(d) {
    const nick = '<b>' + esc(d.nick) + '</b>';
    let html;
    // 서버 리더보드 전까지는 「이 기기의 이번 달 판 중 몇 번째」 (개인 사본 v1.4)
    if (!d.rank) html = '0점 판은 기록에 올라가지 않아요 · ' + nick;
    else if (d.rank === 1) html = '이번 달 내 최고 기록! · ' + nick;
    else html = '이번 달 내 기록 중 ' + d.rank + '번째 · ' + nick;
    $('resRank').innerHTML = html;
  }

  /* 서버 순위가 오면 결과 화면 순위 줄을 「이번 달 전체 N위」로 */
  function renderOnlineRank(rank, nick) {
    $('resRank').innerHTML = C.TEXT.board.onlineRank.replace('{n}', rank) + ' · <b>' + esc(nick) + '</b>';
  }

  function renderDinner(menu, group) {
    $('menuGroup').textContent = group;
    $('menuName').textContent = menu.name;
    setGfx($('menuGfx'), menu.image, menu.name);
    $('menuPs').textContent = menu.ps;
  }

  /* ---------- ⑧ 오늘 끝 ---------- */
  function renderEnd(d) {
    setGfx(document.querySelector('#s-end .end-hero .gfx'), 'mascot-sleep');
    $('endPlays').textContent = d.plays.unlimited ? '시연 모드' : d.plays.left + '/' + d.plays.total + '판';
    boardButton('endBoard', 'endActions', d.hasBoard, 'single');
  }

  /* ---------- 시트 ---------- */
  function openSheet(id, dimId) { $(id).classList.add('open'); $(dimId).classList.add('open'); }
  function closeSheets() {
    ['board', 'sheet', 'boardDim', 'sheetDim'].forEach(id => $(id).classList.remove('open'));
  }

  function rankRow(r, me, more) {
    const cls = [me ? 'me' : '', r.rank <= 3 ? 'm' + r.rank : '', more ? 'more' : ''].filter(Boolean).join(' ');   // m1~m3 = 금·은·동 메달
    return '<li' + (cls ? ' class="' + cls + '"' : '') + '><span class="rk">' + r.rank + '</span><span class="nm">' + esc(r.nick) +
      (r.continued ? '<span class="re" title="이어하기 기록">♻</span>' : '') + '</span><span class="sc">' + r.score.toLocaleString('ko-KR') + '</span></li>';
  }

  /* online: 서버 순위(모든 사람). refresh: 이미 열린 시트를 서버 순위로 바꿔 그림 */
  function renderBoard(d, refresh) {
    if (refresh && !$('board').classList.contains('open')) return;   // 그사이 닫았으면 다시 열지 않음
    const month = Number(d.month.split('-')[1]);
    const T = C.TEXT.board;
    $('boardTitle').textContent = (d.online ? T.onlineTitle : T.localTitle) + ' · ' + month + '월';
    $('boardNote').innerHTML = d.online ? T.onlineNote : T.localNote;
    $('boardMeHead').textContent = d.online ? T.onlineMe : T.localMe;
    const first = C.LEADERBOARD.showFirst;
    $('boardList').innerHTML = d.top.length ? d.top.map((r, i) => rankRow(r, !!r.me, i >= first)).join('') : '<li class="empty">이번 달 기록이 아직 없어요. 한 판 다져 보세요!</li>';
    $('board').classList.remove('all');
    $('boardMore').hidden = d.top.length <= first;
    $('boardMore').textContent = '더 보기 (' + d.top.length + '위까지)';
    $('boardMe').innerHTML = d.me ? rankRow(d.me, true) : '<li class="empty">아직 기록이 없어요</li>';
    $('fameList').innerHTML = d.fame.length ? d.fame.map(r => rankRow(r, false)).join('') : '<li class="empty">지난달 기록이 없어요</li>';
    $('boardNick').hidden = !d.nick;
    $('boardNickName').textContent = d.nick || '';
    if (refresh) return;
    openSheet('board', 'boardDim');
  }

  function renderHistory(days) {
    const fmt = d => { const p = d.split('-'); return Number(p[1]) + '월 ' + Number(p[2]) + '일'; };
    let runs = 0, best = 0;
    $('days').innerHTML = days.map((d, i) => {
      runs += d.runs.length;
      d.runs.forEach(r => { best = Math.max(best, r.score); });
      const head = '<div class="day-head">' + fmt(d.day) + (i === 0 ? ' · 오늘' : '') + '<span>' + d.runs.length + '판</span></div>';
      const body = d.runs.length
        ? d.runs.map((r, k) => '<div class="run' + (k >= C.HISTORY.showPerDay ? ' more' : '') + '"><span class="lv">' + ('완주 ' + (r.level || 0) + '/' + C.LEVELS.length) + '</span><span class="mn">' + (r.target ? esc(r.target) + ' → ' : '') + esc(r.menu || '메뉴 안 봄') + (r.continued ? ' ♻' : '') + '</span><span class="sc">' + r.score.toLocaleString('ko-KR') + '점</span></div>').join('')
        : '<div class="none">기록 없음</div>';
      const rest = d.runs.length - C.HISTORY.showPerDay;   // 나머지는 접어 둠 (점검 12번)
      return '<div class="day">' + head + body + (rest > 0 ? '<button class="link more-btn" data-open-day>나머지 ' + rest + '판 보기</button>' : '') + '</div>';
    }).join('');
    $('weekSum').textContent = runs ? C.HISTORY.days + '일 동안 ' + runs + '판 · 최고 ' + best.toLocaleString('ko-KR') + '점' : '최근 ' + C.HISTORY.days + '일 동안 기록이 없어요';
    $('clearHistory').hidden = !runs;
    openSheet('sheet', 'sheetDim');
  }

  /* ---------- 닉네임 모달 ---------- */
  function openNick(nick) {
    $('nickInput').value = nick.name;
    $('nickInput').maxLength = C.NICKNAME.maxLength;
    $('nickTag').textContent = '#' + nick.tag;
    $('nickErr').textContent = '';
    $('nickModal').classList.add('open');
    setTimeout(() => $('nickInput').focus(), 0);
  }
  function closeNick() { $('nickModal').classList.remove('open'); }
  function nickError(msg) { $('nickErr').textContent = msg; }

  /* ---------- 입력 연결 ---------- */
  function bind() {
    const on = (id, fn) => $(id).addEventListener('click', fn);
    on('startBtn', () => G.start());
    // 어떤 누름·키 입력이든 사용자 동작 안에서 오디오 장치를 깨움(사파리 잠금 해제). 깬 뒤엔 거의 비용 없음
    ['pointerdown', 'keydown'].forEach(t => document.addEventListener(t, () => Sound.wake(), { capture: true }));
    document.addEventListener('click', e => { if (e.target.closest('button')) Sound.hit('ui', C.ENDING.volume.ui); }, { capture: true });   // 버튼 「톡」
    on('homeBoard', () => G.openBoard());
    on('homeHistory', () => G.openHistory());
    on('resetPlays', () => G.resetPlays());
    on('homeNickEdit', () => G.editNick());
    on('quitBtn', () => G.quit());
    on('saveBtn', () => G.saveImage());
    on('shareBtn', () => G.shareResult());
    on('resBoard', () => G.openBoard());
    on('retryBtn', () => G.retry());
    on('resNickEdit', () => G.editNick());
    on('endBoard', () => G.openBoard());
    on('endHome', () => G.home());
    on('closeBoard', closeSheets);
    on('boardDim', closeSheets);
    on('boardNickEdit', () => G.editNick());
    on('closeSheet', closeSheets);
    on('sheetDim', closeSheets);
    on('clearHistory', () => G.clearHistory());
    on('nickCancel', closeNick);
    $('nickForm').addEventListener('submit', e => { e.preventDefault(); G.saveNick($('nickInput').value); });
    $('nickModal').addEventListener('click', e => { if (e.target === $('nickModal')) closeNick(); });

    on('soundBtn', () => {
      const now = Sound.toggle();
      if (now) { Sound.wake(); G.soundOn(); }      // 판 도중에 켜면 지금 레벨 음악을 남은 시간만큼 다시 예약
      $('app').dataset.sound = now ? 'on' : 'off';
      $('soundBtn').setAttribute('aria-pressed', String(now));
    });
    $('app').dataset.sound = Sound.on ? 'on' : 'off';

    // 흔들림 끄기 (설계 5-8·9-3) — 이 기기에 저장
    const setMotion = on => {
      $('app').dataset.motion = on ? 'full' : 'reduced';
      $('motionBtn').setAttribute('aria-pressed', String(on));
      $('motionBtn').setAttribute('aria-label', on ? '흔들림 끄기' : '흔들림 켜기');
    };
    setMotion(Store.get(C.MOTION.storageKey, true));
    on('motionBtn', () => {
      const now = $('app').dataset.motion === 'reduced';
      Store.set(C.MOTION.storageKey, now);
      setMotion(now);
      toast(now ? '흔들림을 켰어요' : '흔들림을 껐어요');
    });
    const root = document.documentElement.style;   // 연출 길이·색은 config.js 값으로
    root.setProperty('--outline', C.LOOK.outline);
    root.setProperty('--burst-ms', C.LOOK.burstMs + 'ms');
    root.setProperty('--word-ms', C.LOOK.wordMs + 'ms');
    root.setProperty('--word-tilt', C.LOOK.wordTilt + 'deg');

    /* 마늘 터치: pointerdown이 가장 빠름. 확대·스크롤 막기 */
    $('stage').addEventListener('pointerdown', e => {
      e.preventDefault();
      const r = $('stage').getBoundingClientRect();
      const pos = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, touch: e.pointerType === 'touch' };
      G.tap(e.timeStamp, pos.x < 0.5 ? 'L' : 'R', pos);   // 좌우 = 번갈아 치기, pos = 조준 레벨용
    });
    $('stage').addEventListener('contextmenu', e => e.preventDefault());
    /* 떼기(길게 누르기 레벨): 손가락·마우스를 떼거나 화면 밖으로 나가면 */
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => $('stage').addEventListener(t, e => G.release(e.timeStamp)));
    /* 미션·점수 장면은 탭하면 바로 넘김 (개선 방향 ④) */
    $('overlay').addEventListener('pointerdown', e => {
      const p = $('overlay').dataset.panel;
      if (p === 'intro' || p === 'clear' || p === 'ko') { e.preventDefault(); G.tap(e.timeStamp); }
    });

    /* PC 스페이스바: 누르고 있기(repeat)는 1번만. 플레이 중에는 버튼이 눌리지 않게 막음 */
    const playing = () => $('app').dataset.screen === 'play';
    /* 화나게 한 것 고르기: 보기 누르기 / 직접 쓰기 / PC 숫자키 */
    $('boardMore').addEventListener('click', () => { $('board').classList.add('all'); $('boardMore').hidden = true; });
    $('days').addEventListener('click', e => { const b = e.target.closest('[data-open-day]'); if (b) { b.closest('.day').classList.add('open'); b.remove(); } });
    $('pickList').addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b) G.pickTarget(b.dataset.pick); });
    $('pickOwn').addEventListener('submit', e => { e.preventDefault(); if (!G.pickTarget($('pickInput').value)) toast('한 글자 이상 적어 주세요'); });
    document.addEventListener('keydown', e => {
      if ($('overlay').dataset.panel !== 'pick' || document.activeElement === $('pickInput')) return;
      const n = parseInt(e.key, 10);
      const chips = $('pickList').querySelectorAll('[data-pick]');
      if (n >= 1 && n <= chips.length) { e.preventDefault(); G.pickTarget(chips[n - 1].dataset.pick); }
    });

    /* PC 방향키·A·D: 번갈아 치기 레벨에서만 왼쪽·오른쪽 */
    const SIDE = { ArrowLeft: 'L', KeyA: 'L', ArrowRight: 'R', KeyD: 'R' };
    document.addEventListener('keydown', e => {
      if (!SIDE[e.code] || !playing() || $('stage').dataset.mode !== 'alt') return;
      e.preventDefault();
      if (!e.repeat) G.tap(e.timeStamp, SIDE[e.code]);
    });
    document.addEventListener('keydown', e => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (!playing() || e.target.tagName === 'INPUT') return;   // 직접 쓰기 칸에서는 띄어쓰기 그대로
      e.preventDefault();
      if (e.repeat) return;
      G.tap(e.timeStamp);  // 리듬 판정은 키를 누른 순간 기준
    });
    document.addEventListener('keyup', e => {
      if ((e.code === 'Space' || e.key === ' ') && playing()) { e.preventDefault(); G.release(e.timeStamp); }
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closeSheets(); closeNick(); }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) G.pause(); else G.resume();
    });
    window.addEventListener('pagehide', () => G.pause());
  }

  function init(game) {
    G = game;
    document.querySelectorAll('.gfx[data-gfx]').forEach(el => { const n = el.dataset.gfx; el.dataset.gfx = ''; setGfx(el, n); });
    bind();
    Sound.preload(C.LEVELS.map(l => 'sfx-' + l.key).concat(['sfx-critical', 'sfx-clear', 'sfx-countdown']));
    // 첫 레벨 그래픽은 미리 찾아 둠
    C.GARLIC_STAGES.forEach(s => probe(s.image));
  }

  return {
    init, show, toast, renderHome, renderLevel, renderGarlic, renderScore, renderTime, renderKo, renderTap, renderCombo, renderPestle, renderJudge, beat, renderLane, holdStart, holdEnd, renderHold, renderProgress, altTap, altCue, renderPieces, aimStab,
    schedule: (ev, song) => Sound.schedule(ev, song), stopGroove: () => Sound.stopAll(), wakeAudio: () => Sound.wake(),
    overlay, renderResult, renderOnlineRank, renderEnd, renderBoard, renderHistory, closeSheets,
    openNick, closeNick, nickError, gfxSource, blurAll: () => document.activeElement && document.activeElement.blur && document.activeElement.blur()
  };
})();
