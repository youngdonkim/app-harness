#!/bin/bash
# doc-sync.sh — 살아 있는 문서(기획서·정책 문서·결정 기록·프로젝트 규칙·스토어 등록정보)와 앱 코드가
#   어긋나지 않게 한다. 관계 자료는 .claude/doc-graph.json(하네스가 추가)과, 있으면
#   .claude/doc-graph.local.json(그 저장소 전용 관계 — 하네스 저장소 자신이 쓴다)이다.
#   원칙과 「어긋났을 때 무엇이 우선하나」 표: idea-to-mvp SKILL.md §2.2 「진실의 원천」.
#
# 쓰는 법 (프로젝트 안 어디서나):
#   doc-sync.sh check                    기계로 비교할 수 있는 것을 비교한다(사본=기준, 있어야 할 줄, 살아 있어야 할
#                                        문서, 지웠어야 할 메모, 패키지 이름, 등록 안 된 문서, 맨 위 색인). 실패하면 1
#   doc-sync.sh ack <함께 볼 곳> "<이유>"  고칠 필요 없음과 이유를 이번 턴 기록에 남긴다
#   doc-sync.sh report [--all]           이번 작업(GitHub main에 마지막으로 보낸 뒤)의 기록을 최종 보고 표로
#   doc-sync.sh pairs                    지금 함께 볼 곳과 그 상태를 보여 준다(읽기만)
#   doc-sync.sh map [--static] [<출력>]   관계도 페이지를 만든다. 출력을 빼면 기록 위치의 doc-map.html
#                                        (--static: 이 프로젝트의 파일 유무를 넣지 않음 — 하네스 원본용)
#   내부(훅이 부름): hook-edit · hook-stop   — stdin에 훅 입력 JSON
#
# 기록 위치: $(git rev-parse --git-path doc-sync) — 커밋되지 않는다.
#   base        이번 턴의 기준 커밋(직전 턴을 마칠 때 「pending」을 적고, 다음 훅이 그때의 HEAD로 바꾼다 —
#               자동 임시 저장 훅이 턴 끝마다 커밋하므로 그 커밋이 다음 턴의 기준이 된다)
#   turn-start  직전 턴을 마친 시각(git이 보지 않는 폴더 out/ 같은 곳의 「이번 턴에 바뀜」을 이 시각으로 측정한다)
#   edited      이번 턴에 도구(Edit·Write)로 고친 파일
#   notified    이번 턴에 이미 알린 짝   acks  이번 턴의 「고칠 필요 없음」
#   handled     마친 짝과 그때 기준 위치의 지문 — 같은 내용으로 다시 묻지 않는다
#   log         마친 짝의 기록(report가 읽는다)   last-check  마지막 check 결과
#
# 해당 문서가 없는 프로젝트(1단계 전, 하네스 저장소 자신)에서는 조용히 통과한다.
# 맥 기본 bash 3.2에서 돈다. jq가 필요하다(없으면 조용히 통과).

set -uo pipefail

SEP=$'\x1f'
say() { printf '%s\n' "$*"; }
jq() { command jq "$@" | tr -d '\r'; }   # 윈도우용 jq가 줄 끝에 붙이는 \r을 제거한다

command -v jq >/dev/null 2>&1 || exit 0
TOP=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
TOP=$(cd "$TOP" && pwd -P); cd "$TOP" || exit 0
ST=$(git rev-parse --path-format=absolute --git-path doc-sync 2>/dev/null) || exit 0
mkdir -p "$ST" 2>/dev/null || exit 0
GRAPH="$TOP/.claude/doc-graph.json"
LOCAL="$TOP/.claude/doc-graph.local.json"
NOW=$(date +%s)

# ── 관계 자료 읽기 ───────────────────────────────────────────────
G=""
load_graph() {
  local a b
  if [ -f "$GRAPH" ]; then a="$GRAPH"; else a=""; fi
  if [ -f "$LOCAL" ]; then b="$LOCAL"; else b=""; fi
  [ -n "$a$b" ] || return 1
  G=$(command jq -s '
    reduce .[] as $g ({}; {
      status_file: (.status_file // $g.status_file),
      registry: ($g.registry // .registry),
      stages: ((.stages // []) + ($g.stages // [])),
      conflict_rules: ((.conflict_rules // []) + ($g.conflict_rules // [])),
      docs: ((.docs // []) + ($g.docs // [])),
      facts: ((.facts // []) + ($g.facts // [])),
      links: ((.links // []) + ($g.links // [])),
      checkpoints: ((.checkpoints // []) + ($g.checkpoints // []))
    })' $a $b 2>/dev/null | tr -d '\r') || return 1
  [ -n "$G" ]
}
gq() { printf '%s' "$G" | jq "$@"; }

# ── 지금 단계 ────────────────────────────────────────────────────
REACHED="|"
compute_stages() {
  local status id kind a b p hit
  status=$(gq -r '.status_file // "mvp/kstyle/status.md"')
  while IFS=$SEP read -r id kind a b <&4; do
    hit=0
    case "$kind" in
      exists)
        local IFS_OLD=$IFS; IFS='|'
        for p in $a; do [ -e "$TOP/$p" ] && hit=1; done
        IFS=$IFS_OLD ;;
      status_line)
        [ -f "$TOP/$status" ] && awk -v p="$a" 'index($0,p)==1{f=1;exit} END{exit !f}' "$TOP/$status" && hit=1 ;;
      grep)
        [ -e "$TOP/$b" ] && git grep --untracked -q -E "$a" -- "$b" 2>/dev/null && hit=1 ;;
    esac
    [ "$hit" = 1 ] && REACHED="$REACHED$id|"
  done 4< <(gq -r --arg s "$SEP" '.stages[]? | .test as $t |
      if $t.exists then [.id, "exists", ($t.exists | join("|")), ""]
      elif $t.status_line then [.id, "status_line", $t.status_line, ""]
      elif $t.grep then [.id, "grep", $t.grep.pattern, $t.grep.files]
      else empty end | join($s)')
  return 0
}
reached() { [ -z "$1" ] || [[ "$REACHED" == *"|$1|"* ]]; }
alive() { reached "$1" && { [ -z "$2" ] || ! reached "$2"; }; }

# ── 이번 턴의 기준과 바뀐 파일 ────────────────────────────────────
BASE=""
resolve_base() {
  local b=""
  [ -f "$ST/base" ] && b=$(cat "$ST/base" 2>/dev/null)
  if [ "$b" = pending ] || [ -z "$b" ]; then
    b=$(git rev-parse -q --verify HEAD 2>/dev/null || true)
    [ -n "$b" ] && printf '%s\n' "$b" >"$ST/base"
  fi
  if [ -n "$b" ] && git cat-file -e "$b^{commit}" 2>/dev/null \
     && git merge-base --is-ancestor "$b" HEAD 2>/dev/null; then
    BASE=$b
  else
    BASE=$(git rev-parse -q --verify HEAD 2>/dev/null || true)
  fi
  return 0
}
CHANGED=""
compute_changed() {
  CHANGED=$({
    if [ -n "$BASE" ]; then git diff --name-only "$BASE" -- 2>/dev/null; else git ls-files 2>/dev/null; fi
    git ls-files --others --exclude-standard 2>/dev/null
    [ -f "$ST/edited" ] && cut -d"$SEP" -f2 "$ST/edited"
  } | awk 'NF' | sort -u)
  return 0
}

# 글롭(*, **, ?) → 맞춰 보는 정규식. 끝이 /면 그 폴더 아래 전부.
glob_re() {
  local p=$1 tail='$'
  case "$p" in */) tail='' ;; esac
  printf '^%s%s' "$(printf '%s' "$p" | LC_ALL=C sed -e 's/[].[^$()+{}|\\]/\\&/g' \
    -e 's#\*\*/#%%DS%%#g' -e 's#\*\*#%%D%%#g' -e 's#\*#[^/]*#g' -e 's#?#[^/]#g' \
    -e 's#%%DS%%#(.*/)?#g' -e 's#%%D%%#.*#g')" "$tail"
}
has_glob() { case "$1" in *'*'*|*'?'*) return 0 ;; esac; return 1; }

# 문서의 한 부분을 꺼낸다. $1=파일(없으면 표준입력) $2=제목들(|로 잇기, 비면 파일 전체)
#   $3=줄 머리(그 부분 안에서 처음 나오는 한 줄) $4=1이면 제목 바로 아래 첫 문장 줄
extract() {
  local f=$1
  [ -n "$f" ] && [ ! -f "$f" ] && return 0
  LC_ALL=C awk -v secs="$2" -v line="$3" -v para="$4" '
    BEGIN { n = split(secs, S, "|"); insec = (secs == "") ? 1 : 0; lvl = 0; fence = 0; done = 0; got = 0 }
    /^[ \t]*```/ { fence = !fence }
    {
      if (!fence && match($0, /^#+ /)) {
        hl = RLENGTH - 1
        if (secs != "") {
          if (insec && hl <= lvl) insec = 0
          if (!insec) for (i = 1; i <= n; i++) if (index($0, S[i]) == 1) { insec = 1; lvl = hl; break }
        }
      }
      if (!insec) next
      if (line != "") { t = $0; sub(/^[ \t]+/, "", t); if (!done && index(t, line) == 1) { print; done = 1 }; next }
      if (para == "1") {
        if (got || $0 ~ /^[ \t]*$/ || $0 ~ /^[ \t]*([-*|>#]|<!--)/) next
        print; got = 1; next
      }
      print
    }' ${f:+"$f"}
}
extract_work() { extract "$TOP/$1" "$2" "$3" "$4"; }
extract_base() {
  [ -n "$BASE" ] || return 0
  git show "$BASE:$1" 2>/dev/null | extract "" "$2" "$3" "$4"
}
fp() { cksum | awk '{print $1 "-" $2}'; }

# 대상이 이 프로젝트에 있나 — $1=파일들(|) $2=담긴 글(정규식, 대소문자 무시)
target_exists() {
  local pats=$1 c=$2 p
  local IFS_OLD=$IFS; IFS='|'
  for p in $pats; do
    IFS=$IFS_OLD
    if has_glob "$p"; then
      git ls-files -co --exclude-standard 2>/dev/null | grep -qE "$(glob_re "$p")" && return 0
    elif [ -n "$c" ]; then
      [ -e "$TOP/$p" ] && git grep --untracked -q -i -E "$c" -- "$p" 2>/dev/null && return 0
    else
      [ -e "$TOP/$p" ] && return 0
    fi
    IFS='|'
  done
  IFS=$IFS_OLD
  return 1
}
# 대상이 이번 턴에 바뀌었나 — 바뀐 파일을 출력한다. $1=파일들 $2=제목들 $3=줄 앞부분 $4=담긴 글
target_touched() {
  local pats=$1 secs=$2 line=$3 c=$4 p f out=""
  local IFS_OLD=$IFS; IFS='|'
  for p in $pats; do
    IFS=$IFS_OLD
    while IFS= read -r f; do
      [ -n "$f" ] || continue
      if [ -n "$c" ] && [ -f "$TOP/$f" ]; then grep -q -i -E "$c" "$TOP/$f" 2>/dev/null || continue; fi
      if [ -n "$secs$line" ]; then
        [ "$(extract_work "$f" "$secs" "$line" 0 | fp)" = "$(extract_base "$f" "$secs" "$line" 0 | fp)" ] && continue
      fi
      out="$out $f"
    done <<EOF
$(printf '%s\n' "$CHANGED" | grep -E "$(glob_re "$p")")
EOF
    # git이 보지 않는 위치(예: out/)는 직전 턴을 마친 시각보다 새 파일이 있으면 바뀐 것으로 본다
    if [ -z "$out" ] && ! has_glob "$p" && [ -e "$TOP/$p" ] && [ -f "$ST/turn-start" ] \
       && git check-ignore -q "$p" 2>/dev/null; then
      f=$(find "$TOP/$p" -type f -newer "$ST/turn-start" 2>/dev/null | head -1)
      [ -n "$f" ] && out="$out ${f#"$TOP"/}"
    fi
    IFS='|'
  done
  IFS=$IFS_OLD
  [ -n "$out" ] && printf '%s' "${out# }"
}

# 「고칠 필요 없음」 기록에서 찾는다 — 함께 볼 곳의 키·이름·경로 중 하나와 같으면 그 이유
find_ack() {
  [ -f "$ST/acks" ] || return 1
  local key=$1 label=$2 path=${1%%#*}
  awk -F"$SEP" -v k="$key" -v l="$label" -v p="$path" '
    { if ($2 == k || $2 == l || $2 == p) r = $3 } END { if (r == "") exit 1; print r }' "$ST/acks"
}

# ── 관계 → 짝 목록 ───────────────────────────────────────────────
# 한 줄 = 하나의 관계(사실의 기준→사본·읽는 곳, 또는 links). material과 alive "never"는 뺀다.
edges() {
  gq -r --arg s "$SEP" '
    . as $g
    | (($g.docs // []) | map({key: .id, value: .}) | from_entries) as $D
    | (($g.conflict_rules // []) | map({key: .id, value: .}) | from_entries) as $R
    | def ep($e):
        if ($e | type) == "object" then
          (if $e.doc then $D[$e.doc] else null end) as $d
          | { label: ($e.name // $e.label // ($d.name // "")),
              files: ($e.files // ($d.files // [])),
              secs: (if $e.section then [$e.section] else [] end),
              line: ($e.line // ""), para: (if $e.para then "1" else "0" end),
              contains: ($e.contains // ""),
              af: ($e.alive.from // ($d.alive.from // "")), au: ($e.alive.until // ($d.alive.until // "")) }
        else
          ($e | split("#")) as $p
          | if $D[$p[0]] != null then
              $D[$p[0]] as $d
              | (if ($p | length) > 1 then (($d.parts // []) | map(select(.id == $p[1])) | .[0]) else null end) as $part
              | { label: ($d.name + (if $part then " " + $part.name else "" end)),
                  files: ($d.files // []), secs: (if $part then $part.match else [] end),
                  line: "", para: "0", contains: "",
                  af: (($part // {}).alive.from // ($d.alive.from // "")),
                  au: (($part // {}).alive.until // ($d.alive.until // "")) }
            else { label: $e, files: [$e], secs: [], line: "", para: "0", contains: "", af: "", au: "" } end
        end;
      def rule($id): ($R[$id] // null) as $r
        | if $r then "우선하는 쪽: \($r.wins). \($r.ai_does)" else "" end;
      def key($t): if ($t.files | length) == 0 then $t.label
        else $t.files[0] + (if ($t.secs | length) > 0 then "#" + ($t.secs[0] | sub("^#+ "; ""))
                            elif $t.line != "" then "#" + $t.line else "" end) end;
      def row($id; $src; $t; $rule; $except):
        [$id, $src.label, ($src.files | join("|")), ($src.secs | join("|")), $src.line, $src.para,
         ($except | join("|")), $src.af, $src.au,
         $t.label, ($t.files | join("|")), ($t.secs | join("|")), $t.line, $t.contains, $t.af, $t.au,
         rule($rule), key($t)] | join($s);
      ( ($g.facts // [])[] | select(.notify != false) | . as $f
        | ep($f.home) as $h0 | ($h0 + {label: ($f.name + "의 기준(" + ($f.home.label // $h0.label) + ")")}) as $h
        | ( (($f.copies // [])[] | {t: ., r: (.on_conflict // "home_wins")}),
            (($f.readers // [])[] | {t: ., r: (.on_conflict // $f.on_conflict // "home_wins")}) )
        | row("fact:" + $f.id; $h; ep(.t); .r; []) ),
      ( ($g.links // [])[] | select(.type != "material" and .alive != "never") | . as $l
        | ep($l.from) as $src
        | (ep($l.to) + (if ($l.alive | type) == "object" then {af: ($l.alive.from // ""), au: ($l.alive.until // "")} else {} end)) as $t
        | row("link:" + ($l.from | tostring) + ">" + ($l.to | tostring); $src; $t; ($l.on_conflict // ""); ($l.except // [])) )
  ' 2>/dev/null
}

# 지금 짝마다 상태를 낸다 — 한 줄: 키 SEP 기준 이름 SEP 기준 파일 SEP 함께 볼 곳 SEP 그 키 SEP 규칙
#   SEP 상태(fixed|acked|open|mention) SEP 자세히 SEP 기준 지문
# $1이 있으면 그 파일이 기준인 짝만 본다.
evaluate() {
  local only=${1:-} id slab sfiles ssecs sline spara sexc saf sau tlab tfiles tsecs tline tcont taf tau rule tkey
  local p f cur old rest tf tk inst state detail sl seen="|" IFS_OLD=$IFS
  while IFS=$SEP read -r id slab sfiles ssecs sline spara sexc saf sau tlab tfiles tsecs tline tcont taf tau rule tkey <&3; do
    alive "$saf" "$sau" || continue
    alive "$taf" "$tau" || continue
    IFS='|'
    for p in $sfiles; do
      IFS=$IFS_OLD
      while IFS= read -r f; do
        [ -n "$f" ] || continue
        [ -n "$only" ] && [ "$f" != "$only" ] && continue
        case "|$sexc|" in *"|$f|"*) continue ;; esac
        cur=$(extract_work "$f" "$ssecs" "$sline" "$spara" | fp)
        old=$(extract_base "$f" "$ssecs" "$sline" "$spara" | fp)
        [ "$cur" = "$old" ] && continue
        rest=""; case "$p" in */) rest=${f#"$p"} ;; esac
        tf=${tfiles//\{rest\}/$rest}; tk=${tkey//\{rest\}/$rest}
        [ "$tf" = "$f" ] && continue
        case "$seen" in *"|$f>$tk|"*) continue ;; esac
        seen="$seen$f>$tk|"
        inst="$id|$f|$tk"
        [ -f "$ST/handled" ] && grep -qxF "$inst$SEP$cur" "$ST/handled" && continue
        detail=""
        if [ -z "$tf" ]; then
          state=mention; detail=$(find_ack "$tk" "$tlab" || true); [ -n "$detail" ] && state=acked
        elif [[ "$tfiles" != *"{rest}"* ]] && ! target_exists "$tf" "$tcont"; then
          continue   # 이 프로젝트에 아직 없는 대상은 알리지 않는다(같은 위치로 옮기는 짝 {rest}는 새 파일도 본다)
        elif detail=$(target_touched "$tf" "$tsecs" "$tline" "$tcont") && [ -n "$detail" ]; then
          state=fixed
        elif detail=$(find_ack "$tk" "$tlab"); then
          state=acked
        else
          state=open; detail=""
        fi
        sl=$slab; [ "$sl" = "$p" ] && sl=$f   # 경로로 적은 출발점은 실제로 고친 파일 이름으로 보인다
        printf '%s\n' "$inst$SEP$sl$SEP$f$SEP$tlab$SEP$tk$SEP$rule$SEP$state$SEP$detail$SEP$cur"
      done <<EOF
$(printf '%s\n' "$CHANGED" | grep -E "$(glob_re "$p")")
EOF
      IFS='|'
    done
    IFS=$IFS_OLD
  done 3< <(edges)
}

prepare() {
  load_graph || return 1
  compute_stages
  resolve_base
  compute_changed
}

ack_cmd() { printf 'bash .claude/scripts/doc-sync.sh ack '"'"'%s'"'"' "<이유>"' "$1"; }

# ── 빠른 길: 관계 자료에 한 번도 나오지 않는 파일이면 무거운 판단을 건너뛴다 ──
# 고칠 때마다 도는 훅이라 관계와 상관없는 파일(대부분의 코드)은 jq·git을 부르지 않고 끝내야 한다.
# 관계 자료에 나오는 파일 위치(files)를 정규식 목록으로 만들어 $ST/watch에 두고,
# 관계 자료가 그보다 새로우면 다시 만든다. {rest}(같은 위치로 옮기는 짝)는 아무 위치로 본다.
watched() {
  local w="$ST/watch" f
  if [ ! -f "$w" ] || { [ -f "$GRAPH" ] && [ "$GRAPH" -nt "$w" ]; } || { [ -f "$LOCAL" ] && [ "$LOCAL" -nt "$w" ]; }; then
    : >"$w.tmp"
    for f in "$GRAPH" "$LOCAL"; do
      [ -f "$f" ] || continue
      command jq -r '[.. | objects | .files? // empty | .[]?] | unique | .[]' "$f" 2>/dev/null | tr -d '\r' |
        while IFS= read -r p; do [ -n "$p" ] && glob_re "${p//\{rest\}/**}" && printf '\n'; done >>"$w.tmp"
    done
    mv "$w.tmp" "$w"
  fi
  [ -s "$w" ] || return 0
  printf '%s\n' "$1" | grep -qE -f "$w"
}

# ── 훅: 고친 직후 ────────────────────────────────────────────────
cmd_hook_edit() {
  local input fpath rel lines msg="" inst slab sfile tlab tk rule state detail cur last=""
  input=$(cat)
  fpath=$(printf '%s' "$input" | jq -r '.tool_input.file_path // .tool_input.notebook_path // empty' 2>/dev/null)
  [ -n "$fpath" ] || return 0
  case "$fpath" in /*) ;; *) fpath="$PWD/$fpath" ;; esac
  [ -e "$fpath" ] && fpath="$(cd "$(dirname "$fpath")" && pwd -P)/$(basename "$fpath")"
  case "$fpath" in "$TOP"/*) rel=${fpath#"$TOP"/} ;; *) return 0 ;; esac
  printf '%s%s%s\n' "$NOW" "$SEP" "$rel" >>"$ST/edited"
  watched "$rel" || return 0
  load_graph || return 0
  compute_stages; resolve_base; compute_changed
  lines=$(evaluate "$rel")
  while IFS=$SEP read -r inst slab sfile tlab tk rule state detail cur; do
    [ -n "$inst" ] || continue
    [ "$state" = fixed ] && continue
    [ "$state" = acked ] && continue
    [ -f "$ST/notified" ] && grep -qxF "$inst$SEP$cur" "$ST/notified" && continue
    printf '%s%s%s\n' "$inst" "$SEP" "$cur" >>"$ST/notified"
    if [ "$slab" != "$last" ]; then msg="$msg"$'\n'"고친 곳: $slab. 함께 볼 곳:"; last=$slab; fi
    if [ "$state" = mention ]; then
      msg="$msg"$'\n'"- $tlab — 파일로 확인할 수 없는 곳입니다. 직접 비교하고 최종 보고에 적으세요.${rule:+ ($rule)}"
    else
      msg="$msg"$'\n'"- $tlab (\`$tk\`)${rule:+ — $rule}"
    fi
  done <<EOF
$lines
EOF
  # 사본을 고쳤으면 기준 위치를 알린다
  local cp
  cp=$(gq -r --arg s "$SEP" --arg f "$rel" '
    . as $g | (($g.docs // []) | map({key: .id, value: .}) | from_entries) as $D
    | ($g.facts // [])[] | . as $fa | ($fa.copies // [])[]
    | select((.section // .line) != null) | select(((.files // ($D[.doc // ""].files // [])) | index($f)) != null)
    | [$fa.name, ($fa.home.label // ""), (.section // ""), (.line // "")] | join($s)' 2>/dev/null)
  local fname hlabel csec cline
  while IFS=$SEP read -r fname hlabel csec cline; do
    [ -n "$fname" ] || continue
    [ "$(extract_work "$rel" "$csec" "$cline" 0 | fp)" = "$(extract_base "$rel" "$csec" "$cline" 0 | fp)" ] && continue
    inst="copy|$rel|$fname"; cur=$(extract_work "$rel" "$csec" "$cline" 0 | fp)
    [ -f "$ST/notified" ] && grep -qxF "$inst$SEP$cur" "$ST/notified" && continue
    printf '%s%s%s\n' "$inst" "$SEP" "$cur" >>"$ST/notified"
    msg="$msg"$'\n'"${rel}의 이 부분은 「${fname}」의 사본입니다 — 원본은 $hlabel. 원본과 다르게 고치지 말고, 바꿀 일이면 원본부터 고치세요."
  done <<EOF
$cp
EOF
  [ -n "$msg" ] || return 0
  msg="[문서 관계]${msg}"$'\n'"이번 답을 마치기 전에 고치거나, 고칠 필요가 없으면 \`$(ack_cmd '<함께 볼 곳>')\`로 이유를 남기세요(함께 볼 곳 플레이스홀더에는 위의 \`…\` 안 글이나 이름을 넣습니다)."
  jq -n --arg m "$msg" '{hookSpecificOutput: {hookEventName: "PostToolUse", additionalContext: $m}}'
}

# ── 훅: 마치기 직전 ──────────────────────────────────────────────
finalize() {   # $1 = evaluate 결과
  local inst slab sfile tlab tk rule state detail cur
  while IFS=$SEP read -r inst slab sfile tlab tk rule state detail cur; do
    [ -n "$inst" ] || continue
    printf '%s\n' "$NOW$SEP$state$SEP$slab$SEP$tlab$SEP$detail$SEP$sfile" >>"$ST/log"
    printf '%s%s%s\n' "$inst" "$SEP" "$cur" >>"$ST/handled"
  done <<EOF
$1
EOF
  # 짝에 걸리지 않은 「고칠 필요 없음」도 남긴다(보고에서 빠지지 않게)
  if [ -f "$ST/acks" ]; then
    local ts key reason
    while IFS=$SEP read -r ts key reason; do
      [ -n "$key" ] || continue
      printf '%s\n' "$1" | awk -F"$SEP" -v k="$key" '$7 == "acked" && ($5 == k || $4 == k) {f=1} END{exit !f}' && continue
      printf '%s\n' "$NOW${SEP}acked$SEP(짝 없음)$SEP$key$SEP$reason$SEP" >>"$ST/log"
    done <"$ST/acks"
  fi
  rm -f "$ST/acks" "$ST/edited" "$ST/notified"
  printf 'pending\n' >"$ST/base"
  : >"$ST/turn-start"
}
cmd_hook_stop() {
  local input active lines open reason
  input=$(cat)
  active=$(printf '%s' "$input" | jq -r '.stop_hook_active // false' 2>/dev/null)
  prepare || return 0
  lines=$(evaluate)
  open=$(printf '%s\n' "$lines" | awk -F"$SEP" '$7 == "open"')
  if [ -n "$open" ] && [ "$active" != true ]; then
    reason="[문서 관계] 이번 턴에 기준 문서나 관계의 출발점을 고쳤는데, 함께 볼 곳이 그대로입니다."
    reason="$reason"$'\n'"$(printf '%s\n' "$open" | awk -F"$SEP" '{ r = ($6 != "") ? " — " $6 : ""; printf "- %s → %s (`%s`)%s\n", $2, $4, $5, r }')"
    reason="$reason"$'\n'"하나씩 고치거나, 고칠 필요가 없으면 \`$(ack_cmd '<함께 볼 곳>')\`로 이유를 남긴 뒤 마치세요(함께 볼 곳 플레이스홀더에는 \`…\` 안 글을 넣습니다). 최종 보고에는 \`bash .claude/scripts/doc-sync.sh report\` 표를 넣습니다."
    jq -n --arg r "$reason" '{decision: "block", reason: $r}'
    return 0
  fi
  # 막지 않는다 — 한 번 막힌 뒤(stop_hook_active)에도 남은 짝은 「확인 못 함」으로 남긴다
  finalize "$lines"
}

# ── 이유 남기기 ──────────────────────────────────────────────────
cmd_ack() {
  local key=${1:-} reason=${2:-}
  [ -n "$key" ] && [ -n "$reason" ] || { say "쓰는 법: doc-sync.sh ack <함께 볼 곳> \"<이유>\"" >&2; exit 2; }
  reason=$(printf '%s' "$reason" | tr '\n\t' '  ')
  printf '%s\n' "$NOW$SEP$key$SEP$reason" >>"$ST/acks"
  say "남김: $key — 고칠 필요 없음: $reason"
}

# ── 지금 짝 보기 ─────────────────────────────────────────────────
cmd_pairs() {
  prepare || { say "볼 관계 자료 없음"; return 0; }
  local lines; lines=$(evaluate)
  [ -n "$lines" ] || { say "이번 턴에 고친 기준 문서·관계 출발점 없음"; return 0; }
  printf '%s\n' "$lines" | awk -F"$SEP" '{
      s = ($7 == "fixed") ? "고침" : ($7 == "acked") ? "고칠 필요 없음" : ($7 == "mention") ? "파일로 확인 못 함" : "아직";
      printf "%s → %s (`%s`): %s%s\n", $2, $4, $5, s, ($8 != "") ? " — " $8 : "" }'
}

# ── 최종 보고 표 ─────────────────────────────────────────────────
cmd_report() {
  local cutoff=0 lc_ts=0 lc_res=""
  if [ "${1:-}" != --all ] && git rev-parse -q --verify origin/main >/dev/null 2>&1; then
    cutoff=$(git log -1 --format=%ct origin/main 2>/dev/null || echo 0)
  fi
  [ -f "$ST/last-check" ] && IFS=$SEP read -r lc_ts lc_res <"$ST/last-check"
  if [ ! -f "$ST/log" ] || ! awk -F"$SEP" -v c="$cutoff" '$1 >= c {f=1} END{exit !f}' "$ST/log"; then
    say "이번 작업에는 기준 문서나 관계 출발점을 고친 기록이 없습니다."
    return 0
  fi
  say "| 고친 기준 문서 | 함께 볼 곳 | 한 일 | 확인 |"
  say "|---|---|---|---|"
  awk -F"$SEP" -v c="$cutoff" -v lt="${lc_ts:-0}" -v lr="${lc_res:-}" '
    function cell(s) { gsub(/\|/, "\\|", s); return s }
    $1 >= c {
      if ($2 == "fixed") { act = "고침 — 함께 바뀐 파일: " $5;
        chk = (lt >= $1) ? ((lr == "pass") ? "정합성 검사 통과" : "정합성 검사 실패") : "검사 전 — `doc-sync.sh check`" }
      else if ($2 == "acked") { act = "고칠 필요 없음 — " $5; chk = "—" }
      else if ($2 == "mention") { act = "파일로 확인할 수 없는 곳 — 직접 비교한 결과를 적는다"; chk = "—" }
      else { act = "확인 못 함 — 한 번 막힌 뒤에도 고치지도 이유를 남기지도 않음"; chk = "—" }
      printf "| %s | %s | %s | %s |\n", cell($3), cell($4), cell(act), cell(chk)
    }' "$ST/log"
}

# ── 정합성 검사 ──────────────────────────────────────────────────
CP=0; CF=0; CW=0
cpass() { say "통과: $1"; CP=$((CP + 1)); }
cfail() { say "실패: $1"; CF=$((CF + 1)); }
cwarn() { say "경고: $1"; CW=$((CW + 1)); }

# 제목 → GitHub 앵커(슬러그). 영문은 소문자, 문장부호·기호는 지우고, 공백은 「-」(이어진 「-」는 합치지 않음)
#   — .claude/rules/markdown-style.md의 목차 규칙과 같다. 한글·숫자·①②는 남긴다.
slug() {
  printf '%s' "$1" | LC_ALL=C sed -E -e 's/^#+[[:space:]]+//' -e 's/[[:space:]]+$//' | LC_ALL=C tr 'A-Z' 'a-z' \
    | LC_ALL=C sed -e 's/—//g' -e 's/–//g' -e 's/→//g' -e 's/↔//g' -e 's/「//g' -e 's/」//g' -e 's/『//g' -e 's/』//g' \
        -e 's/·//g' -e 's/…//g' -e 's/§//g' -e 's/“//g' -e 's/”//g' -e 's/‘//g' -e 's/’//g' \
        -e 's/🟥//g' -e 's/🔵//g' -e 's/🟡//g' -e 's/✅//g' \
    | LC_ALL=C tr -d '\041-\054\056\057\072-\100\133-\136\140\173-\176' | LC_ALL=C sed -e 's/ /-/g'
}
# 맨 위 색인(## 목차) 안 링크의 앵커들
index_anchors() {
  LC_ALL=C awk '/^[ \t]*```/ { f = !f } !f && /^## 목차/ { on = 1; next } on && !f && /^(# |## )/ { exit } on { print }' "$1" \
    | LC_ALL=C grep -oE '\]\(#[^)]+\)' | LC_ALL=C sed -E 's/^\]\(#//; s/\)$//'
}
# 문서의 제목마다 앵커(목차 제목은 뺀다)
heading_slugs() {
  local h
  LC_ALL=C awk '/^[ \t]*```/ { f = !f; next } !f && /^#+ / && !/^## 목차/ { print }' "$1" | while IFS= read -r h; do slug "$h"; printf '\n'; done
}
# 등록된 위치인가 — doc-graph.json docs의 files(파일·글롭·끝이 /인 폴더) 중 하나에 들면
is_registered() {
  local f=$1 e
  while IFS= read -r e; do
    [ -n "$e" ] || continue
    if has_glob "$e" || [[ "$e" == */ ]]; then printf '%s\n' "$f" | grep -qE "$(glob_re "$e")" && return 0
    else [ "$f" = "$e" ] && return 0; fi
  done <<EOF
$REGISTERED
EOF
  return 1
}
REGISTERED=""
check_registry() {
  local must warn p f
  REGISTERED=$(gq -r '(.docs // [])[] | (.files // [])[]')
  must=$(gq -r '(.registry.must_register // [])[]')
  warn=$(gq -r '(.registry.warn // [])[]')
  while IFS= read -r p; do
    [ -n "$p" ] || continue
    while IFS= read -r f; do
      [ -n "$f" ] || continue
      case "${f##*/}" in .DS_Store|.gitkeep) continue ;; esac
      is_registered "$f" || cfail "등록 안 된 문서 $f — doc-graph.json에 등록하거나 지우세요(결정은 이미 있는 기준 문서에 넣습니다 — SKILL.md §2.2 「살아 있는 문서」 4번)"
    done <<EOF
$(git ls-files -co --exclude-standard -- "$p" 2>/dev/null)
EOF
  done <<EOF
$must
EOF
  while IFS= read -r p; do
    [ -n "$p" ] || continue
    while IFS= read -r f; do
      [ -n "$f" ] || continue
      case "${f##*/}" in .DS_Store|.gitkeep) continue ;; esac
      is_registered "$f" || cwarn "$f — 일이 끝났으면 결론을 기준 문서로 옮기고 지우세요"
    done <<EOF
$(git ls-files -co --exclude-standard -- "$p" 2>/dev/null)
EOF
  done <<EOF
$warn
EOF
  return 0
}
# 살아 있는 문서 맨 위 색인 — ① 있나 ② 앵커가 제목과 맞나 ③ 그 문서가 기준인 사실의 제목이 색인에 있나
check_indexes() {
  local did dname dfiles f anchors slugs a bad n fname fsec h s
  while IFS=$SEP read -r did dname dfiles <&6; do
    f=$(first_file "$dfiles") || continue
    if ! grep -q '^## 목차' "$TOP/$f"; then
      cfail "${dname}($f)에 맨 위 색인(## 목차 — 「무엇을 찾나 → 어느 제목」)이 없음 — 그 문서의 템플릿대로 넣습니다"; continue
    fi
    anchors=$(index_anchors "$TOP/$f"); slugs=$(heading_slugs "$TOP/$f"); bad=""; n=0
    while IFS= read -r a; do
      [ -n "$a" ] || continue; n=$((n + 1))
      printf '%s\n' "$slugs" | grep -qxF -- "$a" || bad="$bad #$a"
    done <<EOF
$anchors
EOF
    if [ -n "$bad" ]; then cfail "${dname}($f) 색인의 앵커가 제목과 맞지 않음:$bad — 제목을 바꿨으면 색인 줄도 고칩니다"
    elif [ "$n" = 0 ]; then cfail "${dname}($f) 색인에 링크가 없음"
    else cpass "${dname} 색인 앵커 ${n}개가 제목과 맞음"; fi
    while IFS=$SEP read -r fname fsec; do
      [ -n "$fsec" ] || continue
      h=$(LC_ALL=C awk -v p="$fsec" '/^[ \t]*```/ { f = !f; next } !f && index($0, p) == 1 { print; exit }' "$TOP/$f")
      [ -n "$h" ] || continue
      s=$(slug "$h")
      printf '%s\n' "$anchors" | grep -qxF -- "$s" || cfail "${dname}($f) 색인에 「${h#\#* }」 줄이 없음 — 「${fname}」의 기준 위치라 색인에서 가리킵니다"
    done <<EOF
$(gq -r --arg s "$SEP" --arg d "$did" '(.facts // [])[] | select(.home.doc == $d and .home.section) | [.name, .home.section] | join($s)')
EOF
  done 6< <(gq -r --arg s "$SEP" '(.docs // [])[] | select(.index == true) | [.id, .name, ((.files // []) | join("|"))] | join($s)')
  return 0
}
norm() { LC_ALL=C tr -d '[:space:]' | LC_ALL=C sed -e 's/[[:punct:]]//g'; }
# 줄 값: 줄 앞부분 뒤 글에서 끝의 지위 표시 「(…)」를 빼고, 「 — 」 앞까지만 본다. 사본은 문서 말투에 맞춰
#   끝맺음을 바꿔 적기도 하니(「나눕니다」→「나눈다」) 단어가 셋 이상이면 마지막 단어(서술어)는 첫 글자만 보고,
#   그보다 짧으면 끝의 말맺음만 뺀다. (첫 글자 — 한글 한 글자는 UTF-8 3바이트)
line_value() {
  LC_ALL=C sed -E -e "s/^[[:space:]]*//" | LC_ALL=C awk -v p="$1" '{ if (index($0, p) == 1) $0 = substr($0, length(p) + 1); print }' \
    | LC_ALL=C sed -E -e 's/[[:space:]]*\([^()]*\)[[:space:]]*$//' -e 's/ — .*$//' -e 's/^[[:space:]]+//' -e 's/[[:space:]]+$//' -e 's/[.]+$//' \
    | LC_ALL=C awk '{ if (NF >= 3) { w = $NF; c = substr(w, 1, 1); $NF = substr(w, 1, (index("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", c) > 0) ? 1 : 3) } else sub(/(습니다|합니다|입니다|니다|는다|한다|다|요)$/, ""); print }'
}
first_file() {   # |로 이은 파일 중 처음 있는 것
  local p IFS_OLD=$IFS; IFS='|'
  for p in $1; do [ -f "$TOP/$p" ] && { IFS=$IFS_OLD; printf '%s' "$p"; return 0; }; done
  IFS=$IFS_OLD; return 1
}
cmd_check() {
  if ! load_graph; then say "문서 정합성: 볼 관계 자료 없음 — 건너뜀"; return 0; fi
  compute_stages
  local fid fname hfiles hsec hline hregex creq ctype cfiles csec cline cregex cph cname hf cf hv cv
  # 1·2·5 사실마다 — 사본이 기준과 같은가, 있어야 할 줄이 있는가, 패키지 이름이 맞는가
  while IFS=$SEP read -r fid fname hfiles hsec hline hregex creq ctype cfiles csec cline cregex cph cname <&5; do
    hf=$(first_file "$hfiles") || hf=""
    if [ "$ctype" = required ]; then
      reached "$creq" || continue
      [ -n "$hf" ] || continue
      if [ -n "$(extract_work "$hf" "$hsec" "$hline" 0)" ]; then cpass "$fname 줄이 $hf 「${hsec#\#\# }」에 있음"
      else cfail "$fname 줄(\`$hline\`)이 $hf 「${hsec#\#\# }」에 없음 — 기획서 템플릿(1-intent.md §4.1)대로 채웁니다"; fi
      continue
    fi
    [ -n "$hf" ] || continue
    cf=$(first_file "$cfiles") || cf=""
    case "$ctype" in
      contains_home_value)
        hv=$(extract_work "$hf" "$hsec" "$hline" 0 | line_value "$hline")
        case "$hv" in ""|"{"*) continue ;; esac
        [ -n "$cf" ] || { cfail "${cname}이(가) 없음 — 기준($hf)의 $fname 값을 옮겨 둡니다"; continue; }
        cv=$(extract_work "$cf" "$csec" "$cline" 0)
        if [ -z "$cv" ]; then cfail "$cname 항목(${csec:-$cline})이 $cf 에 없음"; continue; fi
        if printf '%s' "$cv" | norm | grep -qF -- "$(printf '%s' "$hv" | norm)"; then
          cpass "${cname}에 ${fname} 값이 기준과 같게 있음"
        else
          cfail "${cname}이(가) 기준과 다름 — 기준($hf)의 값 「${hv}…」를 사본에 그대로 옮깁니다(기준이 우선합니다)"
        fi ;;
      regex_equal)
        hv=$(LC_ALL=C grep -oE "$hregex" "$TOP/$hf" 2>/dev/null | head -1 | LC_ALL=C sed -E "s/$hregex/\\1/")
        [ -n "$hv" ] || continue
        [ -n "$cf" ] || continue
        cv=$(LC_ALL=C grep -oE "$cregex" "$TOP/$cf" 2>/dev/null | head -1 | LC_ALL=C sed -E "s/$cregex/\\1/")
        if [ -z "$cv" ] || { [ -n "$cph" ] && [[ "$cv" == "$cph"* ]]; }; then
          cfail "${cname}이(가) 비어 있음 — 앱은 \`$hv\`"
        elif [ "$cv" = "$hv" ]; then cpass "$fname 같음: $hv"
        else cfail "$fname 다름 — $cname \`$cv\`, 앱 코드($hf) \`$hv\` — 기준(앱 코드)대로 고칩니다"; fi ;;
    esac
  done 5< <(gq -r --arg s "$SEP" '
    . as $g | (($g.docs // []) | map({key: .id, value: .}) | from_entries) as $D
    | ($g.facts // [])[] | . as $f
    | ($f.home.files // ($D[$f.home.doc // ""].files // [])) as $hf
    | ( (if $f.required_from and $f.home.line then
          [[$f.id, $f.name, ($hf | join("|")), ($f.home.section // ""), $f.home.line, "", $f.required_from, "required", "", "", "", "", "", ""]]
        else [] end)[],
        (($f.copies // [])[] | select(.check == "contains_home_value" or .check == "regex_equal")
          | [$f.id, $f.name, ($hf | join("|")), ($f.home.section // ""), ($f.home.line // ""), ($f.home.regex // ""), "",
             .check, ((.files // ($D[.doc // ""].files // [])) | join("|")), (.section // ""), (.line // ""), (.regex // ""),
             (.placeholder // ""), (.name // "")]) )
    | join($s)')
  # 3·4 문서마다 — 살아 있어야 할 문서가 있나, 지웠어야 할 메모가 남았나
  local did dname dfiles dreq dgone
  while IFS=$SEP read -r did dname dfiles dreq dgone <&5; do
    if [ -n "$dreq" ] && reached "$dreq"; then
      if first_file "$dfiles" >/dev/null; then cpass "$dname 있음"
      else cfail "${dname}(${dfiles%%|*})이(가) 없음 — 「${dreq}」에 들어섰으니 있어야 합니다"; fi
    fi
    if [ -n "$dgone" ] && reached "$dgone"; then
      if f=$(first_file "$dfiles"); then cfail "${dname}($f)이(가) 남아 있음 — 「${dgone}」 뒤에는 지웁니다"
      else cpass "$dname 지워짐"; fi
    fi
  done 5< <(gq -r --arg s "$SEP" '(.docs // [])[] | select(.required_from or .must_not_exist_from)
    | [.id, .name, ((.files // []) | join("|")), (.required_from // ""), (.must_not_exist_from // "")] | join($s)')
  # 6·7 등록 안 된 문서, 맨 위 색인
  check_registry
  check_indexes
  printf '%s\n' "$NOW$SEP$([ "$CF" = 0 ] && echo pass || echo fail)" >"$ST/last-check"
  say "문서 정합성: 통과 $CP · 실패 $CF$([ "$CW" -gt 0 ] && printf ' · 경고 %s' "$CW")"
  [ "$CF" = 0 ] || exit 1
}

# ── 관계도 페이지 ────────────────────────────────────────────────
cmd_map() {
  local static=0 out="" tpl="" data
  [ "${1:-}" = --static ] && { static=1; shift; }
  out=${1:-$ST/doc-map.html}
  case "$out" in /*) ;; *) out="$PWD/$out" ;; esac
  local gfile=$GRAPH
  [ -f "$gfile" ] || gfile="$TOP/payload/.claude/doc-graph.json"   # 하네스 저장소에서 원본으로 만들 때
  [ -f "$gfile" ] || { say "멈춤: .claude/doc-graph.json 없음" >&2; exit 1; }
  for tpl in "$out" "$TOP/docs/doc-map.html" "$TOP/payload/docs/doc-map.html"; do
    [ -f "$tpl" ] && grep -q 'id="doc-graph"' "$tpl" && break
    tpl=""
  done
  [ -n "$tpl" ] || { say "멈춤: 관계도 템플릿(docs/doc-map.html)을 찾지 못함" >&2; exit 1; }
  G=$(command jq . "$gfile" | tr -d '\r')
  if [ "$static" = 1 ]; then
    data=$(gq -c '. + {reached: null}')
  else
    compute_stages
    local ids="" id files
    while IFS=$SEP read -r id files <&5; do
      target_exists "$files" "" && ids="$ids$id,"
    done 5< <(gq -r --arg s "$SEP" '.docs[] | select((.files // []) | length > 0) | [.id, (.files | join("|"))] | join($s)')
    data=$(gq -c --arg ids "$ids" --arg r "$REACHED" '
      ($ids | split(",") | map(select(. != ""))) as $now
      | . + {reached: ($r | split("|") | map(select(. != "")))}
      | .docs |= map(. + {now: ((.id) as $i | $now | index($i) != null)})')
  fi
  local tmp; tmp=$(mktemp "$ST/map.XXXXXX")
  printf '%s\n' "$data" | LC_ALL=C sed 's#</#<\\/#g' >"$tmp.json"
  awk -v jf="$tmp.json" '
    skip && /<\/script>/ { skip = 0 }
    skip { next }
    { print }
    /<script id="doc-graph"/ { while ((getline l < jf) > 0) print l; skip = 1 }' "$tpl" >"$tmp"
  mkdir -p "$(dirname "$out")" && mv "$tmp" "$out" && chmod 644 "$out"
  rm -f "$tmp.json"
  say "관계도: $out"
}

case "${1:-}" in
  check) shift; cmd_check "$@" ;;
  ack) shift; cmd_ack "$@" ;;
  report) shift; cmd_report "$@" ;;
  pairs) shift; cmd_pairs ;;
  map) shift; cmd_map "$@" ;;
  hook-edit) cmd_hook_edit ;;
  hook-stop) cmd_hook_stop ;;
  *) sed -n '7,15p' "$0" >&2; exit 2 ;;
esac
exit 0
