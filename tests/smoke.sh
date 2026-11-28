#!/bin/bash
# 한 판 자동 시험 실행기. 사용: tests/smoke.sh [--lv=N] [--motion=off|device] [--sound=off] [--lazy] [--pause] [--mute] [--nearly]
# 로컬 서버(python3 -m http.server 8765 --bind 127.0.0.1)가 켜져 있어야 한다.
# ego 실행기는 명령줄 인자·환경 변수를 받지 못해서, 옵션을 스크립트 맨 앞에 붙여 넘긴다.
LV=null; MOTION=on; SOUND=on; LAZY=false; PAUSE=false; MUTE=false; NEARLY=false; CPU=1; URL=http://127.0.0.1:8765/
for a in "$@"; do
  case "$a" in
    --lv=*) LV="${a#--lv=}" ;;
    --motion=*) MOTION="${a#--motion=}" ;;
    --sound=*) SOUND="${a#--sound=}" ;;
    --lazy) LAZY=true ;;
    --pause) PAUSE=true ;;
    --mute) MUTE=true ;;
    --nearly) NEARLY=true ;;
    --cpu=*) CPU="${a#--cpu=}" ;;
    --url=*) URL="${a#--url=}" ;;
  esac
done
DIR="$(cd "$(dirname "$0")" && pwd)"
OUT=$( { echo "const OPTS = { url: '$URL', lv: $LV, motion: '$MOTION', sound: '$SOUND', lazy: $LAZY, pause: $PAUSE, mute: $MUTE, nearly: $NEARLY, cpu: $CPU };"; cat "$DIR/smoke.js"; } | ego-browser nodejs 2>&1 )
echo "$OUT" | grep -v '^\[ego' | tail -5
# 그림 파일은 하나당 200KB 이하 (설계 9-2)
BIG=$(find "$DIR/../src/assets/images" -size +200k)
if [ -n "$BIG" ]; then echo "FAIL 200KB 넘는 그림: $BIG"; exit 1; fi
echo "$OUT" | grep -q '^PASS$'
