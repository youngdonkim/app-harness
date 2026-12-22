#!/bin/bash
# harness-fetch.sh — 하네스 원본(GitHub main)을 임시 폴더에 받고, 복사해도 되는 원본인지 검사한다. project-init 스킬이 부른다.
#
# 쓰는 법 (하네스를 설치할 폴더 안에서):
#   harness-fetch.sh                      GitHub에서 새로 받는다. 어디서 받을지는 이 프로젝트의 .claude/harness-version이 정한다
#   harness-fetch.sh --repo <소유자/저장소>   받을 저장소를 직접 정한다(fork, 원본 바꾸기)
#   harness-fetch.sh --check <폴더>         방금 임시 폴더에 받아 둔 사본을 그대로 쓸 수 있는지 검사한다
#   harness-fetch.sh --clean <폴더>         다 쓴 사본을 지운다
#
# 되면 네 줄을 낸다(project-init이 이 앞부분 줄을 읽는다 — 바꾸면 그 스킬도 같이 고친다):
#   원본: <임시 폴더 절대 경로>
#   repo=<소유자/저장소>      ← 버전 기록 파일에 그대로 쓴다
#   commit=<커밋 12자리>      ← 버전 기록 파일에 그대로 쓴다
#   기록: 처음 적용 | 보통 동기화 | 원본 바꾸기 — … | 이전 원본에서 넘어오는 첫 동기화 — …
# 안 되면 「멈춤: <이유>」
# 종료 코드: 0 됨 · 1 조건이 안 맞아 멈춤 · 2 쓰는 법 · 4 어느 원본에서 받을지 사람이 골라야 함
#
# 왜 늘 새로 받나: 컴퓨터에 둔 하네스 폴더는 고치던 중이거나 낡았을 수 있다. 그것을 복사하면 버전 기록 파일의 commit=이
#   실제로 복사한 내용과 달라지고, 다음 동기화가 「낡은 파일」과 「프로젝트가 고친 파일」을 못 가린다.
#   GitHub main에서 갓 받은 사본이면 그럴 일이 없고, 하네스 폴더를 따로 갖고 있지 않아도 된다.
# 맥 기본 bash 3.2에서 돈다.

set -uo pipefail

DEFAULT_REPO="youngdonkim/app-harness"
SKILL="payload/.claude/skills/project-init/SKILL.md"
FLUTTER="payload/.claude/skills/store-release/SKILL.md"   # 있어야 이 하네스다(웹 하네스도 payload/ 구조가 같다)

say() { printf '%s\n' "$*"; }
stop() { local rc=$1; shift; say "멈춤: $*"; exit "$rc"; }
usage() { sed -n '4,8p' "$0" >&2; exit 2; }

# 주소든 이름이든 「소유자/저장소」로 줄인다. 모양이 아니면 실패
repo_name() {
  local r=$1
  r=${r#https://github.com/}; r=${r#git@github.com:}; r=${r#ssh://git@github.com/}; r=${r%/}; r=${r%.git}
  printf '%s' "$r" | grep -qE '^[A-Za-z0-9][A-Za-z0-9-]*/[A-Za-z0-9._-]+$' || return 1
  printf '%s' "$r"
}

# 임시 폴더 안인가 — 사람이 고치는 하네스 폴더를 원본으로 쓰거나 지우지 않게 하는 울타리
in_temp() {
  local root
  for root in "${TMPDIR:-/tmp}" /tmp /var/folders; do
    root=$(cd "$root" 2>/dev/null && pwd -P) || continue
    case "$1" in "$root"/*) return 0 ;; esac
  done
  return 1
}

# 사본이 온전한가 — 이 하네스이고, main이고, 고친 것이 없는가. 아니면 이유를 낸다
copy_problem() {
  local d=$1
  # 윈도우에서는 git이 C:/…로 답한다 — 글자가 아니라 같은 폴더인지로 비교한다
  [ "$(cd "$(git -C "$d" rev-parse --show-toplevel 2>/dev/null || echo /없음)" 2>/dev/null && pwd -P)" = "$d" ] || { say "git 저장소의 최상위 폴더가 아님: $d"; return; }
  [ -f "$d/$SKILL" ] && [ -f "$d/$FLUTTER" ] || { say "이 하네스(Flutter 버전 app-harness)가 아님: $d"; return; }
  [ "$(git -C "$d" symbolic-ref -q --short HEAD)" = main ] || { say "main 브랜치가 아님: $d"; return; }
  [ -z "$(git -C "$d" status --porcelain)" ] || { say "받은 뒤 고친 파일이 있음: $d"; return; }
}

temp_copy() {   # 인자로 받은 폴더 → 임시 폴더 안의 절대 경로
  local d
  d=$(cd "$1" 2>/dev/null && pwd -P) || stop 1 "폴더가 없음: $1"
  in_temp "$d" || stop 1 "임시 폴더에 받은 사본이 아님: $d — 인자 없이 불러 새로 받으세요"
  printf '%s' "$d"
}

MODE=fetch ARG="" WANT=""
while [ $# -gt 0 ]; do
  case "$1" in
    --check) MODE=check; ARG=${2:-}; [ -n "$ARG" ] || usage; shift 2 ;;
    --clean) MODE=clean; ARG=${2:-}; [ -n "$ARG" ] || usage; shift 2 ;;
    --repo) [ -n "${2:-}" ] || usage; WANT=$(repo_name "$2") || stop 2 "저장소 이름이 아님: $2 (소유자/저장소)"; shift 2 ;;
    *) usage ;;
  esac
done

export GIT_TERMINAL_PROMPT=0   # 비공개 fork에서 아이디를 묻느라 멈춰 서지 않게

if [ "$MODE" = clean ]; then
  SRC=$(temp_copy "$ARG") || { say "$SRC"; exit 1; }
  why=$(copy_problem "$SRC"); [ -z "$why" ] || stop 1 "지우지 않음 — $why"
  [ "$(git -C "$SRC" rev-parse HEAD)" = "$(git -C "$SRC" rev-parse -q --verify refs/remotes/origin/main)" ] \
    || stop 1 "지우지 않음 — GitHub에 없는 커밋이 있음: $SRC"
  rm -rf -- "$SRC"
  case "$(basename "$(dirname "$SRC")")" in app-harness-src.*) rmdir "$(dirname "$SRC")" 2>/dev/null ;; esac
  say "삭제: $SRC"
  exit 0
fi

# 이 프로젝트의 버전 기록. 하네스 저장소 자신의 기록은 프로젝트 기록이 아니다
TOP=$(git rev-parse --show-toplevel 2>/dev/null) || TOP=$PWD
REC="$TOP/.claude/harness-version"; HAS=no REC_REPO="" REC_COMMIT="" SELF_ORIGIN=no
if [ -f "$REC" ] && [ ! -f "$TOP/$SKILL" ]; then
  HAS=yes
  REC_REPO=$(repo_name "$(sed -n 's/^repo=//p' "$REC" | head -1)") || REC_REPO=""
  REC_COMMIT=$(sed -n 's/^commit=//p' "$REC" | head -1 | grep -E '^[0-9a-f]{7,40}$')
  grep -q '^origin=self' "$REC" && SELF_ORIGIN=yes
fi

if [ "$MODE" = check ]; then
  SRC=$(temp_copy "$ARG") || { say "$SRC"; exit 1; }
  why=$(copy_problem "$SRC"); [ -z "$why" ] || stop 1 "$why"
  REPO=$(repo_name "$(git -C "$SRC" config --get remote.origin.url)") || stop 1 "GitHub에서 받은 사본이 아님: $SRC"
  remote=$(git -C "$SRC" ls-remote origin refs/heads/main 2>/dev/null | cut -f1)
  [ -n "$remote" ] || stop 1 "GitHub의 $REPO main을 조회하지 못함 — 인터넷 연결을 확인하세요"
  [ "$(git -C "$SRC" rev-parse HEAD)" = "$remote" ] || stop 1 "GitHub main과 다른 커밋임 — 인자 없이 불러 새로 받으세요"
  if [ "$(git -C "$SRC" rev-parse --is-shallow-repository)" = true ]; then   # 이전 버전을 꺼내려면 이력이 다 있어야 한다
    git -C "$SRC" fetch -q --unshallow origin main 2>/dev/null || stop 1 "하네스 이력을 다 받지 못함 — 인터넷 연결을 확인하세요"
  fi
else
  REPO=$WANT
  [ -n "$REPO" ] || { [ "$SELF_ORIGIN" = no ] && REPO=$REC_REPO; }
  [ -n "$REPO" ] || REPO=$DEFAULT_REPO
  # 기록을 따라 fork에서 받는 중이면, 받지 못했을 때 혼자 기본 원본으로 바꾸지 않는다 — 프로젝트를 다른 하네스로 덮게 된다
  RC=1 HINT=""
  if [ -z "$WANT" ] && [ "$REPO" != "$DEFAULT_REPO" ]; then
    RC=4; HINT=" — 이 프로젝트의 버전 기록이 가리키는 원본입니다. $DEFAULT_REPO 로 옮길지 사람에게 묻고, 옮기면 --repo $DEFAULT_REPO 로 다시 부르세요"
  fi
  T=$(mktemp -d "${TMPDIR:-/tmp}/app-harness-src.XXXXXX") || stop 1 "임시 폴더를 만들지 못함"
  T=$(cd "$T" && pwd -P); SRC="$T/app-harness"
  if ! err=$(git clone -q --branch main --single-branch "https://github.com/$REPO.git" "$SRC" 2>&1); then
    rm -rf -- "$T"; say "$err"; stop $RC "$REPO 를 GitHub에서 받지 못함$HINT"
  fi
  why=$(copy_problem "$SRC"); [ -z "$why" ] || { rm -rf -- "$T"; stop $RC "$REPO 는 Flutter 버전 app-harness가 아님$HINT"; }
fi

if [ "$HAS" = no ]; then STATE="처음 적용"
elif [ "$SELF_ORIGIN" = yes ]; then STATE="이전 원본에서 넘어오는 첫 동기화 — 프로젝트가 하네스 원본을 겸하던 기록(origin=self)"
elif [ -z "$REC_COMMIT" ]; then STATE="이전 원본에서 넘어오는 첫 동기화 — 기록에 commit= 값이 없음"
elif ! git -C "$SRC" merge-base --is-ancestor "$REC_COMMIT" HEAD 2>/dev/null; then
  STATE="이전 원본에서 넘어오는 첫 동기화 — 기록의 커밋 $REC_COMMIT 이 $REPO 이력에 없음"
elif [ "$REC_REPO" != "$REPO" ]; then STATE="원본 바꾸기 — ${REC_REPO:-기록 없음} 에서 $REPO 로"
else STATE="보통 동기화"
fi

# 윈도우의 파일 도구는 /tmp/…를 모른다 — Git Bash와 둘 다 아는 C:/… 모양으로 낸다
command -v cygpath >/dev/null 2>&1 && SRC=$(cygpath -m "$SRC")
say "원본: $SRC"
say "repo=$REPO"
say "commit=$(git -C "$SRC" rev-parse --short=12 HEAD)"
say "기록: $STATE"
