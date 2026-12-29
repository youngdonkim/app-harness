#!/bin/bash
# sync-main.sh — 「보내줘」 뒤 보내기와 그 앞뒤 일. 메인 세션만 부른다(서브 에이전트·서브 세션은 부르지 않는다).
#
# 쓰는 법 (프로젝트 안 어디서나 — 그 폴더의 최상위로 옮겨 앉아 돈다):
#   sync-main.sh status                              읽기만. 지금 위치와 보낼 것을 정해진 줄로
#   sync-main.sh catch-up                            GitHub main이 앞서 있으면 로컬에 합친다(rebase 안 씀)
#   sync-main.sh check [--phone]                     CI와 같은 검사 + 기기 스모크 + 문서 정합성. 통과하면 지금 모습을 적어 둔다
#   sync-main.sh send <메시지 파일>                   오너: GitHub main에 커밋 1개 / 팀원: team/<로그인> 브랜치 + PR
#   sync-main.sh merge-pr <N> [메시지 파일]           오너: CI 기다림 → squash merge → catch-up
#   sync-main.sh worktree-done <경로|브랜치> [--drop]  작업 폴더를 로컬 main에 합치고 지움(--drop: 태그를 남기고 폐기)
# 작업 폴더 열기는 명령 없이: git worktree add .claude/worktrees/<주제> -b wt/<주제> [origin/main]
#   origin/main을 붙이면 긴급 수정 폴더다 — 그 폴더에서 send가 되고, 본 폴더는 다음 catch-up으로 받는다.
#
# 마지막 줄(스킬이 이 앞부분 문구로 판단한다 — 바꾸면 sync-main 스킬도 같이 고친다):
#   status   보낼 것 없음 | 보낼 커밋 N개
#   catch-up 맞출 것 없음 | 따라잡음: … | 멈춤: 충돌 — <파일>
#   check    검사 결과: 통과 N · 건너뜀 M · 실패 K
#   send     같음: 로컬 <브랜치> = GitHub main = <sha> | PR: #N <주소> | 보낼 것 없음
#   merge-pr 합침: #N → main <sha>
#   worktree-done  합침: … | 버림: … — 되살리기: git switch -c <이름> drop/<브랜치>
#   멈출 때는 언제나 「멈춤: <이유>」
# 종료 코드: 0 됨 · 1 조건이 안 맞아 멈춤 · 2 쓰는 법 · 3 충돌(합치기를 시작하지 않음) · 5 검사·CI 실패
#
# 지키는 것:
#   - force push·reset --hard를 쓰지 않는다. 스크립트 안의 push는 no-main-push 훅이 보지 않는다(훅은 Bash 명령 줄만
#     본다) — 그래서 send의 조건이 곧 안전장치다.
#   - gh는 실행기(with-owner.sh)로 부른다. 키 값을 내지 않는다. 401·403·404는 다시 시도하지 않는다.
#   - 메시지에 Co-Authored-By·Generated with 줄이 있으면 보내지 않는다(사용자 결정).
# 테스트용 주입(스크래치 테스트 전용 — 평소에는 주지 않는다): SYNC_MAIN_ROLE=owner|team, SYNC_MAIN_LOGIN=<이름>.
#   역할을 주입하면 GitHub 조회를 건너뛰고, 팀원 길의 PR 부분도 건너뛴다.
# 맥 기본 bash 3.2에서 돈다.

set -uo pipefail

say() { printf '%s\n' "$*"; }
jq() { command jq "$@" | tr -d '\r'; }   # 윈도우용 jq가 줄 끝에 붙이는 \r을 제거한다
# fvm·fnm을 Homebrew 없이 설치하면 명령 경로(PATH)에 없다 — 설치된 위치를 뒤에 붙인다
PATH="$PATH:$HOME/fvm/bin:$HOME/.local/share/fnm"
NPM=npm; case "$(uname -s)" in MINGW*|MSYS*) NPM=npm.cmd ;; esac   # 윈도우의 fnm exec는 .cmd까지 적어야 npm을 찾는다
stop() { local rc=$1; shift; say "멈춤: $*"; exit "$rc"; }
usage() { sed -n '4,10p' "$SELF" >&2; exit 2; }

SELF=$(cd "$(dirname "$0")" && pwd -P)/$(basename "$0")
ORIG=$PWD
TOP=$(git rev-parse --show-toplevel 2>/dev/null) || stop 1 "git 저장소 안이 아님"
TOP=$(cd "$TOP" && pwd -P); cd "$TOP" || exit 1
GD=$(git rev-parse --path-format=absolute --git-common-dir)
MAIN_WT=$(cd "$(dirname "$GD")" && pwd -P)   # 본 폴더
ST="$GD/sync-main"; mkdir -p "$ST"
BR=$(git symbolic-ref -q --short HEAD || true)
RUNNER="$TOP/.claude/scripts/with-owner.sh"
HOOK="$TOP/.claude/hooks/auto-wip-commit.sh"
BL="$TOP/.claude/scripts/build-lock.sh"; [ -x "$BL" ] || BL=env
# auto-wip-commit.sh 4번과 같은 무늬 — 훅이 커밋에서 빼는 비밀 이름 파일
SECRET_RE='(^\.env$|/\.env$|^\.env\.|/\.env\.|\.key$|\.pem$|secret|credentials\.json$|id_rsa|id_ed25519|\.jks$|\.keystore$|(^|/)key\.properties$|service-?account[^/]*\.json$)'
MARK_RE='^[0-9a-f]+ chore: 코드 검토 반영( |$)'
CODE_RE='^(lib/|functions/src/|(android|ios)/.*\.(kt|java|swift)$)'   # 코드 검토 대상 — 안드로이드·iOS 전용 코드도 든다
PHONE_RE='^(lib|android|ios)/'   # 폰에서 달라질 수 있는 변경 — 보내기 전에 폰 화면을 확인한다(sync-main 스킬 4번)
FLUTTER_RE='^(lib/|test/|android/|ios/|pubspec\.|analysis_options\.yaml|tool/|integration_test/)'

from_orig() { case "$1" in /*) printf '%s' "$1" ;; *) printf '%s/%s' "$ORIG" "$1" ;; esac; }
short() { git rev-parse --short "$1"; }
ghr() { "$RUNNER" gh "$@"; }
has_origin() { git rev-parse -q --verify refs/remotes/origin/main >/dev/null; }
base() { if has_origin; then git merge-base origin/main HEAD; else git hash-object -t tree /dev/null; fi; }
dirty_files() { git -C "${1:-.}" status --porcelain | sed -E 's/^...//' | awk -F ' -> ' '{print $NF}'; }
# 내 쪽에서 바뀐 파일 — origin/main과 분기한 지점부터 지금 작업 트리까지(커밋 안 된 것·새 파일 포함)
changed() { { git diff --name-only "$(base)" --; git ls-files --others --exclude-standard; } | sort -u; }

fetch() {
  git remote get-url origin >/dev/null 2>&1 || return 1
  local out; out=$(GIT_TERMINAL_PROMPT=0 git fetch -q --prune origin 2>&1) && return 0
  case "$out" in *"not found"*|*401*|*403*|*404*) printf '  %s\n' "$out" >&2; return 1 ;; esac
  GIT_TERMINAL_PROMPT=0 git fetch -q --prune origin
}
fetch_or_stop() { fetch || stop 1 "GitHub에서 받아 오지 못함 — 원격이 없으면 '깃헙 연결해줘', 401·403이면 with-owner.sh --check"; }

# 자동 임시 저장 훅을 그 폴더에서 한 번 돌린다 — 비밀 이름 파일은 훅이 뺀다. 브랜치 없는 폴더는 훅이 건너뛴다.
snapshot() {
  type -P jq >/dev/null 2>&1 || stop 1 "jq가 없음 — github-connect ③"
  [ -x "$HOOK" ] || stop 1 "자동 임시 저장 훅이 없음 — $HOOK"
  jq -nc --arg c "${1:-$TOP}" '{cwd:$c}' | "$HOOK" 2>&1 | sed 's/^/  /'
}

# 작업 트리 모습(커밋 안 된 변경 포함) — 임시 색인에 git add -A → write-tree. 훅이 커밋한 뒤의 HEAD 트리와 같다.
shape() {
  local idx; idx=$(mktemp "$ST/idx.XXXXXX")
  cp "$(git rev-parse --git-path index)" "$idx" 2>/dev/null || : >"$idx"
  [ -s "$idx" ] || rm -f "$idx"
  GIT_INDEX_FILE=$idx git add -A >/dev/null 2>&1 && GIT_INDEX_FILE=$idx git write-tree
  rm -f "$idx"
}

# 코드 검토 표시(simplify·code-review를 마침): 대상 없음 | 됨 | 필요 — …  (셈에 ^origin/main — catch-up으로 들어온 남의 파일은 계산하지 않는다)
review_state() {
  local mark after
  changed | grep -qE "$CODE_RE" || { say "대상 없음"; return; }
  mark=$(git log origin/main..HEAD --no-merges --format='%H %s' 2>/dev/null | grep -E "$MARK_RE" | head -1 | cut -d' ' -f1)
  [ -n "$mark" ] || { say "필요 — 표시 없음 (코드 파일 $(changed | grep -cE "$CODE_RE")개)"; return; }
  after=$({ git log --no-merges --format= --name-only "$mark"..HEAD ^origin/main; dirty_files; } | grep -E "$CODE_RE" | sort -u | wc -l | tr -d ' ')
  [ "$after" = 0 ] && say "됨" || say "필요 — 표시 뒤 바뀐 파일 ${after}개"
}

# 역할: owner | team | none(쓰기 권한 없음) | unknown(조회 실패 — 팀원으로 다룬다)
role() {
  [ -n "${SYNC_MAIN_ROLE:-}" ] && { say "$SYNC_MAIN_ROLE"; return; }   # 테스트용 주입
  local repo perm
  repo=$(ghr repo view --json nameWithOwner --jq .nameWithOwner 2>/dev/null) || { say unknown; return; }
  perm=$(ghr api "repos/$repo" --jq '[.permissions.admin,.permissions.maintain,.permissions.push]|map(tostring)|join(" ")' 2>/dev/null) || { say unknown; return; }
  set -- $perm
  if [ "${1:-}" = true ] || [ "${2:-}" = true ]; then say owner; elif [ "${3:-}" = true ]; then say team; else say none; fi
}
login() {
  [ -n "${SYNC_MAIN_ROLE:-}" ] && { say "${SYNC_MAIN_LOGIN:-test}"; return; }   # 테스트용 주입
  ghr api user --jq .login 2>/dev/null
}

# 경로<TAB>브랜치(없으면 -) — 본 폴더(언제나 첫 항목) 빼고
wt_list() {
  git worktree list --porcelain | awk '
    /^worktree /{p=substr($0,10); b="-"; n++} /^branch /{b=substr($2,12)}
    /^$/{if (p!="" && n>1) print p "\t" b; p=""} END{if (p!="" && n>1) print p "\t" b}'
}

msg_check() {
  [ -f "$1" ] || stop 2 "메시지 파일 없음 — $1"
  local first bad; first=$(head -n1 "$1")
  [ -n "${first// /}" ] || stop 1 "메시지 첫 줄이 비었음"
  case "$first" in wip*) stop 1 "메시지 첫 줄이 wip로 시작함 — 새로 쓴다" ;; esac
  bad=$(grep -inE 'co-authored-by|generated with|🤖' "$1" | head -1)
  [ -z "$bad" ] || stop 1 "메시지에 AI 표시 줄 — $bad"
}
# 새 화면·새 허용·새로 받는 정보 — 더한 줄이 뺀 줄보다 많을 때만(옮기거나 이름만 바꾼 것은 뺀다)
exp_signals() {
  local d; d() { git diff -U0 "$1" -- "$2" 2>/dev/null | awk -v p="$3" '/^(\+\+\+|---)/{next} $0 ~ "^\\+.*" p {n++} $0 ~ "^-.*" p {n--} END{exit !(n>0)}'; }
  d "$1" lib 'GoRoute[(]' && echo "새 화면"
  { d "$1" android/app/src/main/AndroidManifest.xml 'uses-permission' || d "$1" ios/Runner/Info.plist 'UsageDescription'; } && echo "새 허용"
  [ -n "$(git diff -U0 --word-diff=porcelain "$1" -- mvp/policy.md 2>/dev/null | awk '/^@@/{t=0} /^[ +-]?\|/{t=1} /^\+[^+]/{if(t||/^\+\|/){print;exit}}')" ] && echo "새로 받는 정보"
  return 0
}
# 3단계가 끝난 앱의 큰 변화면 메시지에 「경험:」 줄이 있어야 한다(core-experience.md §1·§2). 작은 변화에는 묻지 않는다
exp_found() { grep -q '^3단계 끝:' mvp/kstyle/status.md 2>/dev/null && exp_signals origin/main | paste -sd, - | sed 's/,/, /g'; }
phone_check() {
  changed | grep -qE "$PHONE_RE" || return 0
  grep -qE '^(- )?폰 확인: *[^ ]' "$1" || stop 1 "메시지에 「폰 확인:」 줄 없음 — 앱 코드가 바뀌었으니 폰에서 화면을 보고 적는다(sync-main 스킬 4번)"
}
exp_check() {
  local s; s=$(exp_found); [ -n "$s" ] || return 0
  grep -qE '^(- )?경험: *[^ ]' "$1" || stop 1 "메시지에 「경험:」 줄 없음 — 큰 변화($s)라 사용자 경험이 달라졌는지 판단해 적는다(해당 없으면 「경험: 해당 없음 — 이유」)"
}
body_of() { local f; f=$(mktemp "$ST/body.XXXXXX"); tail -n +2 "$1" | sed '1{/^$/d;}' >"$f"; say "$f"; }

cmd_status() {
  local a b d s line p br n kind r
  fetch >/dev/null 2>&1 || say "받아 오기: 실패 — 아래 앞·뒤는 지난 값"
  if [ "$TOP" = "$MAIN_WT" ]; then say "위치: ${BR:-브랜치 없음} (본 폴더)"; else say "위치: ${BR:-브랜치 없음} (작업 폴더 ${TOP#$MAIN_WT/})"; fi
  if has_origin; then
    a=$(git rev-list --count origin/main..HEAD); b=$(git rev-list --count HEAD..origin/main)
    say "GitHub main 대비: 앞 $a · 뒤 $b"
  else a=$(git rev-list --count HEAD 2>/dev/null || echo 0); say "GitHub main 대비: 원격 main 없음"; fi
  d=$(dirty_files)
  say "커밋 안 된 파일: $(printf '%s' "$d" | grep -c . || true)"
  s=$(printf '%s\n' "$d" | grep -iE "$SECRET_RE" | grep -ivE '\.(example|sample|template)$' | paste -sd, - || true)
  say "훅이 뺀 파일: ${s:-없음}"
  say "코드 검토: $(review_state)"
  ! changed | grep -qE "$PHONE_RE" || say "폰 확인: 앱 코드가 바뀜 — 커밋 메시지에 「폰 확인:」 줄이 필요함"
  s=$(exp_found); [ -z "$s" ] || say "큰 변화: $s — 커밋 메시지에 「경험:」 줄이 필요함"
  if [ ! -f "$ST/checked" ]; then say "검사: 기록 없음"
  elif [ "$(cat "$ST/checked")" = "$(shape)" ]; then say "검사: 지난 통과 모습과 같음"; else say "검사: 지난 통과 모습과 다름"; fi
  s=$(changed | grep -E '^(firestore\.rules|firestore\.indexes\.json|storage\.rules|firebase\.json|functions/)' | paste -sd' ' - || true)
  say "백엔드: ${s:-없음}"
  say "작업 폴더:"
  line=$(wt_list)
  [ -n "$line" ] || say "   없음"
  while IFS=$'\t' read -r p br; do
    [ -n "$p" ] || continue
    n=$(dirty_files "$p" | grep -c . || true); p=$(cd "$p" 2>/dev/null && pwd -P || say "$p")
    case "$p" in "$MAIN_WT"/.claude/worktrees/*) kind="합칠 후보" ;; *) kind="보기용" ;; esac
    say "   ${p#$MAIN_WT/} ${br/#-/브랜치 없음} $([ "$n" = 0 ] && echo 깨끗함 || echo "바뀐 파일 $n") $kind"
  done <<EOF
$line
EOF
  r=$(role)
  case "$r" in owner) say "역할: 오너" ;; team) say "역할: 팀원" ;; none) say "역할: 쓰기 권한 없음 — 보내기 멈춤" ;;
    *) say "역할: 팀원 (권한 조회 실패 — 팀원으로 다룸)" ;; esac
  if has_origin && [ -z "$d" ] && [ "$(git rev-parse 'HEAD^{tree}')" = "$(git rev-parse 'origin/main^{tree}')" ]; then say "보낼 것 없음"
  else say "보낼 커밋 ${a}개"; fi
}

cmd_catchup() {
  local b out rc
  fetch_or_stop; has_origin || stop 1 "원격 main 없음"
  b=$(git rev-list --count HEAD..origin/main)
  [ "$b" = 0 ] && { say "맞출 것 없음"; exit 0; }
  snapshot
  [ -z "$(dirty_files)" ] || stop 1 "훅이 담지 못한 파일 — $(dirty_files | paste -sd, -) (status의 「훅이 뺀 파일」)"
  out=$(git merge-tree --write-tree --name-only HEAD origin/main 2>&1); rc=$?
  [ "$rc" = 0 ] || stop 3 "충돌 — $(printf '%s\n' "$out" | sed -n '2,/^$/p' | sed '/^$/d' | paste -sd, -)"
  git merge -q --no-edit origin/main || stop 1 "합치기 실패 — 위 git 출력"
  say "따라잡음: origin/main $(short origin/main) 합침 (받은 커밋 ${b}개)"
}

P=0; S=0; F=0; PHONE=0
pass() { say "통과: $1"; P=$((P + 1)); }
skip() { say "건너뜀: $1"; S=$((S + 1)); }
run() {
  local name=$1 log; shift; log=$(mktemp "$ST/log.XXXXXX")
  if "$@" >"$log" 2>&1; then pass "$name"; else say "실패: $name"; tail -n 20 "$log" | sed 's/^/  /'; F=$((F + 1)); fi
  rm -f "$log"
}
format_check() {   # git이 다루는 Dart 파일만 — `.`로 돌리면 pub get이 build/ios/에 다시 만드는 남의 패키지까지 검사해 늘 실패한다
  local f files=()
  while IFS= read -r -d '' f; do
    case "$f" in .*) continue ;; esac   # .claude/ 템플릿 등 숨김 폴더는 dart format도 건너뛴다
    [ -f "$f" ] && files+=("$f")
  done < <(git ls-files -z -co --exclude-standard -- '*.dart')
  [ "${#files[@]}" -gt 0 ] || return 0
  fvm dart format --output=none --set-exit-if-changed "${files[@]}"
}
smoke() {   # 기기 스모크 — 이 프로젝트 이름의 시뮬레이터만. 꺼져 있으면 켜지 않는다. USB 폰은 --phone일 때만.
  [ -d integration_test ] || return 0
  local name dev defs=() f
  name="$(basename "$MAIN_WT") 폰"
  if [ "$PHONE" = 1 ]; then
    dev=$(fvm flutter devices --machine 2>/dev/null | jq -r '[.[]|select((.targetPlatform|startswith("android")) and (.emulator|not))][0].id // empty')
  else
    dev=$(fvm flutter devices --machine 2>/dev/null | jq -r --arg n "$name" '[.[]|select(.name==$n)][0].id // empty')
  fi
  [ -n "$dev" ] || { skip "기기 스모크 — 기기 없음 ($([ "$PHONE" = 1 ] && echo "USB 안드로이드폰" || echo "「$name」 시뮬레이터가 없거나 꺼져 있음. 연결한 안드로이드폰으로 보려면 check --phone"))"; return 0; }
  for f in env/dev.json build/seed_login.json; do [ -f "$f" ] && defs+=("--dart-define-from-file=$f"); done
  run "기기 스모크 ($dev)" "$BL" fvm flutter test integration_test --flavor dev -d "$dev" ${defs[@]+"${defs[@]}"}
}

cmd_check() {
  [ "${1:-}" = --phone ] && PHONE=1
  local start end ch s1 fn
  start=$(shape); ch=$(changed)
  if [ "$ch" = pubspec.yaml ] && [ -z "$(git diff -U0 "$(base)" -- pubspec.yaml | grep -E '^[-+]' | grep -vE '^(\+\+\+|---) ' | grep -vE '^[-+]version:')" ]; then
    skip "전부 — 빌드 번호 한 줄만 바뀜"
  else
    if [ ! -f pubspec.yaml ]; then skip "Flutter — pubspec.yaml 없음"
    elif ! printf '%s\n' "$ch" | grep -qE "$FLUTTER_RE"; then skip "Flutter — 앱 코드 안 바뀜"
    else
      run "패키지 받기" fvm flutter pub get
      run "형식" format_check
      run "정적 분석(flutter analyze)" fvm flutter analyze
      run "정적 분석(dart analyze --fatal-infos)" fvm dart analyze --fatal-infos
      if grep -q build_runner pubspec.yaml; then
        s1=$(shape); run "생성 코드 만들기" fvm dart run build_runner build
        if [ "$(shape)" = "$s1" ]; then pass "생성 코드 최신"; else say "실패: 생성 코드 — 다시 만든 파일이 작업 트리에 남음"; F=$((F + 1)); fi
      fi
      [ -d test ] && run "단위·위젯 테스트(골든 제외)" "$BL" fvm flutter test --exclude-tags golden
      [ -f tool/check_firebase_config.dart ] && run "Firebase 설정 파일 대조" fvm dart run tool/check_firebase_config.dart
      [ -f tool/check_analytics_events.dart ] && run "계측 정의·호출 검사" fvm dart run tool/check_analytics_events.dart
      if [ -f lib/main_dev.dart ]; then
        if printf '%s\n' "$ch" | grep -qE '^(lib/|android/|pubspec\.)'; then
          run "디버그 빌드(개발용)" "$BL" fvm flutter build apk --debug --flavor dev -t lib/main_dev.dart
        else skip "디버그 빌드 — lib·android·pubspec 안 바뀜"; fi
      fi
      smoke
    fi
    if [ -f functions/package.json ]; then
      if printf '%s\n' "$ch" | grep -q '^functions/'; then
        [ -d functions/node_modules ] || run "서버 함수 패키지 받기" fnm exec --using=.nvmrc -- "$NPM" --prefix functions ci
        fn=$(fnm exec --using=.nvmrc -- "$NPM" --prefix functions run 2>/dev/null || true)
        for s1 in lint build test; do
          printf '%s\n' "$fn" | grep -q "^  $s1$" && run "서버 함수 $s1" fnm exec --using=.nvmrc -- "$NPM" --prefix functions run "$s1"
        done
      else skip "서버 함수 — functions/ 안 바뀜"; fi
    fi
    [ -f rules-test/package.json ] && skip "보안 규칙 테스트 — CI에서만 (이 맥에서는 에뮬레이터를 쓰지 않는다)"
  fi
  # 문서 정합성 — 사본이 기준과 같은지, 있어야 할 줄·문서가 있는지, 지웠어야 할 메모가 없는지, 패키지 이름이 맞는지
  #   (.claude/doc-graph.json — idea-to-mvp SKILL.md §2.2 「살아 있는 문서」). 해당 문서가 없으면 그 스크립트가 조용히 통과한다
  [ -f .claude/scripts/doc-sync.sh ] && run "문서 정합성(doc-sync check)" bash .claude/scripts/doc-sync.sh check
  end=$(shape)
  [ "$end" = "$start" ] || say "검사 중 바뀐 파일: $(git diff --name-only "$start" "$end" | paste -sd, -) — 기록하지 않음"
  [ "$F" = 0 ] && [ "$end" = "$start" ] && printf '%s\n' "$end" >"$ST/checked"
  say "검사 결과: 통과 $P · 건너뜀 $S · 실패 $F"
  [ "$F" = 0 ] || exit 5
}

cmd_send() {
  [ -n "${1:-}" ] || usage
  local msg r b tree old new out who tb p1 p2 body num url own
  msg=$(from_orig "$1"); msg_check "$msg"
  r=$(role); [ "$r" = none ] && stop 1 "쓰기 권한 없음 — 이 저장소에 올릴 수 없음"
  fetch_or_stop; has_origin || stop 1 "원격 main 없음 — 첫 push는 github-connect가 한다"
  phone_check "$msg"; exp_check "$msg"
  if [ "$BR" != main ]; then   # main이 아니면 origin/main 기준 긴급 수정 폴더여야 한다(로컬 main의 보내지 않은 커밋이 섞이지 않게)
    git merge-base --is-ancestor "$(git merge-base HEAD refs/heads/main)" origin/main \
      || stop 1 "위치 — 로컬 main의 보내지 않은 커밋 위에 있음. worktree-done으로 합친 뒤 main에서 send"
  fi
  snapshot
  [ -z "$(dirty_files)" ] || stop 1 "커밋 안 된 파일이 남음 — $(dirty_files | paste -sd, -) (훅이 뺀 비밀 이름 파일이면 사람이 정한다)"
  b=$(git rev-list --count HEAD..origin/main)
  [ "$b" = 0 ] || stop 1 "GitHub main이 ${b}커밋 앞서 있음 — catch-up 먼저"
  case "$(review_state)" in "필요 — 표시 없음"*) stop 1 "코드 검토 표시 없음 — 코드가 바뀌었는데 simplify·code-review를 마친 표시 커밋이 없음 (sync-main 스킬 review.md)" ;; esac
  tree=$(git rev-parse 'HEAD^{tree}')
  if [ "$(cat "$ST/checked" 2>/dev/null)" != "$tree" ]; then
    say "검사: 지난 통과 모습과 다름 — check를 돈다"
    ( cmd_check ) | sed 's/^/  /'; [ "${PIPESTATUS[0]}" = 0 ] || stop 5 "검사 실패 — 보내지 않음"
    snapshot; tree=$(git rev-parse 'HEAD^{tree}')
    [ -z "$(dirty_files)" ] && [ "$(cat "$ST/checked" 2>/dev/null)" = "$tree" ] || stop 1 "검사 중 바뀐 파일 — check를 다시"
  fi
  old=$(git rev-parse HEAD)
  if [ "$r" = owner ]; then
    [ "$tree" = "$(git rev-parse 'origin/main^{tree}')" ] && { say "보낼 것 없음"; exit 0; }
    # commit-tree는 commit.gpgsign 설정을 따르지 않는다 — 서명이 필요한 저장소면 -S를 더해야 한다.
    new=$(git commit-tree "$tree" -p origin/main -F "$msg") || stop 1 "커밋을 만들지 못함"
    out=$(GIT_TERMINAL_PROMPT=0 git push -q origin "$new:refs/heads/main" 2>&1) \
      || { printf '  %s\n' "$out"; stop 1 "올리기 거절 — 그새 GitHub main이 앞섰으면 catch-up 먼저, 401·403이면 with-owner.sh --check"; }
    # 올린 뒤에만 로컬을 옮긴다 — 거절되면 로컬 wip와 검토 표시가 그대로 남는다
    git update-ref -m "sync-main: send" HEAD "$new" "$old" \
      || stop 1 "GitHub main은 $(short "$new")로 올라갔지만 그새 로컬에 커밋이 생겨 로컬을 옮기지 못함 — catch-up으로 맞춘다"
    fetch_or_stop
    [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || { say "다름: 로컬 $(short HEAD), GitHub $(short origin/main)"; exit 1; }
    say "같음: 로컬 ${BR:-HEAD} = GitHub main = $(short HEAD)"
    return
  fi
  # 팀원(조회 실패 포함): team/<로그인>에 force 없이 쌓는다. 로컬 main은 옮기지 않는다(검토 표시가 남게).
  who=$(login); [ -n "$who" ] || stop 1 "GitHub 로그인을 읽지 못함 — with-owner.sh --check"
  tb="team/$who"; p1=origin/main; p2=""
  if git rev-parse -q --verify "refs/remotes/origin/$tb" >/dev/null; then
    p1="origin/$tb"
    git merge-base --is-ancestor origin/main "$p1" || p2=origin/main   # 새 main을 부모로 — PR 비교가 깨끗하게
  fi
  [ "$tree" = "$(git rev-parse "$p1^{tree}")" ] && { say "보낼 것 없음 — $tb와 같음"; exit 0; }
  new=$(git commit-tree "$tree" -p "$p1" ${p2:+-p "$p2"} -F "$msg") || stop 1 "커밋을 만들지 못함"
  out=$(GIT_TERMINAL_PROMPT=0 git push -q origin "$new:refs/heads/$tb" 2>&1) || { printf '  %s\n' "$out"; stop 1 "브랜치 $tb 올리기 거절"; }
  say "올림: $tb = $(short "$new")"
  [ -n "${SYNC_MAIN_ROLE:-}" ] && { say "PR: 건너뜀 (테스트용 역할 주입)"; exit 0; }
  body=$(body_of "$msg")
  num=$(ghr pr list --head "$tb" --state open --json number --jq '.[0].number // empty' 2>/dev/null)
  if [ -n "$num" ]; then
    ghr pr edit "$num" --title "$(head -n1 "$msg")" --body-file "$body" >/dev/null && say "열린 PR에 이어 올림 (#$num)"
  else
    ghr pr create --base main --head "$tb" --title "$(head -n1 "$msg")" --body-file "$body" >/dev/null || stop 1 "PR을 열지 못함 — 브랜치 $tb는 올라감"
    num=$(ghr pr list --head "$tb" --state open --json number --jq '.[0].number // empty')
  fi
  rm -f "$body"
  own=$(ghr repo view --json owner --jq .owner.login 2>/dev/null)
  if [ -n "$own" ] && [ "$own" != "$who" ]; then
    ghr pr edit "$num" --add-reviewer "$own" >/dev/null 2>&1 || say "검토자 지정 실패 — PR 페이지에서 직접 지정"
  fi
  url=$(ghr pr view "$num" --json url --jq .url 2>/dev/null)
  say "PR: #$num $url"
}

cmd_merge_pr() {
  local n=${1:-} msg out rc body
  case "$n" in ''|*[!0-9]*) usage ;; esac
  [ "$(role)" = owner ] || stop 1 "합치기는 오너 담당 — 역할이 오너가 아님"
  if [ -n "${2:-}" ]; then msg=$(from_orig "$2")
  else msg=$(mktemp "$ST/msg.XXXXXX"); ghr pr view "$n" --json title,body --jq '.title + "\n\n" + .body' >"$msg" || stop 1 "PR #$n을 읽지 못함"; fi
  msg_check "$msg"
  [ "$(ghr pr view "$n" --json state --jq .state 2>/dev/null)" = OPEN ] || stop 1 "PR #$n이 열려 있지 않음"
  out=$(ghr pr checks "$n" --watch --interval 10 2>&1); rc=$?
  if [ "$rc" != 0 ] && printf '%s' "$out" | grep -qi 'no checks'; then   # 검사 등록이 늦을 수 있어 20초 뒤 한 번 더
    sleep 20; out=$(ghr pr checks "$n" --watch --interval 10 2>&1); rc=$?
  fi
  if [ "$rc" != 0 ]; then
    printf '%s' "$out" | grep -qi 'no checks' && say "CI 없음: 검사가 붙지 않은 PR — 그대로 합침" \
      || { printf '%s\n' "$out" | tail -n 15 | sed 's/^/  /'; stop 5 "CI 실패 — 합치지 않음, PR은 그대로"; }
  fi
  body=$(body_of "$msg")
  ghr pr merge "$n" --squash --delete-branch --subject "$(head -n1 "$msg") (#$n)" --body-file "$body" >/dev/null 2>&1
  rm -f "$body"
  # 성공은 종료 코드가 아니라 PR 상태로 판정한다 — 서버에서 합쳐졌는데 명령이 0이 아닌 코드로 끝난 일이 있었다
  [ "$(ghr pr view "$n" --json state --jq .state 2>/dev/null)" = MERGED ] \
    || stop 1 "합치기 실패 — PR #$n이 MERGED가 아님(충돌이면 팀원이 catch-up 뒤 다시 send)"
  "$SELF" catch-up | sed 's/^/  /'
  say "합침: #$n → main $(short origin/main)"
}

cmd_worktree_done() {
  local arg=${1:-} drop=0 p br found="" pp argp h tag k out rc
  [ "${2:-}" = --drop ] && drop=1
  [ -n "$arg" ] || usage
  [ "$TOP" = "$MAIN_WT" ] && [ "$BR" = main ] || stop 1 "본 폴더의 main에서 부른다 — cd $MAIN_WT"
  argp=$(cd "$ORIG" && cd "$arg" 2>/dev/null && pwd -P || true)
  while IFS=$'\t' read -r p br; do
    [ -n "$p" ] || continue
    pp=$(cd "$p" 2>/dev/null && pwd -P || say "$p")
    if [ "$arg" = "$br" ] || [ "$pp" = "$argp" ] || [ "$pp" = "$MAIN_WT/$arg" ]; then found=1; break; fi
  done <<EOF
$(wt_list)
EOF
  [ -n "$found" ] || stop 1 "작업 폴더 목록에 없음 — $arg (git worktree list)"
  [ "$br" = - ] && br=""
  snapshot "$p"
  [ -z "$(dirty_files "$p")" ] || stop 1 "그 폴더에 담지 못한 파일 — $(dirty_files "$p" | paste -sd, -) (브랜치 없는 폴더는 훅이 커밋하지 않는다)"
  h=$(git -C "$p" rev-parse HEAD)
  if [ "$drop" = 1 ]; then
    tag="drop/${br:-$(basename "$p")}"; k=2
    while git rev-parse -q --verify "refs/tags/$tag" >/dev/null; do tag="drop/${br:-$(basename "$p")}-$k"; k=$((k + 1)); done
    git tag "$tag" "$h" || stop 1 "태그를 붙이지 못함"
    git worktree remove "$p" || stop 1 "폴더를 지우지 못함 — 태그 $tag는 남음"
    [ -n "$br" ] && git branch -D "$br" >/dev/null   # 태그가 커밋을 지키니 잃는 것이 없다
    say "버림: ${br:-$p} — 되살리기: git switch -c ${br:-<이름>} $tag"
    return
  fi
  fetch >/dev/null 2>&1 || true
  if { has_origin && git merge-base --is-ancestor "$h" origin/main; } || git merge-base --is-ancestor "$h" HEAD; then
    git worktree remove "$p" || stop 1 "폴더를 지우지 못함 — $p"
    [ -n "$br" ] && git branch -D "$br" >/dev/null   # 이미 main(로컬이나 GitHub)에 든 커밋이라 잃는 것이 없다
    say "합침: ${br:-$p} — 이미 main에 들어 있어 지우기만 (GitHub에만 있으면 다음 catch-up이 받는다)"
    return
  fi
  [ -n "$br" ] || stop 1 "브랜치 없는 폴더는 합칠 수 없음 — --drop, 또는 그 폴더에서 git switch -c <이름> 뒤 다시"
  out=$(git merge-tree --write-tree --name-only HEAD "$br" 2>&1); rc=$?
  [ "$rc" = 0 ] || stop 3 "충돌 — $(printf '%s\n' "$out" | sed -n '2,/^$/p' | sed '/^$/d' | paste -sd, -)"
  git merge -q --no-ff --no-edit "$br" || stop 1 "합치기 실패 — 위 git 출력"
  git worktree remove "$p" || stop 1 "합쳤지만 폴더를 지우지 못함 — $p"
  git branch -d "$br" >/dev/null || stop 1 "합쳤지만 브랜치를 지우지 못함 — $br"
  say "합침: $br → main $(short HEAD) · 폴더·브랜치 삭제"
}

case "${1:-}" in
  status) cmd_status ;;
  catch-up) cmd_catchup ;;
  check) shift; cmd_check "$@" ;;
  send) shift; cmd_send "$@" ;;
  merge-pr) shift; cmd_merge_pr "$@" ;;
  worktree-done) shift; cmd_worktree_done "$@" ;;
  *) usage ;;
esac
