# sync-main — 코드 검토 (`simplify` → `code-review`)

- 읽는 때: `SKILL.md` 3번, 그리고 idea-to-mvp 3단계 끝(`3-kstyle-port.md` §2.8).
- **두 스킬을 Skill 도구로 정식으로 부른다.** 검토 에이전트 하나에 짧은 지시로 맡기고 표시만 남기지 않는다. 그렇게 했더니 뒤이어 부른 `simplify`가 같은 변경에서 20개, 17개(관점끼리 겹친 것 포함)를 더 찾았다.
- 둘은 Claude Code에 들어 있는 스킬이다. 부를 수 없으면 비슷한 것으로 대신하지 않고 멈춰 알린다.

## 1. 대상

- `git merge-base origin/main HEAD`부터 지금 작업 트리까지, 내가 바꾼 코드 전부. `lib/`·`test/`·`functions/src/`와 **안드로이드·iOS 전용 코드(`android/`·`ios/`의 Kotlin·Java·Swift)**도 넣는다.
- 고치지 않는 것: 생성 파일(`*.g.dart`·`*.freezed.dart`·`firebase_options_*.dart`·`app_localizations*.dart`), `lib/dev/`, 그림, K-스타일 템플릿에서 온 파일(`lib/shared/kstyle/`·`lib/core/design/kstyle/` — 고칠 것은 하네스 제안으로 보고).
- 바뀐 코드가 이미 있는 것과 겹치는지는 저장소 전체에서 찾는다.
- 파일이 40개를 넘으면 폴더로 20~30개씩 나눠 2번을 배치마다 돌린다. 같은 파일을 고칠 수 있어 배치는 차례로 한다. 끊겨서 표시가 없으면 처음부터 다시 한다.

## 2. `simplify`

- 인자: 대상 범위와 「화면에 보이는 것과 동작은 바꾸지 않는다. 생성 파일은 뺀다」.
- 네 관점(재사용·단순화·효율·깊이)을 에이전트 넷에 하나씩 맡긴다. 합치거나 찾을 개수를 제한하지 않는다. 지시서에는 `AGENTS.md` 「위임」의 세 줄을 넣는다.
- 화면이나 동작이 바뀌는 제안은 반영하지 않고 보고의 「정할 것」에 남긴다.
- 고쳤으면 `fvm flutter analyze`·`fvm dart analyze`·관련 테스트를 통과시키고 3으로 간다.

## 3. `code-review`

- 인자: `high`와 대상 범위. **`simplify`가 고친 뒤의 코드를 본다.** 커밋 안 된 것도 범위에 든다고 적는다.
- 이번 변경이 만든 버그는 고친다. 재현하는 테스트를 먼저 만든다. 전부터 있던 버그는 고치지 않고 보고에 적는다.
- 고친 것이 있으면 **그 고친 부분만** 범위로 `code-review`를 한 번 더 부른다. 고치면서 남은 쓸모없는 코드와 중복도 함께 본다. 두 번째에도 버그가 나오면 고치지 않고 멈춰 보고한다.

## 4. 끝내기

1. 코드가 바뀌었으면 `fvm flutter analyze`·`fvm dart analyze`·`fvm flutter test --exclude-tags golden`을 통과시킨다(`functions/src/`면 그 폴더의 lint·build·test). `lib/`가 바뀌었으면 화면도 다시 본다 — 「보내줘」 뒤면 `SKILL.md` 4번에서 폰으로, 3단계 끝이면 개발 버전으로.
2. 표시를 남긴다. 고칠 것이 없어도 남긴다. 두 스킬이 끝나기 전에는 만들지 않는다. `git status`에 `.env*`·키 파일이 보이면 멈춘다.
   ```bash
   git add -A && git commit --allow-empty -m "chore: 코드 검토 반영 — <한 줄 요약 또는 고칠 것 없음>"
   ```
   `sync-main.sh`가 이 제목을 찾는다. 제목을 바꾸면 스크립트의 `MARK_RE`도 바꾼다.
3. 「보내줘」 뒤였다면 이어서 보낼지 정한다.
   - 사용자가 보는 화면과 동작이 그대로 → `SKILL.md` 4번(폰 화면 확인)으로 이어 간다.
   - 달라졌거나 사람이 정할 버그가 나왔다 → 보내지 않는다. 무엇이 달라졌는지 보고하고 「보내줘」를 다시 받는다.
4. 보고: `simplify`가 고친 것 · `code-review`가 찾은 것과 고친 것 · 남긴 것(전부터 있던 버그, 정할 것).
