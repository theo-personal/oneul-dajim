# 자동 시험

1. 로컬 서버: `python3 -m http.server 8765 --bind 127.0.0.1`
2. 한 판 시험: `tests/smoke.sh` — 봇이 6레벨을 끝까지 치고 `PASS`/`FAIL`과 결과 한 줄을 찍는다
3. 옵션: `--lv=N`(그 레벨부터), `--motion=off`(흔들림 끄기), `--sound=off`, `--lazy`(마지막 레벨을 반만 치기), `--cpu=4`(CPU 4배 느리게 — 끊긴 프레임 수 slowFrames 출력)

ego 브라우저(ego lite)가 켜져 있어야 한다. 시험 중에는 브라우저 저장(캐시)을 꺼서 고친 파일을 매번 새로 받는다.
