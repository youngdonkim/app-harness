# sync-main — 팀원 길과 「PR 합쳐줘」

- **테스트 안 됨** — 아래 길(역할 조회·PR·`merge-pr`)은 GitHub 계정 둘(오너·팀원)로 한 바퀴 돌리기 전에는 테스트되지 않았다. 처음 쓸 때는 출력을 한 줄씩 읽고, 예상과 다르면 멈춰 보고한다.
- 읽는 때: `SKILL.md` 2번 `역할:`이 `팀원`(조회 실패 포함)일 때, 또는 사람이 「PR 합쳐줘」라고 할 때.
- `SKILL.md`의 1~7번(테스트와 세션 확인·`status`·코드 검토·폰 화면 확인·`catch-up`·검사·메시지 파일)은 그대로 한다. 메시지에 `Co-Authored-By`·「Generated with」 줄을 넣지 않는 것도 같다.

## 1. 팀원 — 보내기

```bash
.claude/scripts/sync-main.sh send .git/sync-main/message.txt
```

- 스크립트가 같은 모습을 `team/<GitHub 로그인>` 브랜치에 force 없이 쌓아 올리고, PR이 없으면 열고(검토자 = 저장소 주인), 있으면 제목·본문을 새 메시지로 고친다.
- 마지막 줄 `PR: #N <주소>` → 보고. 앞줄에 `열린 PR에 이어 올림 (#N)`이 있으면 보고에 그대로 적는다 — 아직 안 합쳐진 앞 일과 한 PR에 섞였다는 의미다.
- `검토자 지정 실패` → PR은 그대로다. 보고에 「PR 페이지에서 검토자를 직접 지정해 주세요」.
- `역할: 팀원 (권한 조회 실패 — 팀원으로 다룸)`이었으면 보고에 「권한 조회가 안 돼 팀원 길로 보냈습니다 — 오너라면 `with-owner.sh --check`로 계정을 확인해 주세요」.
- 로컬 main은 옮기지 않는다(검토 표시가 남게). 오너가 합치면 다음 `catch-up`이 맞춘다.
- 보고: `✓ PR #N을 올렸습니다 — <주소>, 검토자 <오너>` · 「합치기는 오너 담당이라 여기서 멈춥니다」.

## 2. 오너 — 「PR 합쳐줘」

1. `sync-main.sh status` — `역할: 오너`가 아니면 멈춘다(「합치기는 오너 담당입니다」).
2. diff를 읽는다: `.claude/scripts/with-owner.sh gh pr view <N> --json title,body,headRefName,state`, `.claude/scripts/with-owner.sh gh pr diff <N>`.
   - 바뀐 파일이 300개가 넘는 PR은 GitHub이 그만큼 큰 차이를 반환하지 않아 `gh pr diff`가 실패한다(실제로 겪음). 같은 실패를 되풀이하지 말고 `git fetch origin pull/<N>/head` 뒤 `git diff origin/main...FETCH_HEAD`로 로컬에서 읽는다.
3. 멈출 때: 화면 코드(`lib/`)가 바뀌었는데 PR 본문에 `폰 확인:` 줄이 없음 / 보안이 걸린 코드(로그인·보안 규칙·결제·업로드·서명·딥링크)인데 `/security-review` 흔적이 없음 / diff에서 버그가 보임. 이유를 보고하고 사람의 말을 기다린다. PR 댓글은 사람이 시킬 때만.
4. 메시지 파일을 Write 도구로 쓴다(첫 줄 = 제목, 나머지 = 본문, AI 표시 줄 없음). 끝의 ` (#N)`은 스크립트가 붙인다. 파일을 안 주면 PR 제목·본문을 쓴다.
5. `.claude/scripts/sync-main.sh merge-pr <N> .git/sync-main/message.txt`
   - `합침: #N → main <sha>` → 보고. 스크립트가 이어서 `catch-up`으로 로컬을 맞춘다.
   - `멈춤: CI 실패 — 합치지 않음, PR은 그대로` → 팀원에게 전할 실패 요약을 보고한다.
   - `CI 없음:` 줄 → 보고에 「이 PR엔 CI 검사가 안 붙어 있었습니다」.
   - `멈춤: 합치기 실패` (충돌 등) → 팀원이 `catch-up`으로 풀고 다시 `send`해야 한다고 보고한다.

- 근거 두 가지 — 스크립트가 이렇게 하는 이유이니 손으로 할 때도 지킨다.
  - push 직후에는 GitHub이 CI 검사를 등록하는 데 몇 초 걸려 「검사 없음」으로 잘못 단정한 일이 있었다 — 첫 조회 한 번으로 정하지 않고 20초 뒤 한 번 더 본다.
  - `gh pr merge`가 0이 아닌 코드로 끝났는데 서버에서는 합쳐진 일이 있었다 — 성공은 종료 코드가 아니라 `gh pr view --json state`가 `MERGED`인지로 판정한다.
