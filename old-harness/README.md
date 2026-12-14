# old-harness — 닫은 옛 길 보관함

- 여기 있는 것은 2026-12에 닫은 「옛 길」(2단계를 Flutter 목업 캔버스로 만들던 길, `layout=v1`)의 문서와 틀입니다.
- 지금 하네스는 이 폴더를 쓰지 않습니다. `payload/` 밖이라 프로젝트에 복사되지도 않습니다.
- 고치지 않습니다. 옮길 때 내용을 그대로 두었습니다. 그래서 문서 안 경로(`.claude/skills/…`·`.claude/templates/…`)는 옛 자리 그대로입니다 — 이 폴더 안의 같은 경로로 읽으세요.
- 옛 길이 마지막으로 살아 있던 커밋은 main의 cc31595

## 들어 있는 것

- `skills/idea-to-mvp/references/` — 2-0(개발환경) · 2-1(목업, 더할 기능 예시) · 2-2(디자인 개선) · 2-3(개성 입히기) · 2-4(머무는 공간, 공간 예시) · 3-frontend-build(남은 화면·배포)
- `skills/design-system/` — 세 층 토큰 디자인 시스템 스킬(참고 디자인 분석 `reference-analysis.md` 포함)
- `templates/mockup-canvas/` — 목업 캔버스 틀
- `templates/sample-map/` — 견본 지도 틀
- `scripts/stage-shots.sh` — 지난 단계 그림 찍기
- `eval-scenarios-v1.md` — 옛 길 문서에 걸려 있던 실사고 색인

## 새 길로 옮겨 간 것 (여기 원문이 남아 있지만 정본은 새 자리)

- 도구 점검·판 고정·앱 뼈대·개발 기기 → `payload/.claude/skills/idea-to-mvp/references/3-0-foundation.md`
- 서체 넣기 규칙, 여럿을 함께 띄울 때의 사고, 비교안 에이전트에게 주던 금지 줄, 문구 검사·화면 밖 검사 지시서, 버전 번호, 지인과 보고 고치기 → `3-kstyle-port.md`
- 글자 배율, 동작 줄이기, 한국어 입력 → `3-flutter-quality.md` Q16·Q22·Q23
- 플레이 콘솔 준비와 첫 판 올리기 → `4-0-backend-prep.md` §3.7
- 상태 흉내 파일 틀 → `payload/.claude/templates/firebase/app/lib/core/dev_state/`
