# 그림·효과음 전면 개편 실행 계획 (E 단계)

> **실행하는 사람에게:** 필수 보조 스킬 — superpowers:subagent-driven-development(권장) 또는 superpowers:executing-plans로 작업 단위마다 진행. 단계는 체크 칸(`- [ ]`)으로 추적.

**목표:** 플레이 화면을 「만화 액션 K.O. + 즙·레벨별 색」으로 바꿔, 때릴 때마다 속 시원하게 보이고 들리게 한다.

**구조:** 숫자·색·문구는 `src/config.js`에 새 칸으로 더하고, `game.js`는 상태(K.O. 체력)만, `view.js`·`style.css`·`src/assets/images/*.svg`가 모습과 소리를 맡는다. 단계마다 크롬에 띄워 사용자에게 보여 준 뒤 다음으로 넘어간다.

**기술:** 순수 HTML·CSS·JS(빌드 없음), Web Audio 합성, SVG 그림 파일, 글꼴 Google Fonts(Jua + Black Han Sans).

**설계:** `docs/superpowers/specs/2026-11-19-graphic-overhaul-design.md` (근거 `docs/그래픽-레퍼런스-2026-11-19.md`, 시안 `mockups/style-2026-11-19.html` A + B의 즙·색)

## 지켜야 할 조건 (모든 작업 공통)

- 빌드 도구·npm·라이브러리 없음. 글꼴만 예외: Black Han Sans 추가
- 숫자(색·크기·시간·개수)는 `config.js`에만. `game.js`는 상태만 바꾼다
- 외곽선 색 `#1c1410`, 큰 그림 6px·작은 그림 4px 느낌, 그림자는 단색 한 겹
- 그림 파일 이름 `대상-상태.svg`(`docs/그래픽-목록.md` 규칙), 파일 하나 200KB 이하
- 파일이 없으면 `index.html` 안 임시 그림 → 그것도 없으면 이름 글자 (깨지지 않게)
- 잔인함 금지: 즙은 크림·노랑, 피·상처 표현 없음. 상대는 「다치지 않는 장난감」 톤
- 외부 그림·효과음 내려받기 없음. 전부 직접 그리고 합성
- 게임 규칙·난이도 숫자(taps·timeLimit·판정 창·power)는 바꾸지 않는다
- 브랜치 `feature/lv3-mortar-timing`에서 이어서 작업(main 직접 커밋 금지), 커밋은 작업마다

## 놓치기 쉬운 상황 (시험으로 묶어 둔 것)

1. **흔들림 끄기 / 기기의 동작 줄이기** — 켜면 흔들림·섬광·집중선 번쩍임이 약해져야 한다 → 작업 1·7의 시험
2. **소리 끔** — 음악·타격음·K.O. 소리가 하나도 나지 않고, 예약된 음악도 남지 않아야 한다 → 작업 6의 시험
3. **판 도중 앱 벗어남(일시정지) → 돌아옴** — 음악이 멈췄다가 3·2·1 뒤 같은 박자로 다시 붙어야 한다(판정 박자와 어긋나면 안 됨) → 작업 6의 시험
4. **덜 다지고 끝난 판** — K.O.!가 뜨지 않고 「○○% 다짐」, 결과 화면의 화 % 숫자와 막대가 같은 값 → 작업 2의 시험
5. **그림 파일이 일부만 있을 때** — 목록에 있는 것만 요청하고, 없는 것은 임시 그림으로, 실패 요청 0건 → 작업 3·7의 시험

---

### 작업 0: 다시 쓸 수 있는 자동 시험 파일

**파일:**
- 만들기: `tests/smoke.js` (ego-browser로 실행, 게임이 불러오지 않는 개발용 파일)
- 만들기: `tests/README.md` (실행법 3줄)

**주고받는 것:**
- 만드는 것: `node`가 아니라 `ego-browser nodejs tests/smoke.js [--lv=N] [--motion=off] [--sound=off]` 로 실행. 끝에 한 줄 JSON 출력 `{ cleared, ms, pageErrors, failedRequests, popupsShown, ko, angerEnd }`, 조건을 못 지키면 실패 코드로 끝남
- 이전 대화의 봇과 같은 방식: 페이지 안 `window.__T`에 기록하고 `waitForFunction`(최대 120초)으로 기다림(한 번의 evaluate 15초 제한 회피). ego 작업 공간 프로필은 `Default`(개인 폴더)

- [ ] **1단계: 시험 조건 적기** — 기본 실행에서 단정할 것: `cleared === 6`, `pageErrors === 0`, `popupsShown >= 6`(미션·점수 팝업이 `getComputedStyle(...).display !== 'none'`인 순간을 셈). `failedRequests`는 출력만(작업 7에서 0으로 단정)
- [ ] **2단계: 지금 코드에서 실행** — `ego-browser nodejs tests/smoke.js` → 기대: `cleared 6`, `pageErrors 0`, `failedRequests` 약 78
- [ ] **3단계: 일부러 깨 보기** — `#overlay[data-panel="clear"] #pClear` 표시 규칙을 잠시 지우고 실행 → `popupsShown` 조건으로 실패 코드가 나는지 확인 → 되돌리고 다시 통과 확인
- [ ] **4단계: 저장** — `git add tests && git commit -m "test: 한 판 자동 시험 파일(완주·오류·팝업 표시·실패 요청 수)"`

---

### 작업 1: 바탕 — 글꼴·레벨별 배경·집중선·섬광·큰 의성어

**파일:**
- 고치기: `index.html` (글꼴 링크에 `Black+Han+Sans`, `#s-play` 안에 `<div class="burst" id="burst"></div>`, 홈 소리 버튼 옆 `#motionBtn`)
- 고치기: `src/config.js` — `LEVELS` 각 항목에 `bg: ['#색1', '#색2']`, `word: '쿵!!'` / 새 칸 `LOOK` / `MOTION`
- 고치기: `src/view.js` — `renderLevel`, `renderTap`, `renderJudge`, `altTap`, `aimStab`, `renderHome`
- 고치기: `src/style.css`

**주고받는 것:**
- 만드는 것(config):
  - 레벨별 `bg`·`word`: 1 라임→초록 「위이잉!」, 2 하늘→청록 「드르륵!」, 3 주황→빨강 「쿵!!」, 4 노랑→주황 「탁탁탁!」, 5 진홍→자주 「퍽!!」, 6 보라→남색 「콕!」
  - `LOOK: { outline: '#1c1410', burstMs, flashMs, wordMs, wordTilt }`
  - `MOTION: { storageKey: 'motion', reducedScale }` — 끄면 흔들림·섬광 세기에 `reducedScale` 곱
- 만드는 것(view): `burst(strength)` — 0~1, 집중선 진하게 + 흰 섬광 한 번. 부르는 곳: 판정 perfect(1), good(0.5), 러시 진입(1), 레벨 완주(1), 연타 레벨 일반 탭(0.3)
- 만드는 것(view): `bigWord(text, strength)` — 화면 가운데 큰 의성어(Black Han Sans, 노랑 채움 + 외곽선 + 단색 그림자, `wordTilt`만큼 기울임). 지금의 작은 `.pop` 글자 중 타격 의성어를 이것으로 바꿈(판정 글자 「완벽」「좋아」는 그대로 작게 유지)
- 만드는 것(style): `#s-play` 배경 = `--bg1`·`--bg2` 방사형 그라데이션 + 옅은 집중선(`repeating-conic-gradient`), `renderLevel`이 레벨의 `bg`로 두 변수를 설정
- 만드는 것: `#app[data-motion="reduced"]` — 흔들림·섬광 약하게. `@media (prefers-reduced-motion: reduce)`에서도 같은 규칙

- [ ] **1단계: 시험 조건 추가** — `tests/smoke.js`에 단정: 레벨마다 `#s-play`의 `--bg1`이 이전 레벨과 다르다(6개 서로 다름), 첫 타격 뒤 `.big-word`가 한 번 이상 보인다, `--motion=off`로 실행하면 `#app[data-motion="reduced"]`
- [ ] **2단계: 실행해 실패 확인** — 기대: 배경색 조건에서 실패
- [ ] **3단계: 구현** — 위 「만드는 것」대로
- [ ] **4단계: 실행해 통과 확인** — 기본 실행 + `--motion=off` 실행 둘 다 통과, `cleared 6`, `pageErrors 0`
- [ ] **5단계: 크롬 CPU 4배 느리게로 한 판** — 끊김 없는지 눈으로(크롬 개발자 도구 성능 탭)
- [ ] **6단계: 크롬에 띄워 사용자에게 보여 주기** — `open -a "Google Chrome" "http://127.0.0.1:8765/?lv=3"` 등 2~3개 레벨, 사용자 확인 뒤 다음 작업
- [ ] **7단계: 저장** — `design: 레벨별 배경·집중선·섬광·큰 의성어 + 흔들림 끄기`

---

### 작업 2: K.O. 막대 — 화 게이지를 상대 체력으로

**파일:**
- 고치기: `index.html` — `#s-play` 맨 위에 `<div class="ko-bar"><b id="koName"></b><div class="gauge"><div id="koBar"></div></div><span>K.O.</span></div>`, 아래쪽 화 막대(`#angerBar` 줄) 삭제, `#overlay`에 `#pKo` 패널
- 고치기: `src/config.js` — `ANGER` 칸 설명 갱신, `TEXT.ko: 'K.O.!'`, `TEXT.partial: '{n}% 다짐'`, `TIMING.koSeconds`
- 고치기: `src/game.js` — 화가 줄어드는 때
- 고치기: `src/view.js` — `renderAnger` → `renderKo`, 새 `knockout()`

**주고받는 것:**
- 만드는 것(game): `angerShare(lv) -> number` = `lv.relief / 모든 레벨 relief 합 × C.ANGER.start` (합 107을 100으로 환산 — 6개 모두 다 다지면 정확히 0)
- 바꾸는 것(game): 진행이 바뀔 때마다(탭·판정·누르기·돌리기·찌르기의 공통 지점) `run.anger = levelStartAnger - angerShare(lv) × taps / lv.taps` 후 `View.renderKo(run.anger, run.target)`. `clear()`의 한 번에 깎던 줄(현재 game.js 520줄 근처)은 이 계산과 같은 값으로 정리. 헛손질로 진행이 줄면 막대도 되돌아감
- 만드는 것(view): `renderKo(anger, target)` — 막대 비율 `anger / C.ANGER.start`, 이름칸에 `target`(없으면 「화」)
- 만드는 것(view): `knockout(done: boolean, percent: number)` — `done`이면 화면 가득 「K.O.!」 `TIMING.koSeconds` 동안, 아니면 「{n}% 다짐」. 6레벨 끝(마지막 `clear`) 뒤 결과 화면 전에 한 번
- 이름표: 마늘 위 `#angerTag`는 작은 스티커로 남김(크기만 줄임)

- [ ] **1단계: 시험 조건 추가** — 기본 완주 판: `angerEnd === 0`, `ko === true`. `--lv=6` 처럼 중간 시작 판 또는 일부러 덜 치는 판(`--lazy`: 마지막 레벨에서 탭 절반만): `ko === false`, 결과 화면 화 % = `100 − angerEnd`(반올림)과 일치
- [ ] **2단계: 실행해 실패 확인** — 기대: `angerEnd` 약 0이 아닌 값 또는 `#koBar` 없음으로 실패
- [ ] **3단계: 구현**
- [ ] **4단계: 실행해 통과 확인** — 두 경우 모두
- [ ] **5단계: 크롬에 띄워 보여 주기** — 마지막 레벨 끝의 K.O.! 장면을 사용자에게
- [ ] **6단계: 저장** — `feat: 화 게이지를 위쪽 K.O. 막대로 — 칠 때마다 깎이고 마지막 한 방에 K.O.!`

---

### 작업 3: 마늘 5단계 그림 + 즙 방울·얼룩 + 「있는 그림 파일 목록」

**파일:**
- 만들기: `src/assets/images/garlic-stage0.svg` ~ `garlic-stage4.svg` (찡그림 → 놀람 → 어질어질 → 울상 → 눈 X)
- 고치기: `src/config.js` — `ASSETS.available: ['garlic-stage0', …]`(그림을 더할 때마다 이 목록에 추가), `FX.juice: { perfect, good, mash, aim }`(방울 수), `FX.stainMax`
- 고치기: `src/view.js` — `probe(name)`은 `C.ASSETS.available`에 없는 이름이면 요청 없이 바로 없음 처리. 새 `juice(count)`, `stain()`
- 고치기: `src/style.css` — `.juice`(크림·노랑 방울이 사방으로), `.stain`(도마·절구 위 얼룩, 레벨 바뀌면 `renderLevel`이 비움)
- 고치기: `docs/그래픽-목록.md` — 새 파일 체크

**주고받는 것:**
- 만드는 것: `ASSETS.available` — 이후 작업 4·5가 그림을 더할 때마다 이 목록에 이름 추가
- 지금의 `.crumb`(조각)는 유지하고 `.juice`를 더함. 얼룩은 레벨 동안 최대 `stainMax`개까지 쌓임

- [ ] **1단계: 시험 조건 추가** — 그림 요청 중 실패 0건(`failedRequests`에서 `.svg|.webp|.png`만 셈), `#target img`의 `src`가 `garlic-stage` 파일, 레벨 안에서 `.stain` 1개 이상 → 다음 레벨 시작 때 0개
- [ ] **2단계: 실행해 실패 확인**
- [ ] **3단계: 그림 5개 그리고 목록·즙·얼룩 구현** — 파일 크기 `ls -l`로 200KB 이하 확인
- [ ] **4단계: 실행해 통과 확인**
- [ ] **5단계: 크롬에 띄워 보여 주기** — 5단계 표정을 나란히 볼 수 있게 `mockups/garlic-faces.html`(임시 비교 화면) 함께
- [ ] **6단계: 저장** — `design: 표정 있는 마늘 5단계 + 마늘즙·얼룩 + 있는 그림만 찾기`

---

### 작업 4: 도구 6종 그림 파일

**파일:**
- 만들기: `src/assets/images/tool-<key>.svg` 와 겹 구조가 필요한 도구의 `-back`/`-front` (지금 `toolLayers`가 찾는 이름 그대로: `tool-auto-mixer(-back/-front)`, `tool-hand-mixer(-back/-front)`, `tool-mortar(-back/-front)`, `tool-knife`, `tool-fist`, `tool-fork`, 도마는 지금 임시 그림이 쓰는 이름 확인 후 같은 규칙)
- 고치기: `src/config.js` `ASSETS.available`, `docs/그래픽-목록.md`

**주고받는 것:**
- 쓰는 것: 작업 3의 `ASSETS.available`
- 그림 안의 움직이는 부분(공이 높이 `--pestle`, 칼 위치, 포크 위치)은 지금 CSS 변수 그대로 따르도록 그림의 기준점(viewBox)을 지금 임시 그림과 같게

- [ ] **1단계: 시험 조건 추가** — 레벨마다 `.layer.tool img`가 있다(글자 대체 아님), 그림 실패 요청 0
- [ ] **2단계: 실행해 실패 확인**
- [ ] **3단계: 그리기** — 외곽선·원색, 파일당 200KB 이하
- [ ] **4단계: 실행해 통과 + 리듬 레벨 맞는 순간 확인** — `--lv=3`, `--lv=4`에서 공이가 바닥에 닿는 화면 순간과 판정 박자가 그대로(시험의 perfect 판정 수가 작업 전과 같은지 비교)
- [ ] **5단계: 크롬에 띄워 보여 주기**
- [ ] **6단계: 저장** — `design: 도구 6종 만화풍 그림 파일`

---

### 작업 5: 팝업·고르기·홈·결과·마스코트·메뉴 외곽선

**파일:**
- 만들기: `src/assets/images/mascot-default.svg`, `mascot-result.svg`, `mascot-end.svg`, `logo.svg` (지금 코드가 찾는 이름을 `grep -n "mascot\|logo" src/view.js`로 확인해 그대로)
- 고치기: `src/style.css` — 미션·점수 팝업(굵은 테두리·기울어진 제목), 고르기 보기(말풍선), 홈 로고
- 고치기: `index.html` 메뉴 임시 그림 10개(`sym-menu-*`)에 외곽선 `stroke="#1c1410"`만 더함 — 색은 그대로
- 고치기: `src/config.js` `ASSETS.available`

**주고받는 것:**
- 결과 화면은 지금의 밤 창문·크림 카드 유지(일부러 대비). 마스코트만 「후련하게 웃는 마늘」

- [ ] **1단계: 시험 조건 추가** — 홈·결과에서 마스코트 `img`가 보임, 결과 카드 이미지 저장(`share.js`)이 오류 없이 끝남
- [ ] **2단계: 실행해 실패 확인**
- [ ] **3단계: 구현**
- [ ] **4단계: 실행해 통과 확인**
- [ ] **5단계: 크롬에 띄워 보여 주기** — 홈·고르기·팝업·결과 4장
- [ ] **6단계: 저장** — `design: 팝업·고르기·홈 만화풍, 결과는 따뜻한 저녁 유지`

---

### 작업 6: 소리 — 겹친 타격음·징·K.O.·레벨별 반복 음악

**파일:**
- 고치기: `src/config.js` — `RHYTHM.voices`에 `ko`, `ding`(징), `rushIn`, `bass`, `lead` 추가 / 새 칸 `IMPACT: { perfect: [...], good: [...], mash: [...] }`(겹칠 악기 이름·세기) / 새 칸 `MUSIC: { <레벨 key>: { bpm 또는 차트 박자 사용, drum: 'x.x.', bass: [음 높이…], lead: [음 높이…], volume } }` / `SOUND.files: []`(있는 효과음 파일 목록, 지금은 비어 있음)
- 고치기: `src/view.js` Sound — `impact(kind)`, `music.start(levelKey, offsetSeconds)`, `music.stop()`. `load(name)`은 `SOUND.files`에 없으면 요청하지 않음(효과음 파일 실패 요청 제거)
- 고치기: `src/game.js` — `scheduleGroove()`가 바탕 드럼 대신 `View.music(...)` 예약을 부름. 카운트(딸깍 + 하나·둘·셋·넷)는 유지

**주고받는 것:**
- 리듬 레벨(3·4): 음악 박자 = 차트의 `beat`, 같은 오디오 시계(`Sound.schedule`의 지연 보정 그대로)로 예약 → 판정 박자와 어긋나지 않음
- 나머지 레벨: 레벨별 `bpm`으로 배경 음악만
- 일시정지·레벨 끝·판 끝: `Sound.stopAll()`로 음악까지 멈춤. 재개 때 `elapsed()` 기준으로 다시 예약(지금 `scheduleGroove`와 같은 방식)

- [ ] **1단계: 시험 조건 추가** — `tests/smoke.js`가 `AudioContext`를 감싸 예약된 소리 수를 셈: 기본 실행에서 레벨마다 음악 예약 > 0, `--sound=off`에서 예약 0. 일시정지(`visibilitychange` 흉내) 뒤 재개하면 남은 예약 시각이 차트 박자 격자(`countIn×beat + i×beat`)에 ±5ms 안
- [ ] **2단계: 실행해 실패 확인**
- [ ] **3단계: 구현**
- [ ] **4단계: 실행해 통과 확인**
- [ ] **5단계: 크롬에 띄워 들려 드리기** — 소리는 사용자 귀로만 판단 가능, 3·4레벨 박자감 확인 요청
- [ ] **6단계: 저장** — `feat: 겹친 타격음·징·K.O. 소리와 레벨별 반복 음악(리듬 레벨은 판정 박자와 같은 시계)`

---

### 작업 7: 마무리 — 동작 줄이기·성능·실패 요청 0·원작 비교

**파일:**
- 고치기: `tests/smoke.js` — `failedRequests === 0` 단정으로 올림
- 만들기: `docs/비교-원작-vs-개선.png`(원작 태그 `original-2f3b0f3` 화면과 지금 화면 나란히, 포트폴리오 F 재료)
- 고치기: `docs/기획서.md` 맨 위 「개인 사본 변경」 목록에 E 단계 한 줄, `docs/개선-방향-2026-11-18.md` 9장 표에 E 완료

- [ ] **1단계: 시험 조건 강화** — `failedRequests === 0`, 모든 그림 파일 200KB 이하(`find src/assets/images -size +200k` 결과 비어 있음)
- [ ] **2단계: 기본 / `--motion=off` / `--sound=off` 세 번 실행 → 모두 통과**
- [ ] **3단계: 크롬 CPU 4배 느리게로 한 판**
- [ ] **4단계: 원작 비교 캡처 만들기** — 원작은 `git worktree add`로 태그를 별도 작업 폴더에 꺼내 다른 포트로 띄움, 끝나면 폴더 정리
- [ ] **5단계: 사용자 폰 확인 여부 묻기** — 폰에서 열려면 미리보기 주소에 올려야 함 → 🚦 브리핑 후 승인받았을 때만 올림
- [ ] **6단계: 저장** — `docs: E 단계 완료 기록과 원작 비교 캡처`
