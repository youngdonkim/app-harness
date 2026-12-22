#!/bin/bash
# doc-sync-stop.sh — Stop 확인 (auto-wip-commit.sh가 맨 앞에서 부른다 — 따로 등록하지 않는다)
#
# AI가 답을 마치려는 순간, 이번 턴에 바뀐 파일을 git으로 모아(셸 명령으로 고친 파일도 잡힌다)
# 그 파일이 기준·출발점인 살아 있는 관계마다 짝(함께 볼 곳)이 함께 바뀌었는지 본다.
#   - 짝이 그대로이고 「고칠 필요 없음」 이유(doc-sync.sh ack)도 없으면 → 막는다:
#     표준 출력에 {"decision":"block","reason":…}를 내고 0으로 끝난다.
#   - 이미 한 번 막혀 이어 가는 중(입력의 stop_hook_active가 true)이면 → 막지 않는다.
#     남은 짝은 「확인 못 함」으로 기록해 최종 보고 표(doc-sync.sh report)에 남긴다.
#   공식 문서(https://code.claude.com/docs/en/hooks 「Stop」): stop_hook_active는 "true when Claude Code is
#   already continuing as a result of a stop hook" — 이 값을 보고 맴돌기를 막으라고 한다.
#
# 왜 auto-wip-commit.sh 안에서 부르나: 같은 이벤트에 걸린 훅은 순서대로가 아니라 함께(병렬로) 돈다
#   (공식 문서: "When an event fires, its matching hooks run in parallel"). 이 확인은 「커밋 안 된 변경 =
#   이번 턴 변경」에 기대므로 자동 임시 저장 커밋보다 먼저 끝나야 하고, 막을 때는 커밋도 하지 않아야
#   다음 확인이 같은 변경을 다시 본다. 그래서 auto-wip-commit.sh가 이 파일을 먼저 부르고, 막는 출력이
#   나오면 그것을 그대로 내고 커밋하지 않고 끝난다.
#
# 판단은 전부 .claude/scripts/doc-sync.sh hook-stop이 한다. 이 파일은 작업 폴더를 맞춰 넘기기만 한다.
# jq·git·관계 자료가 없으면 아무것도 내지 않고 0으로 끝난다(막지 않음).

set -uo pipefail
INPUT=$(cat)
command -v jq >/dev/null 2>&1 || exit 0
HOOK_CWD=$(printf '%s' "$INPUT" | jq -r '.cwd // empty' 2>/dev/null | tr -d '\r')
for d in "$HOOK_CWD" "${CLAUDE_PROJECT_DIR:-}" "$(pwd)"; do
  if [ -n "$d" ] && [ -d "$d" ]; then cd "$d" 2>/dev/null && break; fi
done
TOP=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
SYNC="$TOP/.claude/scripts/doc-sync.sh"
[ -f "$SYNC" ] || exit 0
printf '%s' "$INPUT" | bash "$SYNC" hook-stop 2>/dev/null
exit 0
