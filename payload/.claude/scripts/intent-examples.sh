#!/usr/bin/env bash
# intent-examples.sh — 1단계 인터뷰 예시 4개를 브라우저로 열 수 있게 하고, 목록 주소와 첫 안내문에 붙일 링크 네 줄을 낸다.
#
# 왜 필요한가
# - 채팅에서 HTML 파일 링크를 누르면 그려진 화면이 아니라 HTML 코드가 보인다.
# - 파일 카드로 보내면 서비스 이름 대신 파일 이름과 용량이 보인다.
#   그래서 이 컴퓨터에서만 열리는 로컬 서버(127.0.0.1)로 예시 폴더 하나를 보여 준다.
# - 채팅의 localhost 링크를 눌러도 내장 브라우저에서 열리지 않은 일이 있다(실측 2026-12-23).
#   그래서 첫 주소(/)에 예시 4개의 목록을 두고, AI가 그 주소를 내장 브라우저로 직접 연다.
#
# 쓰는 법 (프로젝트 폴더 안에서):
#   .claude/scripts/intent-examples.sh start     서버를 켜고 「목록: 주소」 한 줄과 「- [서비스명 — 한 줄 설명](주소)」 네 줄을 낸다 (이미 켜져 있으면 줄만)
#   .claude/scripts/intent-examples.sh status    켜져 있는지와 주소
#   .claude/scripts/intent-examples.sh stop      이 프로젝트가 켠 서버만 끈다
#
# 포트: 3470부터 비어 있는 첫 번호. 다른 프로젝트가 이미 쓰고 있으면 다음 번호로 간다.
# 끄기: stop을 잊어도 마지막으로 연 뒤 3시간이 지나면 스스로 꺼진다.
# 기록: 임시 폴더에 둔다. 프로젝트에는 아무것도 남기지 않는다.
# 종료 코드: 0 됨 · 3 파이썬이 없음(파일 카드로 대신 보낸다) · 1 켜지 못함 · 64 쓰는 법
#
# 맥 기본 bash 3.2와 윈도우 Git Bash에서 돌도록 썼다.

set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd) || exit 1
PAGES="$HERE/../skills/idea-to-mvp/references/intent-examples"
[ -d "$PAGES" ] || { echo "예시 폴더가 없다: $PAGES" >&2; exit 1; }
PAGES=$(cd "$PAGES" && pwd)
STATE="${TMPDIR:-/tmp}/harness-intent-examples-$(id -u 2>/dev/null || echo 0)-$(printf '%s' "$PAGES" | cksum | cut -d' ' -f1)"
PIDF="$STATE/pid"; PORTF="$STATE/port"

busy() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
up() { [ -f "$PIDF" ] && [ -f "$PORTF" ] && kill -0 "$(cat "$PIDF")" 2>/dev/null && busy "$(cat "$PORTF")"; }

links() { # 이름과 설명은 각 HTML의 제목(h1)과 한 줄 설명(lead)에서 읽는다 — 두 곳에 따로 적지 않는다
  local port f name lead
  port=$(cat "$PORTF")
  echo "목록: http://localhost:$port/"
  for f in "$PAGES"/*.html; do
    name=$(sed -n 's/.*<h1>\(.*\)<\/h1>.*/\1/p' "$f" | head -1)
    lead=$(sed -n 's/.*<p class="lead">\(.*\)<\/p>.*/\1/p' "$f" | head -1)
    echo "- [$name — $lead](http://localhost:$port/$(basename "$f"))"
  done
}

find_python() { # 윈도우에는 이름만 있고 앱 스토어를 여는 가짜 python3가 있어, 실제로 도는 것만 고른다
  local p
  for p in python3 python; do
    command -v "$p" >/dev/null 2>&1 && "$p" -c 'import http.server' >/dev/null 2>&1 && { echo "$p"; return 0; }
  done
  return 1
}

start() {
  local py port i
  if up; then links; return 0; fi
  py=$(find_python) || { echo "파이썬이 없어 켜지 못했다. 예시 HTML을 파일 카드로 보낸다." >&2; exit 3; }
  mkdir -p "$STATE" && chmod 700 "$STATE" || exit 1
  port=3470; while busy "$port"; do port=$((port + 1)); done
  nohup "$py" -c '
import functools, glob, http.server, os, re, sys, threading, time
folder, port = sys.argv[1], int(sys.argv[2])
last = [time.time()]
def pick(pattern, text):
    m = re.search(pattern, text, re.S)
    return m.group(1).strip() if m else ""
def index():  # 이름과 설명, 색은 각 예시에서 읽는다
    style, items = "", ""
    for path in sorted(glob.glob(os.path.join(folder, "*.html"))):
        with open(path, encoding="utf-8") as f:
            text = f.read()
        style = style or pick(r"<style>(.*?)</style>", text)
        items += "<a class=\"item\" href=\"/%s\"><h2>%s</h2><p>%s</p></a>" % (
            os.path.basename(path), pick(r"<h1>(.*?)</h1>", text), pick(r"<p class=\"lead\">(.*?)</p>", text))
    return ("<!doctype html><html lang=\"ko\"><head><meta charset=\"utf-8\">"
        "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>인터뷰 예시 4개</title><style>" + style +
        ".item{display:block;background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:20px 16px;margin-bottom:12px;color:inherit;text-decoration:none}"
        ".item:hover,.item:focus-visible{border-color:var(--accent)}.item h2{margin:0 0 4px}.item p{margin:0}"
        "</style></head><body><main class=\"page\"><h1>인터뷰 예시 4개</h1>"
        "<p class=\"lead\">이름을 누르면 한두 문장이 어떻게 정리되는지 볼 수 있습니다.</p>" + items + "</main></body></html>").encode("utf-8")
class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        last[0] = time.time()
        if self.path.split("?")[0] != "/":
            return super().do_GET()
        body = index()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()
    def log_message(self, *args):
        pass
def watch():
    while time.time() - last[0] < 3 * 3600:
        time.sleep(60)
    os._exit(0)
threading.Thread(target=watch, daemon=True).start()
http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Handler, directory=folder)).serve_forever()
' "$PAGES" "$port" > "$STATE/log" 2>&1 < /dev/null &
  echo $! > "$PIDF"; echo "$port" > "$PORTF"
  for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do busy "$port" && break; sleep 0.25; done
  up || { echo "켜지 못했다. 로그: $STATE/log" >&2; rm -f "$PIDF" "$PORTF"; exit 1; }
  links
}

case "${1:-}" in
  start) start ;;
  status) if up; then echo "켜져 있다."; links; else echo "꺼져 있다."; fi ;;
  stop)
    if up; then kill "$(cat "$PIDF")" 2>/dev/null; echo "껐다."; else echo "이미 꺼져 있다."; fi
    rm -f "$PIDF" "$PORTF" ;;
  -h|--help) sed -n '2,20p' "$0" ;;
  *) sed -n '2,20p' "$0" >&2; exit 64 ;;
esac
