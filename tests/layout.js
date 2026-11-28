/* 화면 겹침 시험 — 폰 크기 5가지 × 6레벨에서 플레이 화면 요소끼리 겹치거나 화면 밖으로 나가는지 잼.
 * 사용: tests/layout.sh (로컬 서버 http://127.0.0.1:8765 필요). 겹친 화면은 OPTS.shots 폴더에 스크린샷.
 * 배경: 2026-11-29 짧은 화면(사파리 주소창·SE)에서 게이지·음표 줄이 단계 이름을 덮음 — 390×844에서만 보던 시험이 놓침 */
const SIZES = [[360, 640, '안드로이드 소형'], [375, 667, '아이폰 SE'], [390, 664, '아이폰 사파리(주소창)'], [390, 844, '아이폰 14'], [430, 932, '아이폰 프로맥스']];
const task = await taskSpace("다짐 겹침 시험 " + Date.now(), { profileId: "Default" });
const page = task.page("p1");
await page.cdp("Network.enable"); await page.cdp("Network.setCacheDisabled", { cacheDisabled: true });
const lines = []; let bad = 0;
try {
  for (const [w, h, nm] of SIZES) {
    await page.cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: true });
    for (let lv = 1; lv <= 6; lv++) {
      await page.goto(OPTS.url + "?lv=" + lv, { timeout: 20000 });
      await page.waitForFunction(() => typeof Game !== 'undefined' && Game.state.phase === 'home', undefined, { timeout: 10000 });
      await page.evaluate(() => { Game.resetPlays && Game.resetPlays(); Game.start(); Game.pickTarget('상사'); });
      await page.waitForFunction(() => Game.state.phase === 'play', undefined, { timeout: 8000 });
      await page.evaluate(async () => { for (let i = 0; i < 14; i++) { Game.tap(performance.now(), i % 2 ? 'L' : 'R', { x: .5, y: .6, touch: true }); await new Promise(r => setTimeout(r, 110)); } });
      const hit = await page.evaluate(() => {
        const vis = el => el && !el.hidden && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' && +getComputedStyle(el).opacity > 0.05;
        const box = sel => { const el = document.querySelector(sel); if (!vis(el)) return null; const b = el.getBoundingClientRect(); return b.width && b.height ? b : null; };
        const E = { 게이지: '#holdBar', 음표줄: '#lane', 단계이름: '#stageName', 진행막대: '.hud2', 안내: '#s-play .hint', 콤보: '#combo', 남은시간: '.hud:not(.hud2)', 무대: '#stage' };
        const B = {}; for (const k in E) B[k] = box(E[k]);
        const pairs = [['게이지', '단계이름'], ['게이지', '진행막대'], ['음표줄', '단계이름'], ['음표줄', '진행막대'], ['단계이름', '진행막대'], ['진행막대', '안내'], ['콤보', '남은시간'], ['무대', '단계이름'], ['무대', '진행막대'], ['남은시간', '무대']];
        const out = [];
        for (const [a, b] of pairs) { const A = B[a], C = B[b]; if (A && C) { const oy = Math.min(A.bottom, C.bottom) - Math.max(A.top, C.top), ox = Math.min(A.right, C.right) - Math.max(A.left, C.left); if (oy > 1 && ox > 1) out.push(a + '↔' + b + ' ' + Math.round(oy) + 'px'); } }
        for (const k in B) if (B[k] && B[k].bottom > innerHeight + 1) out.push(k + ' 화면 밖 ' + Math.round(B[k].bottom - innerHeight) + 'px');
        return out;
      });
      if (hit.length) { bad++; if (OPTS.shots) await page.screenshot({ path: OPTS.shots + `/${w}x${h}-L${lv}.png` }); }
      lines.push(`${nm} ${w}x${h} L${lv}: ${hit.length ? hit.join(' / ') : 'OK'}`);
    }
  }
} finally { await task.finish({ keep: [] }); }
console.log(lines.join('\n'));
console.log(bad ? 'FAIL 겹침 ' + bad + '/30 화면' : 'PASS 30/30 화면');
