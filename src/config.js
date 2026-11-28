/* =============================================================
 * 오늘도 다짐 — 게임 설정
 * 기획서(docs/기획서.md) v1.3 기준
 *
 * 속도, 점수, 시간, 횟수 같은 숫자는 이 파일에서만 고칩니다.
 * 다른 파일에 숫자를 직접 쓰지 말고 CONFIG.xxx 로 가져다 쓰세요.
 * 숫자를 바꾸는 PR에는 "왜 바꿨는지(플레이 테스트 결과)"를 적어 주세요.
 * ============================================================= */

const CONFIG = {
  GAME_NAME: '오늘도 다짐',
  TIMEZONE: 'Asia/Seoul',

  /* ---------- 하루 제한 (기획서 2장, 3-4) ---------- */
  DAILY_PLAYS: 6,                // 하루 6판. 판을 시작할 때 차감, 자정(한국 시간)에 다시 채움

  /* 시연 모드: 발표 때 켜기 */
  DEMO: {
    disableDailyLimit: false,    // true면 하루 제한 없음
    showResetButton: false,      // true면 홈에 "횟수 초기화" 버튼 표시
    levelParam: true,            // true면 주소 뒤 ?lv=3 으로 그 레벨부터 시작(비교 시험용)
    localUnlimited: true         // true면 이 컴퓨터에서 띄운 주소(localhost·127.0.0.1)에서는 하루 제한 없음 — 배포 사이트는 그대로
  },

  /* ---------- 레벨별 도구 6종 (기획서 2-2) ----------
   * taps: 1쪽당 탭 수, timeLimit: 제한시간(초), relief: 화 해소량
   * mission: 미션 팝업 문구, image: src/assets/images/ 안의 파일 이름(확장자 제외)
   * 필요 속도 = taps ÷ timeLimit → LV1 초당 1.3회 ~ LV6 초당 4.5회 (점수 크기도 이 속도로 정해짐)
   * 시간 = 조사 A안(docs/레벨-길이-무작위-조사-2026-11-28.md): 한 판 약 1분 35초, 5레벨은 쉬어 가는 레벨 */
  LEVELS: [
    { level: 1, key: 'auto-mixer', name: '자동 믹서기', taps: 14, timeLimit: 11, sound: '위이이잉—',     mission: '꾹 눌렀다가 초록에서 떼기!',        taste: '몇 번만 눌러도 끝나는 몸풀기',               relief: 12, image: 'tool-auto-mixer', mode: 'hold', chart: 'mixer', bg: ['#D8F75C', '#2E9E3A'], word: '위이잉!' },
    { level: 2, key: 'hand-mixer', name: '수동 믹서기', taps: 24, timeLimit: 12, sound: '드르륵 드르륵', mission: '왼쪽·오른쪽 번갈아 일정하게 돌려!', taste: '손잡이를 돌리듯 연타하는 맛',                relief: 15, image: 'tool-hand-mixer', mode: 'alt', chart: 'crank', bg: ['#8FE6FF', '#138C9A'], word: '드르륵!' },
    { level: 3, key: 'mortar',     name: '절구',        taps: 30, timeLimit: 15.5, sound: '쿵! 쿵!',       mission: '공이가 바닥에 닿는 순간 쿵!',       taste: '한 방 한 방이 묵직함',                       relief: 17, image: 'tool-mortar', mode: 'timing', chart: 'mortar', bg: ['#FFB547', '#C9241F'], word: '쿵!!' },
    { level: 4, key: 'knife',      name: '칼과 도마',   taps: 50, timeLimit: 17.9, sound: '탁탁탁',        mission: '흘러오는 박자가 선에 닿을 때 탁!',  taste: '리듬감 있게 정성껏 다지는 맛',               relief: 18, image: 'tool-knife', mode: 'timing', chart: 'knife', bg: ['#FFEA5C', '#F07A12'], word: '탁탁탁!' },
    { level: 5, key: 'fist',       name: '맨주먹',      taps: 40, timeLimit: 10, sound: '퍽! 퍽!',       mission: '오늘 쌓인 화, 주먹으로 터뜨려라!',  taste: '직접 패는 쾌감이 최고. 화면이 크게 흔들림', relief: 20, image: 'tool-fist', shake: 'strong', mode: 'mash', chart: 'fist', bg: ['#FF4D6D', '#7E1675'], word: '퍽!!' },
    { level: 6, key: 'fork',       name: '포크',        taps: 72, timeLimit: 16, sound: '콕! 콕!',       mission: '굴러다니는 조각을 콕! (PC는 마우스)', taste: '찔러도 찔러도 안 다져지는 극한의 인내. 최종 보스', relief: 25, image: 'tool-fork', mode: 'aim', chart: 'fork', bg: ['#B47CFF', '#23206B'], word: '콕!' }
  ],

  /* ---------- 타이밍 레벨 (개선 방향 7장 — 리듬게임식 판정) ----------
   * mode: 'timing' 인 레벨은 연타 대신 악보(charts[레벨의 chart])의 박자에 맞춰 칩니다.
   * 악보 pattern: 한 글자 = step초. 'x'는 박자, '.'는 쉼. 첫 글자 시각 = countIn × beat(카운트 뒤).
   * 바탕 드럼: beat마다 킥(마디 첫 박은 세게), hats면 엇박에 하이햇. 카운트 박자에는 딸깍 + 숫자.
   * 소리는 오디오 시계로 미리 예약해 박자에 정확히 맞춤(voices = 합성 악기).
   * 박자는 멈추지 않습니다(맞는 순간 멈춤은 화면만). 가장 가까운 박자 앞뒤 judge초 안의 탭만 판정,
   * 밖의 탭은 「헛손질」(power.empty만큼 진행이 깎이고 콤보가 끊김 — 마구 연타 방지). 치지 않고 지나간 박자는 「놓침」. 판정마다 power만큼 진행(레벨 taps를 채우면 완주).
   * perfect는 점수에서 크리티컬과 같은 보너스를 받습니다(CRITICAL.bonusPerLevel).
   * view: 'ring' = 마늘 위로 줄어드는 고리(절구) / 'lane' = 오른쪽에서 흘러오는 음표 줄(칼) */
  RHYTHM: {
    charts: {
      mortar: {                  // LV3 절구 「쿵!」: 느리고 무거운 일정 박자(80BPM) — 카운트 2박(1.5초) 뒤 7박, 마지막 6.0초
        view: 'ring', beat: 0.75, countIn: 2, step: 0.75,
        gen: { type: 'rests', slots: 19, rests: 4, keep: [2, 1] },   // 판마다: 19박 중 4박을 무작위로 쉼(쉼 연속 금지, 처음 2박·마지막 1박은 항상 침) → 15박
        hats: false, hit: 'thump',                       // 바탕 드럼에 하이햇 없음, 치는 소리 = 쿵
        perfect: 0.06, good: 0.13, judge: 0.22,
        power: { perfect: 3, good: 2, miss: 0, empty: -1 }  // 30 = 완벽 10번 또는 15박 모두 좋아. empty = 박자 밖 헛손질
      },
      knife: {                   // LV4 칼 「다져!」: 빠른 패턴(120BPM 8분음표) — 카운트 한 마디(4박 2초) 뒤 13박, 마지막 7.0초
        view: 'lane', beat: 0.5, countIn: 4, step: 0.25,
        hats: true, hit: 'chop',                         // 바탕 드럼에 하이햇(엇박), 치는 소리 = 탁
        gen: { type: 'chunks', bars: 7, hardMax: 3,      // 판마다: 2박(8칸) 조각 7개를 셔플 가방으로 뽑고 마지막은 end → 64칸 32박
               easy: ['x.x.x.x.', 'x.x.xx..', 'xx..x.x.', 'x...x.xx'],
               hard: ['xxx.x...', 'x.xxx...', '.x.xx.x.', 'xx.x.x..', '.xx.x.x.'],   // 조각마다 4박 = 밀도 고정(공정)
               end: 'x.x.x.x.' },
        perfect: 0.045, good: 0.09, judge: 0.12,         // 박자 간격(0.25)의 절반보다 좁게
        power: { perfect: 2, good: 1.6, miss: 0, empty: -1 },  // 50칸: 완벽만이면 25박, 32박 모두 좋아(51.2)여도 완주. 헛손질은 -1(마구 연타 방지)
        approachSeconds: 1.2                              // 음표가 오른쪽 끝에서 판정선까지 오는 시간
      }
    },
    inputOffsetMs: 0,            // 기기 지연 보정(+면 탭을 그만큼 일찍 친 것으로 봄)
    holdMs: { perfect: 90, good: 40 },         // 맞는 순간 공이가 바닥에 붙어 있는 시간(화면만)
    vibrateMs: { perfect: 45, good: 18, miss: 0 },
    voices: {                    // 합성 악기 (효과음 파일 없이 Web Audio로)
      kick:  { type: 'tone',  from: 150, to: 45,  seconds: 0.18 },   // 바탕 박자 「쿵」
      click: { type: 'tone',  from: 1500, to: 1500, seconds: 0.04 }, // 카운트 「딸깍」
      hat:   { type: 'noise', filter: 'highpass', freq: 7000, seconds: 0.035 },  // 엇박 「치」
      chop:  { type: 'noise', filter: 'bandpass', freq: 2400, q: 1.2, seconds: 0.07 },  // 칼 「탁」
      thump: { type: 'tone',  from: 110, to: 38,  seconds: 0.28, noise: 0.5 },  // 절구 「쿵」(묵직한 저음 + 잡음)
      ratchet: { type: 'noise', filter: 'bandpass', freq: 1300, q: 3, seconds: 0.045 },  // 수동 믹서 「드륵」
      stab:  { type: 'noise', filter: 'bandpass', freq: 3600, q: 2, seconds: 0.05 },     // 포크 「콕」
      miss:  { type: 'tone',  from: 320, to: 260, seconds: 0.05 },
      // 겹친 타격음·강조음 (설계 5-7, 작업 6) — IMPACT가 겹쳐 씀
      boom:  { type: 'tone',  from: 95, to: 36, seconds: 0.24 },                         // 저음 「쿵」
      slap:  { type: 'noise', filter: 'highpass', freq: 1800, seconds: 0.07 },          // 찰싹
      ding:  { type: 'tone',  wave: 'triangle', from: 1320, to: 1290, seconds: 0.45 },  // 완벽 「징」
      rushIn: { type: 'tone', wave: 'square', from: 330, to: 1320, seconds: 0.3 },      // 러시 진입 「뾰옹」
      ko:    { type: 'tone',  wave: 'sawtooth', from: 260, to: 48, seconds: 1.1, noise: 0.6, freq: 320 },  // K.O. 「콰아앙」
      // 레벨 음악용 (MUSIC)
      snare: { type: 'noise', filter: 'bandpass', freq: 1900, q: 0.8, seconds: 0.12 },
      bass:  { type: 'note',  wave: 'sawtooth', lowpass: 420, seconds: 0.11 },          // 16분음표 「두두두두」. 음 높이는 MUSIC이 정함
      lead:  { type: 'note',  wave: 'square', lowpass: 2600, seconds: 0.13 },
      pad:   { type: 'note',  wave: 'sawtooth', lowpass: 700, attack: 0.3, fifth: true, seconds: 2 },  // 마디 내내 깔리는 바탕음(길이는 한 마디로 덮어씀)
      alarm: { type: 'tone',  wave: 'square', from: 880, to: 1320, seconds: 0.16 },     // 막판 경보 「삐용」
      crash: { type: 'noise', filter: 'highpass', freq: 4000, seconds: 0.9 },           // 막판 진입 「촤아」
      riser: { type: 'noise', filter: 'bandpass', q: 2, sweep: [300, 5000], attack: 0.9, seconds: 1.8 },  // 안내 화면 동안 차오르는 「쉬이익」
      // 판이 끝난 뒤 (ENDING)
      sad:   { type: 'tone',  wave: 'sawtooth', lowpass: 1400, from: 330, to: 196, seconds: 0.9 },  // 다 못 다진 판 「뿌우우」
      tick:  { type: 'note',  wave: 'square', lowpass: 4000, seconds: 0.035 },          // 점수 올라가는 「따라락」(높이는 ENDING이 정함)
      fan:   { type: 'note',  wave: 'square', lowpass: 3200, seconds: 0.24 },           // 결과 축하 곡
      ui:    { type: 'tone',  wave: 'triangle', from: 900, to: 1250, seconds: 0.05 }    // 버튼 「톡」
    },
    volume: {                    // 소리 크기
      kick: 0.22, accent: 0.34, click: 0.18, hat: 0.07, ratchet: 0.25,
      hit: { perfect: 0.55, good: 0.38 }, miss: 0.08
    },
    pitchJitter: 0.08,           // 치는 소리 높낮이 ±무작위 (같은 소리 반복이 덜 기계적으로)
    crumbs: { perfect: 9, good: 3, miss: 0 },  // 튀는 마늘 조각 수
    ringScale: 2.2,              // (ring) 다가오는 고리의 처음 크기(마늘 기준 배수) → 박자 순간 1배
    pestleRise: 0.3,             // (ring) 박자 뒤 공이가 올라가는 구간(박자 간격 대비). 나머지는 가속하며 떨어짐
    words: { perfect: '완벽!', good: '좋아', miss: '빗나감', missed: '놓침', empty: '헛손질', early: '빨라요', late: '늦어요',
             weak: '약해요', overheat: '과열!',    // 길게 누르기(HOLD) 레벨
             inZone: '좋아요!', slow: '느려요', fast: '너무 빨라요', same: '반대쪽!',   // 번갈아 치기(ALT) 레벨
             stab: '콕!', aimMiss: '헛찌름',                                           // 조준(AIM) 레벨
             rush: '러시!' },                                                          // 연타(MASH) 레벨                                          // 조준(AIM) 레벨
    countWords: ['하나', '둘', '셋', '넷']   // 카운트 박자에 띄우는 글자
  },

  /* ---------- 겹친 타격음 (설계 5-7) ----------
   * 종류마다 [악기, 크기] 목록을 한꺼번에 울림. 도구 소리(절구 쿵·칼 탁 등)는 화면 코드가 함께 더함.
   * 완벽일수록 두껍게: perfect = 저음 + 찰싹 + 징 */
  IMPACT: {
    perfect: [['boom', 0.5], ['slap', 0.28], ['ding', 0.14]],
    good:    [['boom', 0.32], ['slap', 0.16]],
    mash:    [['boom', 0.3], ['slap', 0.18]],
    crit:    [['ding', 0.16]],
    alt:     [['slap', 0.1]],
    stab:    [['slap', 0.14]],
    rush:    [['rushIn', 0.16]],
    ko:      [['ko', 0.42], ['boom', 0.6]],
    partial: [['sad', 0.14], ['boom', 0.3]],          // 「○○% 다짐」 — 다 못 다진 판도 끝맺는 소리
    stamp:   [['boom', 0.5], ['slap', 0.26]]           // 결과 점수가 다 올라간 순간 「쾅」
  },

  /* ---------- 판이 끝난 뒤 소리 (2026-11-28) ----------
   * 결과 화면: 점수가 0부터 countSeconds 동안 올라가며 tick마다 「따라락」(높이가 rise반음까지 오름) →
   * 다 오르면 「쾅」(IMPACT.stamp) + 축하 곡. 화를 다 풀었으면(K.O.) win, 아니면 soft.
   * 곡: root(Hz)에서 반음 수, null = 쉼, 한 칸 step초. 모든 버튼 누름에 「톡」(ui). */
  ENDING: {
    countSeconds: 1.1,
    tickSeconds: 0.07,
    rise: 12,
    tickRoot: 880,
    fanfare: {
      root: 523, step: 0.11,
      win:  [0, 4, 7, 12, null, 7, 12, 16, 16, null, null, null],
      soft: [7, 4, 5, 2, 4, null, 0, null]
    },
    volume: { tick: 0.05, fan: 0.09, pad: 0.05, ui: 0.06 }
  },

  /* ---------- 레벨별 배경 음악 (작업 6 → 2026-11-28 긴박감 개편) ----------
   * 한 칸 = 박자의 1/div (div 4 = 16분음표), 16칸 = 한 마디. drum: k 킥 / s 스네어 / h 하이햇 / . 쉼.
   * bass·lead: 기준음(root Hz)에서 반음 수, null = 쉼(lead는 한 옥타브 위). prog: 마디마다 전체를 옮기는 반음 수(단조 진행).
   * 마디 첫 칸에 바탕음(pad, 근음+5도)이 한 마디 내내 깔림 → 음 사이가 비지 않음.
   * tension: 제한시간 대비 이 비율을 넘으면 하이햇이 16분으로 촘촘해지고(첫 칸에 「촤아」), alarmAt부터 박마다 경보음.
   * bridge: 미션·점수 안내 화면 동안 다음 레벨 근음으로 8분음표 베이스 + 차오르는 「쉬이익」 → 음악이 끊기지 않음.
   * 3·4레벨(리듬)은 bpm 대신 악보 beat를 쓰고 카운트(딸깍) 뒤부터 시작 → 판정 박자와 같은 오디오 시계.
   * 전부 단조(0 3 5 7 10), 뒤 레벨일수록 빠르고 거칠게. */
  MUSIC: {
    volume: { kick: 0.3, snare: 0.17, hat: 0.07, bass: 0.13, lead: 0.06, pad: 0.05, alarm: 0.045, crash: 0.1, riser: 0.16 },
    div: 4,
    ahead: 1.5,                  // 이 초만큼 앞까지만 조금씩 예약(레벨이 길어도 한꺼번에 수백 개 만들지 않음)
    tension: { hatsAt: 0.6, alarmAt: 0.85 },
    bridge: { div: 2 },          // 안내 화면 베이스는 8분음표
    levels: {
      'auto-mixer': { bpm: 128, root: 110, prog: [0, 8, 10, 7], drum: 'k.h.s.h.k.h.s.hh',
                      bass: [0, 0, 0, 0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0, 12, 0],
                      lead: [12, null, null, 15, null, null, 12, null, 10, null, null, 7, null, null, null, null] },
      'hand-mixer': { bpm: 136, root: 98,  prog: [0, 8, 10, 7], drum: 'k.h.s.hkk.h.s.h.',
                      bass: [0, 0, 0, 0, 0, 0, 0, 0, 12, 0, 0, 0, 0, 0, 10, 12],
                      lead: [7, null, 10, null, 12, null, 10, 7, null, null, 5, null, 7, null, null, null] },
      'mortar':     { root: 82,  prog: [0, 5, 8, 7], drum: 'k...h...s...h..h',
                      bass: [0, null, 0, 0, null, null, 0, null, 0, null, 0, 0, null, null, 3, null],
                      lead: [12, null, null, null, 11, null, null, null, 12, null, null, null, 15, null, 14, null] },
      'knife':      { root: 110, prog: [0, 8, 10, 7], drum: 'k.hhs.hhk.hhs.hh',
                      bass: [0, 0, 12, 0, 0, 0, 12, 0, 0, 0, 12, 0, 0, 12, 0, 12],
                      lead: [12, null, 15, null, 17, null, 15, null, 12, null, 10, null, 12, null, null, null] },
      'fist':       { bpm: 150, root: 123, prog: [0, 8, 10, 7], drum: 'kkhsk.hskkhsk.ss',
                      bass: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 12, 12, 10, 10],
                      lead: [15, null, 12, null, 15, null, 17, null, 15, null, 12, null, 10, null, 12, null] },
      'fork':       { bpm: 144, root: 131, prog: [0, 1, 8, 7], drum: 'k.hsk.hsk.hsk.ss',
                      bass: [0, 0, 12, 0, 0, 0, 13, 0, 0, 0, 12, 0, 0, 0, 13, 12],
                      lead: [12, 13, 12, null, 15, null, 13, null, 12, 13, 12, null, 18, null, 17, null] }
    }
  },

  /* ---------- 길게 누르기 레벨 (개선 방향 7장 — LV1 자동 믹서기 「눌러!」) ----------
   * mode: 'hold' 인 레벨은 누르고 있는 동안 게이지가 차고, 떼는 순간의 게이지 위치로 판정합니다.
   * 게이지 g = 누른 시간 ÷ fillSeconds (0~1). perfect 구간 → 완벽, zone 구간 → 좋아, 그 앞 → 빗나감(약해요),
   * 1까지 누르고 있으면 과열(빗나감, 자동으로 끊김). 판정마다 power만큼 진행. 판정 글자·소리는 RHYTHM과 같이 씀. */
  HOLD: {
    mixer: {
      fillSeconds: 1.0,          // 게이지가 끝까지 차는 시간
      zone: [0.6, 0.88],         // 좋아 구간 (연한 초록)
      perfect: [0.7, 0.8],       // 완벽 구간 (진한 초록)
      power: { perfect: 3, good: 2, miss: 0 },   // 14칸 = 완벽 5번 또는 좋아 7번 (몸풀기)
      hit: 'thump',              // 떼는 순간 소리
      motor: { from: 90, to: 420, volume: 0.07 }  // 누르는 동안 모터 소리(게이지에 따라 높아짐)
    }
  },

  /* ---------- 번갈아 치기 레벨 (개선 방향 7장 — LV2 수동 믹서기 「돌려!」) ----------
   * mode: 'alt' 인 레벨은 화면 왼쪽·오른쪽(PC ← →, A·D)을 번갈아 칩니다. 같은 쪽 연속은 「반대쪽!」.
   * 번갈아 치는 빠르기(초당 번수, 최근 탭 간격의 이동 평균)가 zone 안에 있을 때만 초당 gain칸씩 진행.
   * 너무 느리거나(마지막 탭 뒤 stallSeconds 지나면 0) 너무 빠르면 진행 없음 — 「일정하게 돌리는」 맛. */
  ALT: {
    crank: {
      zone: [2.2, 8.0],          // 초록 구간: 초당 번갈아 치는 횟수 (3~6.5 → 넓힘, 사용자 「어렵다」 2026-11-18)
      max: 10,                   // 게이지 끝 = 초당 10번
      smooth: 0.4,               // 빠르기 이동 평균에서 새 탭의 비중
      stallSeconds: 0.7,         // 이만큼 안 치면 손잡이가 멈춤(빠르기 0) (0.5 → 0.7, 한 번 머뭇거려도 덜 떨어지게)
      gain: 5,                   // 초록 구간에서 초당 진행 칸 → 24칸 = 약 4.8초
      slowCueSeconds: 0.8,       // 치고 있는데 계속 느리면 이 간격마다 「느려요」
      hit: 'ratchet',            // 한 번 칠 때 「드륵」
      motor: { from: 70, to: 230, volume: 0.05 }  // 초록 구간에서 도는 소리
    }
  },

  /* ---------- 연타 레벨 (개선 방향 7장 — LV5 맨주먹 「패!」, 카타르시스 정점) ----------
   * mode: 'mash' 인 레벨은 연타 그대로. 다만 한 번 칠 때 진행량을 입력 기기별로 다르게
   * (키보드 연타가 터치보다 훨씬 빨라 「너무 쉽다」가 나왔음 — 테스트 의견 T1),
   * 콤보가 rush.combo 이상이면 한 방 진행량에 rush.mult를 곱함(몰아칠수록 시원하게). */
  MASH: {
    fist: {
      power: { touch: 1, mouse: 0.85, key: 0.65 },   // 40칸 = 터치 40번 / 마우스 약 47번 / 키보드 약 62번 (러시 전)
      rush: [ { combo: 20, mult: 1.25 }, { combo: 40, mult: 1.5 } ]
    }
  },

  /* ---------- 조준 레벨 (개선 방향 7장 — LV6 포크 「찔러!」, 최종 보스) ----------
   * mode: 'aim' 인 레벨은 도마 위를 굴러다니는 마늘 조각을 직접 탭(PC는 마우스 클릭)해 찌릅니다.
   * 크기 size의 조각을 찌르면 size-1 조각 2개로 쪼개지고(작을수록 빠름), 크기 1을 찌르면 사라짐.
   * 조각을 모두 없애면 완주 — 처음 pieces개 × (2^size - 1)번 찌르기. 빈 곳 = 헛찌름(콤보 끊김).
   * 좌표는 무대 기준 0~1 (무대는 정사각형). */
  AIM: {
    fork: {
      pieces: 4, size: 3,                    // 큰 조각 4개 → 찌르기 28번
      area: [0.08, 0.44, 0.92, 0.9],         // 조각이 굴러다니는 도마 영역 [왼, 위, 오른, 아래]
      speed:  { 3: 0.12, 2: 0.2, 1: 0.3 },   // 크기별 이동 속도(무대 너비/초)
      radius: { 3: 0.085, 2: 0.065, 1: 0.048 }, // 크기별 반지름(무대 너비 기준)
      touchSlop: 0.03,                       // 손가락은 덜 정확하니 터치일 때 명중 범위를 이만큼 넓힘
      hit: 'stab'                            // 찌를 때 소리
    }
  },

  /* ---------- 판마다 바뀌는 난이도 (2026-11-28 — 조사 문서 3장) ----------
   * 레벨이 시작될 때 그 판에서만 쓸 설정 복사본을 범위 안에서 흔듦(완전 무작위 아님 — 운 탓 줄이기).
   * 리듬 악보는 RHYTHM.charts[].gen으로 매번 새로 짬. */
  VARY: {
    hold: { shift: 0.06, perfectScale: [0.85, 1.15], perfectMin: 0.08 },   // 초록 구간 위치 ±, 진한 초록 폭 배수
    alt:  { shift: 0.6, minLow: 1.8 },                                    // 초록 빠르기 구간 ±(초당 번), 아래 끝 최소
    mash: { rushScale: [0.85, 1.15] },                                    // 러시가 걸리는 콤보 수 배수
    aim:  { speedScale: [0.8, 1.2], jitter: 0.08 },                       // 조각 빠르기 배수, 출발 위치 흔들림(고르게 퍼진 자리에서 ±)
    music: { leadShift: [0, 4, 8], progShift: [0, 1, 2, 3] }              // 멜로디 시작 칸·화음 진행 시작 마디
  },

  /* ---------- 다져지는 단계 (기획서 2-3) ----------
   * 1쪽을 패는 동안 진행률(친 횟수 / 탭 수)에 따라 그림이 바뀜.
   * at: 이 진행률 이상이면 해당 단계. 마지막 단계(완성)는 탭을 다 채웠을 때. */
  GARLIC_STAGES: [
    { at: 0,    name: '통마늘',         image: 'garlic-stage0' },
    { at: 0.25, name: '반 토막',        image: 'garlic-stage1' },
    { at: 0.5,  name: '굵게 다짐',      image: 'garlic-stage2' },
    { at: 0.75, name: '곱게 다짐',      image: 'garlic-stage3' },
    { at: 1,    name: '다진 마늘 완성', image: 'garlic-stage4' }
  ],

  /* ---------- 오늘 나를 화나게 한 것 (개선 방향 ⑤ — 2026-11-18 사용자 결정) ----------
   * 판을 시작할 때 고르면 마늘에 이름표가 붙고, 다질수록 찢어짐. 결과 화면·공유 문구에 들어감.
   * 고른 글자는 이 기기(localStorage)에만 저장, 사용자가 직접 공유할 때만 밖으로 나감. */
  ANGER_TARGET: {
    title: '오늘 나를 화나게 한 것은?',
    options: ['상사', '야근', '지하철', '고객', '회의', '월요일', '나 자신'],   // PC는 숫자키 1~7
    maxLength: 8,                // 직접 쓰기 최대 글자 수
    customPlaceholder: '직접 쓰기 (8자까지)',
    resultLine: '오늘의 {target}, 다진 마늘이 됐어요',
    resultLinePartial: '오늘의 {target}, {n}% 다졌어요'   // 화가 남았을 때 (점검 15번)
  },

  /* ---------- 화 = 상대의 체력 (기획서 2-4 → 그림·효과음 개편 설계 5-3·9-1, 2026-11-19) ----------
   * 화면 맨 위 K.O. 막대. 100에서 시작해 칠 때마다 다진 만큼 바로 깎임.
   * 레벨마다 깎을 몫 = relief ÷ 6레벨 relief 합(107) × 100 → 6레벨을 모두 다 다지면 정확히 0 = 마지막 한 방에 K.O.!
   * 하나라도 덜 다졌으면 K.O. 없이 「○○% 다짐」 */
  ANGER: { start: 100 },

  /* ---------- 연출 시간 (기획서 3-5 팝업 시간, 6장) ----------
   * 제한시간은 미션 팝업이 닫힌 뒤부터 잼. 팝업이 떠 있는 동안은 시간도 콤보 간격도 안 감 */
  TIMING: {
    koSeconds: 1.6,              // 판 끝 「K.O.!」 또는 「○○% 다짐」 장면 (탭하면 바로 결과)
    missionPopupSeconds: 2.2,    // 첫 레벨 미션 팝업 표시 후 자동 시작 (3.5 → 2.2, 테스트 의견 T3)
    scorePopupSeconds: 1.8,      // 점수 + 다음 도구 안내를 한 장면에 보여 준 뒤 바로 다음 레벨 (2.8+3.5 → 1.8, T3)
    skipAfterSeconds: 0.6,       // 안내 장면은 이 시간이 지나면 탭(스페이스)으로 바로 넘길 수 있음
    countdownFrom: 3,            // 앱을 벗어났다 돌아오면 3·2·1 후 재개 (기획서 3-5)
    countStepSeconds: 0.5,       // 3, 2, 1 숫자 하나당 시간
    lowTimeRatio: 0.3,           // 남은 시간이 이 비율 아래면 시간 바를 빨갛게
    toastSeconds: 2.2            // 아래쪽 안내 문구 표시 시간
  },

  /* ---------- 만화 액션 그림체 (그림·효과음 개편 설계 5-1·5-2, 2026-11-19) ----------
   * 레벨마다 LEVELS의 bg(배경 방사형 그라데이션 안쪽→바깥 색)와 word(크게 터지는 의성어).
   * 타격 순간 집중선이 진해지고 흰 섬광(burst). 세기 0~1은 view.js가 판정별로 정함. */
  LOOK: {
    outline: '#1C1410',          // 외곽선·글자 테두리 색
    burstMs: 260,                // 집중선·섬광 한 번의 길이
    wordMs: 560,                 // 큰 의성어가 떠 있는 시간
    wordTilt: -8,                // 큰 의성어 기울기(도)
    wordEvery: 3,                // 연타·번갈아 레벨은 이만큼 칠 때마다 한 번 큰 의성어(매번이면 화면이 덮임)
    burst: { perfect: 1, good: 0.55, mash: 0.35, alt: 0.3, stab: 0.6, done: 1, rush: 1 }
  },

  /* ---------- 흔들림 끄기 (설계 5-8·9-3) ----------
   * 홈 화면 버튼으로 끄면(이 기기에 저장) 흔들림은 멈추고 섬광·집중선은 reducedScale배로 약하게.
   * 기기 설정 「동작 줄이기」(prefers-reduced-motion)를 켠 사람도 같은 효과(style.css) */
  MOTION: {
    storageKey: 'motion',
    reducedScale: 0.25
  },

  /* ---------- 타격 연출 ---------- */
  FX: {
    crumbsPerTap: 3,             // 한 번 칠 때 튀는 마늘 조각 수
    // 마늘즙 방울(크림·노랑, 설계 5-5) — 판정이 좋을수록 많이. 잔인해 보이지 않게 빨간색은 쓰지 않음
    juice: { perfect: 10, good: 6, mash: 3, alt: 2, stab: 5 },
    juiceColors: ['#FFF3C4', '#FFE27A', '#FFD23F', '#FFFBEA'],
    stainEvery: 2,               // 즙이 튈 때 이만큼마다 한 번 도마·절구에 얼룩이 남음
    stainMax: 8                  // 한 레벨 동안 쌓이는 얼룩 최대 개수(다음 레벨에서 지워짐)
  },

  /* ---------- 점수 (기획서 3-2) ----------
   * 레벨 점수 = 탭 속도(탭 수 ÷ 걸린 초) × perLevelBase × 레벨 번호 × 콤보 배수 + 크리티컬 보너스
   * 한 판 점수 = 깬 레벨 점수 합 + (6레벨 모두 클리어 시) allClearBonus
   * 이론상 최고점은 이 파일의 값으로 계산함 (leaderboard.js Records.maxPossible) */
  SCORE: {
    perLevelBase: 100,
    allClearBonus: 1000
  },

  /* ---------- 연타 콤보 (기획서 3-3) ----------
   * 탭 사이가 gapSeconds 이내면 이어짐. 레벨이 바뀌어도 이어짐.
   * 레벨 점수에는 그 레벨에서 도달한 최고 구간의 mult를 곱함.
   * fx: 화면 연출 (style.css의 data-combo 값) */
  COMBO: {
    gapSeconds: 0.3,
    tiers: [
      { min: 0,  mult: 1.0, fx: '' },
      { min: 10, mult: 1.1, fx: 'combo' },     // 10 COMBO
      { min: 20, mult: 1.2, fx: 'big' },       // 20 COMBO + 글자 커짐
      { min: 30, mult: 1.3, fx: 'flash' },     // 30 COMBO + 화면 테두리 번쩍
      { min: 50, mult: 1.5, fx: 'max' }        // MAX COMBO
    ]
  },

  /* ---------- 크리티컬 (기획서 3-3) ---------- */
  CRITICAL: {
    chance: 0.05,                // 탭마다 5% 확률
    bonusPerLevel: 50,           // 1번마다 +50 × 레벨 번호
    tapValue: 2,                 // 그 탭은 2탭으로 인정
    vibrateMs: 60                // 모바일 진동 길이
  },

  /* ---------- 매크로 방지 (기획서 3-5) ---------- */
  ANTI_MACRO: {
    maxTapsPerSecond: 15         // 1초에 15회를 넘는 탭은 무시하고 콤보도 끊음
  },

  /* ---------- 오늘의 저녁 메뉴 10종 (기획서 4장) ----------
   * 결과 화면이 열리면 바로, 마지막으로 깬 레벨(0~6)이 minLevel~maxLevel에 드는 묶음에서 랜덤.
   * 직전 판에 나온 메뉴는 빼고 뽑음. PS는 아직 제안안(확정 전). */
  MENU_GROUPS: [
    {
      minLevel: 0, maxLevel: 2, label: '가볍게',
      menus: [
        { name: '마늘 버터 토스트', image: 'menu-toast',      ps: '가볍게 털어냈으니 가볍게 한 입. 바삭하게 마무리해요.' },
        { name: '흑마늘 감자탕',    image: 'menu-gamjatang',  ps: '뼈 있는 하루였죠? 푹 고아서 국물까지 싹 비워 버려요.' },
        { name: '마늘볶음밥',       image: 'menu-friedrice',  ps: '흩어진 하루를 한 팬에 모아 고슬고슬하게 볶아 버려요.' }
      ]
    },
    {
      minLevel: 3, maxLevel: 4, label: '적당히',
      menus: [
        { name: '알리오 올리오',    image: 'menu-pasta',      ps: '마늘과 올리브유면 충분해요. 오늘도 복잡할 필요 없었어요.' },
        { name: '감바스',           image: 'menu-gambas',     ps: '지글지글 끓는 기름에 화도 같이 튀겨 버렸어요. 빵 찍어 먹는 건 덤.' },
        { name: '김치찌개',         image: 'menu-kimchi',     ps: '보글보글 끓는 건 찌개 하나로 충분해요. 내 속은 이제 그만.' }
      ]
    },
    {
      minLevel: 5, maxLevel: 6, label: '푸짐하게',
      menus: [
        { name: '삼계탕',           image: 'menu-samgyetang', ps: '오늘 고생한 몸에게 보양식 한 그릇. 충분히 그럴 자격 있어요.' },
        { name: '마늘 폭탄 떡볶이', image: 'menu-tteokbokki', ps: '터질 것 같던 화, 떡볶이 속에서 대신 터뜨렸어요.' },
        { name: '마늘보쌈',         image: 'menu-bossam',     ps: '꾹 참은 만큼 크게 싸 드세요. 오늘 하루까지 한 쌈에.' },
        { name: '마늘통닭',         image: 'menu-chicken',    ps: '치킨은 배신하지 않아요. 오늘 만난 누구와는 다르게.' }
      ]
    }
  ],

  /* ---------- 리더보드 (기획서 5-1) ---------- */
  LEADERBOARD: {
    topN: 50,                    // 이번 달 TOP 50 + 내 순위
    showFirst: 10,               // 순위 시트는 처음에 이만큼만, 「더 보기」로 topN까지 (그래픽 점검 11번)
    resetDayOfMonth: 1,          // 매달 1일 0시(한국 시간) 초기화
    hallOfFameCount: 3,          // 지난달 1~3위 보관
    hideZeroScore: true,         // 0점 기록은 올리지 않음. 보여 줄 기록이 없으면 리더보드 버튼을 숨김
    /* 서버 리더보드 (2026-11-28, Vercel 함수 api/ + Upstash Redis). api: 같은 사이트 주소. 서버에 못 닿으면 이 기기 기록으로 */
    api: '/api',
    timeoutMs: 4000,             // 서버 응답을 이만큼만 기다림
    server: {
      ipWindowSeconds: 600, ipMaxPerWindow: 30,   // 같은 IP는 10분에 30번까지 등록
      deviceMaxPerDay: 40,                         // 같은 기기는 하루 40번까지(시연 모드 여유)
      keepDays: 70                                 // 달별 순위는 70일 보관(지난달 명예의 전당까지)
    }
  },

  /* ---------- 닉네임 (기획서 5-2) ---------- */
  NICKNAME: {
    minLength: 2,
    maxLength: 10,               // '#0614' 같은 뒤 4자리는 제외한 길이
    tagDigits: 4,
    // 자동 생성 예: "퇴근하고싶은 마늘#0614" (앞말 + ' 마늘')
    autoPrefixes: ['퇴근하고싶은', '야근하는', '칼퇴하는', '월요병 걸린', '다짐하는', '참고있는'],
    bannedWords: []              // 금지어 목록 (채워 주세요)
  },

  /* ---------- 최근 기록 (기획서 8장 '시간이 되면') ---------- */
  HISTORY: {
    days: 7,                     // 최근 7일
    showPerDay: 3                // 날마다 최근 이만큼만, 나머지는 「나머지 N판 보기」로 접음 (점검 12번)
  },

  /* ---------- 공유와 이미지 저장 (기획서 3-4, 4장, 7-1) ----------
   * 모바일: 기기 공유 바텀시트 / PC: 링크 복사 + "링크 복사 완료!" (카카오 SDK 안 씀)
   * {score} {level} {relief} {menu} {target} 는 실제 값으로 바뀜 */
  SHARE: {
    title: '오늘도 다짐',
    resultText: '오늘의 {target}, 마늘처럼 다졌어요. 화 {relief}% 풀고 {score}점! 저녁은 {menu}.',
    copiedToast: '링크 복사 완료!',
    // 메뉴 카드 이미지 (px): 메뉴명, 한 줄 PS, 점수
    card: {
      width: 1080, height: 1600, pad: 84, radius: 56,
      menuArtHeight: 520,
      font: { eyebrow: 40, menuGroup: 34, menu: 96, ps: 42, score: 120, unit: 48, meta: 36, foot: 30 },
      lineGap: 1.45
    }
  },

  /* ---------- 문구 ---------- */
  TEXT: {
    hint: {                      // 플레이 화면 아래 안내 [폰, PC] — 레벨 조작법(mode)마다
      default: ['마늘을 터치', 'Space'],
      hold: ['꾹 눌렀다가 초록에서 떼기', 'Space 길게'],
      alt: ['왼쪽·오른쪽 번갈아 터치', '← →'],
      timing: ['박자에 맞춰 터치', 'Space'],
      mash: ['마구 터치', 'Space'],
      aim: ['굴러다니는 조각을 콕', '마우스 클릭']
    },
    board: {                     // 순위 시트 — 서버 순위(online)와 이 기기 기록(local)
      onlineTitle: '이번 달 순위', localTitle: '내 최고 기록',
      onlineNote: '모두의 이번 달 최고 점수 · 한 기기당 가장 높은 한 판',
      localNote: '이 기기에서 한 판들을 점수 순서로 보여 줘요 · 동점이면 먼저 한 판이 위<br>지금은 순위 서버에 닿지 못해 이 기기 기록만 보여요',
      onlineMe: '내 순위', localMe: '이번 달 최고',
      onlineRank: '이번 달 전체 {n}위'
    },
    tagline: '퇴근길에 쌓인 화를 마늘에 풀고, 끝까지 다진 만큼 오늘의 저녁 메뉴를 받는 게임',
    levelDone: 'CLEAR!',                     // 다 다졌을 때 점수 장면 제목
    timeUp: '시간 끝!',                      // 시간 안에 못 다졌을 때 — FAIL 없이 다진 만큼 점수 (개선 방향 ①)
    nextLabel: '다음',
    skipHint: '탭하면 바로 시작',
    critical: '크리티컬!',
    maxCombo: 'MAX COMBO',
    ko: 'K.O.!',
    koSub: '오늘의 {target}, 완전히 다졌다!',
    partial: '{n}% 다짐',
    partialSub: '조금 남았지만 오늘은 여기까지',
    koDefault: '화'                         // 화나게 한 것을 안 골랐을 때 막대 이름칸
  },

  /* ---------- 효과음 (src/assets/sounds/) ----------
   * 파일이 없으면 짧은 기본음으로 대신함 */
  SOUND: {
    ext: 'mp3',
    files: [],                   // 실제로 넣은 효과음 파일 이름만. 비어 있으면 요청하지 않음(모든 소리는 RHYTHM.voices 합성)
    fallbackTone: { freq: 160, seconds: 0.07, volume: 0.18 }
  },

  /* ---------- 그래픽 (기획서 7-2) ---------- */
  ASSETS: {
    imageDir: 'src/assets/images/',
    soundDir: 'src/assets/sounds/',
    extensions: ['svg', 'webp', 'png'],   // 이 순서로 찾아보고, 없으면 index.html 안의 임시 그래픽 사용
    // 실제로 넣은 그림 파일 이름만 적는다. 여기 없는 이름은 요청하지 않고 바로 임시 그래픽을 씀
    // (없는 파일을 찾느라 실패 요청 약 78개가 나던 것을 없앰 — 설계 9-2). 파일을 넣으면 여기에도 추가
    available: [
      'garlic-stage0', 'garlic-stage1', 'garlic-stage2', 'garlic-stage3', 'garlic-stage4',
      'tool-auto-mixer', 'tool-auto-mixer-back', 'tool-auto-mixer-front',
      'tool-hand-mixer', 'tool-hand-mixer-back', 'tool-hand-mixer-front',
      'tool-mortar', 'tool-mortar-back', 'tool-mortar-front',
      'tool-knife', 'tool-fist', 'tool-fork', 'tool-board',
      'mascot-idle', 'mascot-happy', 'mascot-sleep',
      'menu-toast', 'menu-gamjatang', 'menu-friedrice', 'menu-pasta', 'menu-gambas', 'menu-kimchi',   // 메뉴 10종 (그래픽 점검 4차, 2026-11-29)
      'menu-samgyetang', 'menu-tteokbokki', 'menu-bossam', 'menu-chicken'
    ],
    // 같은 그림을 여러 이름이 함께 쓸 때: 이름 → 실제 파일 이름 (칼·주먹·포크 레벨의 도마)
    aliases: { 'tool-knife-back': 'tool-board', 'tool-fist-back': 'tool-board', 'tool-fork-back': 'tool-board' },
    // 임시 그래픽도 없으면 이름 글자(예: "포크")를 띄움
    fallbackToText: true
  }
};
