#!/usr/bin/env bash
# kstyle-sync.sh — (하네스 저장소 전용) vendor/k-style-ui-ux/ 를 K-스타일 저장소의 새 판으로 통째로 바꿔 끼운다.
#
# 쓰는 법 (하네스 저장소 최상위에서):
#   .claude/scripts/kstyle-sync.sh --from <K-스타일 저장소 로컬 경로> [--dry-run]
#   .claude/scripts/kstyle-sync.sh [--ref <태그·브랜치·커밋>] [--dry-run]     # --from이 없으면 GitHub에서 임시 폴더로 받는다
#
# 하는 일:
#   ① 원본 plugins/k-style-ui-ux/ 와 LICENSE, loop/sim_user.md 를 찾는다.
#   ② payload/.claude/vendor/k-style-ui-ux/ 를 지우고 원본으로 채운다(__pycache__·.DS_Store 제외). 안의 파일은 고치지 않는다.
#   ③ LICENSE-kstyle.txt · sim_user.md · k-style-ui-ux.VERSION(repo·version·commit·date)을 다시 쓴다.
#   ④ 루트 .claude/vendor/ 미러에 같은 내용을 맞춘다(payload가 원본 — 이 저장소 AGENTS.md).
#   ⑤ K-스타일 부품 정의(core/foundation/specimens.html·components.css·derive.py)가 바뀌었으면
#      「Flutter 부품 묶음을 점검하라」고 알린다 — 3단계가 HTML 부품을 Flutter 위젯으로 옮기는 틀은 이 셋을 기준으로 짠다.
#   --dry-run 이면 ①과 ⑤만 하고 무엇이 바뀔지 보인 뒤 아무것도 쓰지 않는다.
set -euo pipefail

REPO_URL="https://github.com/vmc-inner-circle/k-style-ui-ux"
FROM="" REF="" DRY=0
while [ $# -gt 0 ]; do
  case "$1" in
    --from) FROM="${2:?--from 경로 필요}"; shift 2 ;;
    --ref) REF="${2:?--ref 필요}"; shift 2 ;;
    --dry-run) DRY=1; shift ;;
    -h|--help) sed -n '2,17p' "$0"; exit 0 ;;
    *) echo "모르는 옵션: $1" >&2; exit 2 ;;
  esac
done

ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
VENDOR_P="$ROOT/payload/.claude/vendor"
VENDOR_M="$ROOT/.claude/vendor"
[ -d "$ROOT/payload/.claude" ] || { echo "payload/.claude 가 없다 — 하네스 저장소 최상위에서 실행한다" >&2; exit 1; }

TMP=""
cleanup() { [ -n "$TMP" ] && rm -rf "$TMP"; return 0; }
trap cleanup EXIT

if [ -z "$FROM" ]; then
  TMP="$(mktemp -d "${TMPDIR:-/tmp}/kstyle-sync.XXXXXX")"
  if [ -n "$REF" ]; then
    git clone -q "$REPO_URL" "$TMP/src" && git -C "$TMP/src" checkout -q "$REF"
  else
    git clone -q --depth 1 "$REPO_URL" "$TMP/src"
  fi
  FROM="$TMP/src"
fi

if [ -n "$(git -C "$FROM" status --porcelain 2>/dev/null)" ]; then
  echo "경고: $FROM 에 커밋하지 않은 변경이 있다 — 그대로 vendor에 들어가면 커밋 해시(commit=)와 내용이 어긋난다. 커밋하거나 stash한 뒤 다시 돌리는 것을 권한다" >&2
fi

SRC="$FROM/plugins/k-style-ui-ux"
[ -f "$SRC/.claude-plugin/plugin.json" ] || { echo "플러그인을 못 찾음: $SRC" >&2; exit 1; }
[ -f "$FROM/LICENSE" ] || { echo "LICENSE 없음: $FROM" >&2; exit 1; }

VERSION="$(sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$SRC/.claude-plugin/plugin.json" | head -1)"
COMMIT="$(git -C "$FROM" rev-parse --short=12 HEAD 2>/dev/null || echo unknown)"
OLD="$(sed -n 's/^version=//p' "$VENDOR_P/k-style-ui-ux.VERSION" 2>/dev/null || true)"
OLDC="$(sed -n 's/^commit=//p' "$VENDOR_P/k-style-ui-ux.VERSION" 2>/dev/null || true)"
echo "원본: $SRC"
echo "지금 ${OLD:-없음} (${OLDC:-없음}) → ${VERSION} (${COMMIT})"

EXCL=(--exclude __pycache__ --exclude .DS_Store)

# ⑤ 부품 정의 세 파일이 지금 vendor 판과 다른지 본다(쓰기 전에 — 쓰고 나면 비교할 옛 판이 없다)
PARTS=(core/foundation/specimens.html core/foundation/components.css core/foundation/derive.py)
PARTS_CHANGED=()
for f in "${PARTS[@]}"; do
  if [ ! -f "$VENDOR_P/k-style-ui-ux/$f" ] || ! cmp -s "$SRC/$f" "$VENDOR_P/k-style-ui-ux/$f"; then PARTS_CHANGED+=("$f"); fi
done
parts_notice() {
  [ "${#PARTS_CHANGED[@]}" -eq 0 ] && return 0
  echo "알림: K-스타일 부품 정의가 바뀌었다 — ${PARTS_CHANGED[*]}"
  echo "  → 3단계가 쓰는 Flutter 부품 묶음(payload/.claude/templates/kstyle-flutter/ — 골격 위젯 lib/shared/kstyle/·토큰 변환 ks_tokens.py)을 이 판에 맞춰 점검한다. 부품 목록(specimens.html)에 새로 생기거나 사라진 부품, components.css의 규칙(골격이 옮긴 클래스는 ks_prepare.py의 SKELETON_CLASSES), derive.py의 색 계산과 꼬리 규칙(ks_tokens.py의 REQUIRED·TAIL)이 대상이다."
}

if [ "$DRY" = 1 ]; then
  echo "[dry-run] payload 폴더와의 차이:"
  mkdir -p "$VENDOR_P/k-style-ui-ux"
  rsync -ani --delete "${EXCL[@]}" "$SRC/" "$VENDOR_P/k-style-ui-ux/" | sed 's/^/  /' | head -60
  parts_notice
  echo "[dry-run] 아무것도 쓰지 않았다"
  exit 0
fi

mkdir -p "$VENDOR_P"
rsync -a --delete "${EXCL[@]}" "$SRC/" "$VENDOR_P/k-style-ui-ux/"
cp "$FROM/LICENSE" "$VENDOR_P/LICENSE-kstyle.txt"
[ -f "$FROM/loop/sim_user.md" ] && cp "$FROM/loop/sim_user.md" "$VENDOR_P/sim_user.md"
cat > "$VENDOR_P/k-style-ui-ux.VERSION" <<EOV
repo=vmc-inner-circle/k-style-ui-ux
version=$VERSION
commit=$COMMIT
date=$(date +%Y-%m-%d)
EOV

mkdir -p "$VENDOR_M"
rsync -a --delete "${EXCL[@]}" "$VENDOR_P/" "$VENDOR_M/"
parts_notice
echo "끝: payload와 루트 미러를 맞췄다 — 이어서 고정 PRD 시범을 한 번 돌려 3단계 Flutter 이식 규칙이 깨지지 않는지 본다"
