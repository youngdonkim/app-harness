#!/usr/bin/env bash
# web-preview.sh — 만들고 있는 Flutter 앱을 브라우저로 실행해 두고, 고칠 때마다 바로 반영해 본다.
#
# 왜 필요한가
# - 폰이나 시뮬레이터가 없어도 화면을 보며 고칠 수 있다. 윈도우 노트북과 아이폰만 있는 사람도 된다.
# - 고친 것이 1초 안팎에 화면에 들어간다 (2026-12-22 실측: 처음 실행하기 26초, 다시 불러오기 0.7초).
#
# 고치는 동안 보는 용도다. 폰 확인을 대신하지 않는다 — 키보드·뒤로 가기·공유 창·알림·권한 창은 폰과 다르다.
# 웹으로 출시하는 것도 아니다. web/ 폴더는 이 스크립트가 없을 때만 만들고 git에 올리지 않는다.
#
# 쓰는 법 (프로젝트 최상위 폴더에서):
#   .claude/scripts/web-preview.sh start      실행하고 주소를 알려 준다 (이미 실행 중이면 그 주소만)
#       --dart-define KEY=VALUE               앱에 넘긴다. 여러 번 쓸 수 있다.
#       --port <번호>                         기본은 3460부터 비어 있는 첫 번호
#   .claude/scripts/web-preview.sh reload     고친 코드를 삽입한다 (핫 리로드 — 보던 화면이 그대로 남는다)
#   .claude/scripts/web-preview.sh restart    앱을 처음부터 다시 그린다 (핫 리스타트 — provider 초기값·main()을 고쳤을 때)
#   .claude/scripts/web-preview.sh phone      지금 모습을 따로 만들어 같은 와이파이의 폰 브라우저로 열 주소를 준다 (35초쯤)
#       고친 뒤에는 phone을 다시 돌리고 폰에서 새로고침한다. --dart-define을 똑같이 쓸 수 있다.
#       같은 와이파이의 누구나 열 수 있으니 공용 와이파이에서는 쓰지 않고, 다 보면 stop 한다.
#   .claude/scripts/web-preview.sh status     떠 있는지와 주소
#   .claude/scripts/web-preview.sh stop       이 스크립트가 실행한 것만 끈다 (phone도 함께)
#
# start로 실행한 주소는 브라우저 한 곳에서만 연다 — 두 곳에서 열면 reload가 멈추고 앱이 꺼진다 (2026-12-22 실측).
# 그래서 폰용은 따로 만든다.
#
# 문구는 lib/l10n/app_ko.arb를 고친다. app_localizations_ko.dart는 다시 만들어져 고친 것이 사라진다.
# 패키지를 더하거나 서체·그림을 넣었으면 stop 뒤 start로 다시 실행한다.
# 기록은 build/web-preview/에 남는다 (build/는 git 제외).
#
# 맥 기본 bash 3.2와 윈도우 Git Bash에서 돌도록 썼다.

set -uo pipefail

usage() { sed -n '2,30p' "$0"; }
case "${1:-}" in -h|--help) usage; exit 0 ;; esac

ROOT=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "git 저장소 안에서 돌려야 한다." >&2; exit 64; }
cd "$ROOT" || exit 64
[ -f pubspec.yaml ] || { echo "pubspec.yaml이 없다. 앱 코드는 3단계에서 생긴다." >&2; exit 64; }
command -v fvm >/dev/null 2>&1 || PATH="$HOME/fvm/bin:$PATH"

DIR=build/web-preview
CMD="$DIR/keys"; LOG="$DIR/run.log"; URLF="$DIR/url"; PORTF="$DIR/port"
PPORTF="$DIR/phone-port"; PPIDF="$DIR/phone-pid"

busy() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }              # 그 번호를 누가 쓰고 있나
up() { [ -f "$PORTF" ] && [ -f "$URLF" ] && busy "$(cat "$PORTF")"; }   # 우리가 실행한 것이 돌고 있나
phone_up() { [ -f "$PPORTF" ] && [ -f "$PPIDF" ] && kill -0 "$(cat "$PPIDF")" 2>/dev/null && busy "$(cat "$PPORTF")"; }
free_port() { local p=$1; while busy "$p"; do p=$((p + 1)); done; echo "$p"; }
lines() { wc -l < "$LOG" | tr -d ' '; }

lan_ip() {
  local i ip
  if command -v ipconfig >/dev/null 2>&1 && [ "$(uname -s)" = Darwin ]; then
    for i in $(route -n get default 2>/dev/null | awk '/interface:/{print $2}') en0 en1; do
      ip=$(ipconfig getifaddr "$i" 2>/dev/null) && [ -n "$ip" ] && { echo "$ip"; return; }
    done
  else
    powershell.exe -NoProfile -Command "(Get-NetIPConfiguration | Where-Object {\$_.IPv4DefaultGateway} | Select-Object -First 1).IPv4Address.IPAddress" 2>/dev/null | tr -d '\r'
  fi
}

make_web() { # 앱 폴더에서 바로 flutter create를 돌리면 lib/main.dart 같은 샘플 파일까지 생긴다 — 임시 폴더에서 만들어 web/만 옮긴다
  [ -f web/index.html ] && return 0
  local tmp name
  name=$(sed -n 's/^name:[[:space:]]*//p' pubspec.yaml | head -1 | tr -d '\r')
  tmp="$DIR/create"; rm -rf "$tmp"; mkdir -p "$tmp"
  fvm flutter create --platforms=web --no-pub --project-name "$name" "$tmp/app" > "$DIR/create.log" 2>&1 \
    || { echo "web/ 폴더를 만들지 못했다. 로그: $DIR/create.log" >&2; exit 1; }
  cp -R "$tmp/app/web" web && printf '*\n' > web/.gitignore
  rm -rf "$tmp"
}

warn_firebase() {
  grep -qE '^[[:space:]]+firebase_core:' pubspec.yaml || return 0
  echo "주의: Firebase가 붙은 앱이다. 웹용 Firebase 설정이 없으면 화면이 뜨지 않는다 — 그때는 연결한 폰이나 시뮬레이터로 본다." >&2
}

start() {
  local port="" defs=() i
  while [ $# -gt 0 ]; do
    case "$1" in
      --port) port="${2:?--port 뒤에 번호}"; shift 2 ;;
      --dart-define) defs+=("--dart-define=${2:?--dart-define 뒤에 KEY=VALUE}"); shift 2 ;;
      *) echo "모르는 옵션: $1" >&2; exit 64 ;;
    esac
  done
  if up; then echo "이미 떠 있다. 옵션을 바꾸려면 stop 뒤 다시 start."; cat "$URLF"; return 0; fi
  [ -f lib/main_dev.dart ] || { echo "lib/main_dev.dart가 없다. 앱 기본 구조(3단계 초기 설정)가 먼저다." >&2; exit 64; }
  if [ -n "$port" ]; then busy "$port" && { echo "$port 번은 다른 프로그램이 쓰고 있다." >&2; exit 1; }
  else port=$(free_port 3460); fi
  warn_firebase
  [ -f env/dev.json ] && defs+=("--dart-define-from-file=env/dev.json")
  mkdir -p "$DIR"; make_web
  rm -f "$URLF"; : > "$CMD"; : > "$LOG"; echo "$port" > "$PORTF"
  # 뒤에서 도는 flutter run에 나중에 r·R·q를 누를 수 있게, 파일에 덧붙인 글자를 입력으로 흘려 넣는다.
  # (윈도우에서는 이름 있는 파이프를 flutter가 읽지 못해 tail을 쓴다.)
  ( trap '' HUP
    tail -n 0 -f "$CMD" 2>/dev/null | {
      fvm flutter run -d web-server --web-hostname 127.0.0.1 --web-port "$port" \
        -t lib/main_dev.dart ${defs[@]+"${defs[@]}"} > "$LOG" 2>&1
      echo "__끝남__" >> "$LOG"
      exec < /dev/null; echo >> "$CMD"   # 입력을 흘려 넣던 tail은 받는 쪽을 닫은 뒤 한 번 더 써야 함께 끝난다
    } ) > /dev/null 2>&1 < /dev/null &
  for i in $(seq 1 180); do
    grep -q "is being served at" "$LOG" && break
    grep -q "__끝남__" "$LOG" && break
    sleep 1
  done
  if ! grep -q "is being served at" "$LOG"; then
    echo "실행하지 못했다. 로그: $LOG" >&2; tail -20 "$LOG" >&2; printf q >> "$CMD"; rm -f "$PORTF"; exit 1
  fi
  echo "http://127.0.0.1:$port" > "$URLF"
  echo "떴다 (${i}초)."; cat "$URLF"
}

phone() {
  local defs=() port ip py i
  while [ $# -gt 0 ]; do
    case "$1" in
      --dart-define) defs+=("--dart-define=${2:?--dart-define 뒤에 KEY=VALUE}"); shift 2 ;;
      *) echo "모르는 옵션: $1" >&2; exit 64 ;;
    esac
  done
  [ -f lib/main_dev.dart ] || { echo "lib/main_dev.dart가 없다. 앱 기본 구조(3단계 초기 설정)가 먼저다." >&2; exit 64; }
  py=$(command -v python3 || command -v python) || { echo "파이썬이 없다 — 2단계 시안 도구와 함께 설치한다." >&2; exit 3; }
  ip=$(lan_ip); [ -n "$ip" ] || { echo "이 컴퓨터의 와이파이 주소를 찾지 못했다. 와이파이 연결을 확인한다." >&2; exit 3; }
  warn_firebase
  [ -f env/dev.json ] && defs+=("--dart-define-from-file=env/dev.json")
  mkdir -p "$DIR"; make_web
  if ! .claude/scripts/build-lock.sh fvm flutter build web -t lib/main_dev.dart --no-wasm-dry-run --output "$DIR/phone" \
       ${defs[@]+"${defs[@]}"} > "$DIR/phone.log" 2>&1; then
    echo "빌드 실패. 로그: $DIR/phone.log" >&2; tail -20 "$DIR/phone.log" >&2; exit 1
  fi
  if phone_up; then port=$(cat "$PPORTF"); echo "새로 만들었다. 폰에서 새로고침한다."
  else
    port=$(free_port 3560)
    nohup "$py" -m http.server "$port" --bind 0.0.0.0 --directory "$DIR/phone" > /dev/null 2>&1 < /dev/null &
    echo $! > "$PPIDF"; echo "$port" > "$PPORTF"
    for i in 1 2 3 4 5 6 7 8 9 10; do busy "$port" && break; sleep 0.5; done
    phone_up || { echo "폰용 주소를 열지 못했다." >&2; exit 1; }
    echo "폰을 같은 와이파이에 연결하고 폰 브라우저에서 아래 주소를 연다."
  fi
  echo "http://$ip:$port"
}

press() { # press <글자> <끝났을 때 나오는 말>
  up || { echo "떠 있지 않다. 먼저 start." >&2; exit 3; }
  local n i new
  n=$(lines); printf '%s' "$1" >> "$CMD"
  for i in $(seq 1 60); do
    new=$(tail -n +"$((n + 1))" "$LOG")
    if printf '%s\n' "$new" | grep -q "$2 application in"; then
      printf '%s\n' "$new" | grep "$2 application in" | tail -1; return 0
    fi
    if printf '%s\n' "$new" | grep -q "Recompile complete"; then
      echo "새 코드로 만들었다. 지금 열린 브라우저 화면이 없으니, 열면 고친 모습이 나온다."; return 0
    fi
    if printf '%s\n' "$new" | grep -qE "Try again after fixing|rejected|[Ff]ailed to|: Error: "; then
      sleep 1; echo "반영하지 못했다:" >&2; tail -n +"$((n + 1))" "$LOG" | tail -20 >&2; return 1
    fi
    if printf '%s\n' "$new" | grep -q "__끝남__"; then
      echo "앱이 꺼졌다. 브라우저를 한 곳만 열어 두고 start로 다시 실행한다. 로그: $LOG" >&2; rm -f "$PORTF" "$URLF"; return 1
    fi
    sleep 0.5
  done
  echo "30초 안에 끝나지 않았다. 로그: $LOG" >&2; return 1
}

stop() {
  if phone_up; then kill "$(cat "$PPIDF")" 2>/dev/null; echo "폰용 주소를 껐다."; fi
  rm -f "$PPIDF" "$PPORTF"
  up || { echo "고치면서 보는 화면은 떠 있지 않다."; rm -f "$PORTF" "$URLF"; return 0; }
  local port i; port=$(cat "$PORTF")
  printf q >> "$CMD"
  for i in $(seq 1 20); do busy "$port" || break; sleep 0.5; done
  if busy "$port"; then echo "10초 안에 꺼지지 않았다. 로그: $LOG" >&2; return 1; fi
  rm -f "$PORTF" "$URLF"; echo "껐다."
}

case "${1:-}" in
  start) shift; start "$@" ;;
  reload) press r Reloaded ;;
  restart) press R Restarted ;;
  phone) shift; phone "$@" ;;
  status)
    if up; then echo "떠 있다."; cat "$URLF"; else echo "떠 있지 않다."; fi
    if phone_up; then echo "폰용: http://$(lan_ip):$(cat "$PPORTF")"; fi ;;
  stop) stop ;;
  *) usage; exit 64 ;;
esac
