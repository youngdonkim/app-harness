#!/usr/bin/env bash
# kstyle-tools-check.sh — idea-to-mvp 2단계(K-스타일 하네스로 화면을 그림)가 쓰는 도구를 확인한다. 읽기만 한다(아무것도 설치하지 않는다).
#
# K-스타일 스크립트는 파이썬 + Pillow + Playwright(chromium을 channel="chrome"으로 부름 → 구글 크롬이 설치돼 있어야 함) + 인터넷(빙 이미지·폰트)을 쓴다.
# 준비·가져오기 스크립트(kstyle-run.mjs)는 Node 18 이상과 Claude Code 명령줄(claude — 플러그인 등록·자율 구동)을 쓴다.
# Flutter·Xcode·Android Studio는 여기서 보지 않는다 — 3단계 시작(개발환경 준비)에서 본다.
# 쓰는 법: bash .claude/scripts/kstyle-tools-check.sh        # 없는 것마다 설치하는 명령을 한 줄씩 낸다. 늘 exit 0
# K-스타일 스크립트·compare.py·scope-css.py는 PATH의 python3로 돈다 → 이 검사도 `command -v python3`가 가리키는 그 파이썬만 본다(공용 환경 harness-py는 보지 않는다).
PY="$(command -v python3 || true)"
WIN=0; case "$(uname -s)" in MINGW*|MSYS*) WIN=1 ;; esac   # 윈도우 길: idea-to-mvp references/windows.md
# 윈도우에는 이름만 있고 앱 스토어를 여는 가짜 python3가 있다 — 실제로 도는 것만 친다
[ -n "$PY" ] && ! "$PY" -c "" >/dev/null 2>&1 && PY=""
miss=0
say() { printf '%-14s %-6s %s\n' "$1" "$2" "$3"; }
if [ -z "$PY" ]; then
  [ "$WIN" = 1 ] && how="idea-to-mvp references/windows.md의 파이썬 줄대로 설치한다" || how="macOS는 Xcode 명령줄 도구나 Homebrew(brew install python)로 설치한다"
  say "python3" "없음" "$how"; miss=1
else
  say "python3" "있음" "$PY ($("$PY" --version 2>&1))"
  "$PY" -c "import PIL" 2>/dev/null && say "Pillow" "있음" "" || { say "Pillow" "없음" "$PY -m pip install pillow   (externally-managed 오류면 python3 -m pip install --user --break-system-packages pillow 또는 pipx·가상환경을 PATH 앞에 둔다)"; miss=1; }
  "$PY" -c "import playwright" 2>/dev/null && say "Playwright" "있음" "" || { say "Playwright" "없음" "$PY -m pip install playwright   (크롬 채널을 쓰므로 playwright install은 필요 없다)"; miss=1; }
fi
chrome=""
for c in "/Applications/Google Chrome.app" "$HOME/Applications/Google Chrome.app"; do [ -d "$c" ] && chrome="$c"; done
for c in "${PROGRAMFILES:-}/Google/Chrome/Application/chrome.exe" "${LOCALAPPDATA:-}/Google/Chrome/Application/chrome.exe"; do [ -f "$c" ] && chrome="$c"; done
[ -z "$chrome" ] && command -v google-chrome >/dev/null 2>&1 && chrome="$(command -v google-chrome)"
if [ -n "$chrome" ]; then say "Google Chrome" "있음" "$chrome (스크립트가 화면을 찍는 데만 씀)"; else say "Google Chrome" "없음" "https://www.google.com/chrome 에서 설치 (웹을 보는 용도가 아니라 화면 찍기용 — K-스타일이 chromium을 channel=\"chrome\"으로 부른다)"; miss=1; fi
# Node — PATH의 node가 18 이상이면 된다. 없으면 fnm(idea-to-mvp 3-0-foundation.md §2.2와 같은 Node 버전 관리 도구)으로 받는 길을 알린다.
NODE="$(command -v node || true)"
if [ -n "$NODE" ] && "$NODE" -e 'process.exit(+process.versions.node.split(".")[0] >= 18 ? 0 : 1)' 2>/dev/null; then
  say "Node" "있음" "$NODE ($("$NODE" -v))"
else
  FNM="$(command -v fnm || { [ -x "$HOME/.local/share/fnm/fnm" ] && echo "$HOME/.local/share/fnm/fnm"; } || true)"
  if [ -n "$FNM" ]; then
    say "Node" "없음" "PATH에 18 이상 없음 — $FNM install 22 뒤 kstyle-run.mjs를 '$FNM exec --using=22 -- node .claude/scripts/kstyle-run.mjs …'로 부른다"
  else
    say "Node" "없음" "brew install fnm && fnm install 22 (Homebrew가 없으면 3-0-foundation.md §2.2의 fnm 받기, 윈도우는 winget install --id Schniz.fnm -e), 그 뒤 'fnm exec --using=22 -- node …'로 부른다"
  fi
  miss=1
fi
command -v claude >/dev/null 2>&1 && say "claude" "있음" "$(command -v claude)" || { say "claude" "없음" "Claude Code 명령줄 — 데스크톱 앱만 쓰면 없을 수 있다. Claude Code 공식 설치 안내대로 명령줄을 설치한다 (플러그인 등록과 자율 구동에 필요)"; miss=1; }
curl -sfI --max-time 5 https://www.bing.com >/dev/null 2>&1 && say "인터넷" "있음" "" || { say "인터넷" "안 됨" "사진 검색(빙)·폰트를 받으려면 인터넷이 필요하다"; miss=1; }
[ "$miss" = 0 ] && echo "K-스타일에 필요한 도구는 다 있습니다."
exit 0
