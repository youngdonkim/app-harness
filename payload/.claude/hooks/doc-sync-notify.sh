#!/bin/bash
# doc-sync-notify.sh — PostToolUse(Edit·Write·MultiEdit·NotebookEdit) 알림
#
# AI가 파일을 고친 직후, 그 파일이 .claude/doc-graph.json에서 어떤 사실의 정본이거나
# 지금 단계에서 살아 있는 관계의 출발점이면 「함께 볼 곳」을 AI에게 알린다. 막지 않는다 —
# 확인은 답을 마치기 직전(doc-sync-stop.sh)이 한다. 사본 자리를 고쳤으면 정본 자리를 알린다.
#
# 알림은 hookSpecificOutput.additionalContext(JSON, 표준 출력)로 낸다 — 클로드 코드가 도구 결과 옆에
#   붙여 AI가 다음 요청에서 읽는다(https://code.claude.com/docs/en/hooks 「Add context for Claude」).
# 알리지 않는 것: material 관계, 지금 단계에서 죽은 관계, 이 프로젝트에 아직 없는 대상,
#   이번 턴에 같은 내용으로 이미 알린 짝 — 알림이 많으면 아무도 안 본다.
# 판단은 전부 .claude/scripts/doc-sync.sh hook-edit가 한다. 이 파일은 작업 폴더를 맞춰 넘기기만 한다.
# 작업 폴더: stdin JSON의 cwd가 먼저, CLAUDE_PROJECT_DIR은 폴백(auto-wip-commit.sh와 같음).
# jq·git·관계 자료가 없으면 조용히 끝낸다. 언제나 0으로 끝난다(도구는 이미 돌았다).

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
printf '%s' "$INPUT" | bash "$SYNC" hook-edit 2>/dev/null
exit 0
