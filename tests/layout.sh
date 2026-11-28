#!/bin/bash
# 화면 겹침 시험 실행기. 사용: tests/layout.sh [--url=…] [--shots=절대경로 폴더]
URL=http://127.0.0.1:8765/; SHOTS=""
for a in "$@"; do case "$a" in --url=*) URL="${a#--url=}" ;; --shots=*) SHOTS="${a#--shots=}" ;; esac; done
DIR="$(cd "$(dirname "$0")" && pwd)"
OUT=$( { echo "const OPTS = { url: '$URL', shots: '$SHOTS' };"; cat "$DIR/layout.js"; } | ego-browser nodejs 2>&1 )
echo "$OUT" | grep -v '^\[ego'
echo "$OUT" | grep -q '^PASS'
