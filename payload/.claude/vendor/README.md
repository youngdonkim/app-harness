# vendor/ — 밖에서 받아 온 것

K-스타일 UI/UX 플러그인(`k-style-ui-ux/`)을 **고치지 않고** 통째로 넣어 둔 자리입니다. 2단계(목업)가 이 플러그인을 씁니다.

- `k-style-ui-ux/` — 플러그인 원본 그대로. **이 안의 파일은 고치지 않는다.** 고칠 거리가 있으면 K-스타일 저장소(`vmc-inner-circle/k-style-ui-ux`)에 올려 반영한 뒤 받는다.
  - **예외 하나 — 아직 K-스타일 저장소에 안 합쳐진 로컬 수정이 있다:** `core/scripts/canvas_template.html`의 캔버스 첫머리(큰 제목·누구를 위한 앱인가·핵심 장치·정한 것 뺀 것)를 읽기 쉽게 고친 것. 같은 수정이 K-스타일 원본 브랜치 `feat/canvas-intro-readability`에 있다. 첫머리가 길어져 처음 위치에서 폰 화면이 안 보일 수 있어, `core/scripts/canvas_test.py`의 카드 누르기 검사에 K-스타일 0.19.2와 같은 「안 보이면 휠로 내려 찾기」도 넣었다. `kstyle-sync.sh`로 다시 받으면 이 수정이 덮어써지니, 받기 전에 받을 판에 이 수정이 들어 있는지 확인한다. 들어 있으면 이 줄을 지운다.
- `LICENSE-kstyle.txt` — K-스타일 라이선스. 폴더와 함께 다닌다.
- `k-style-ui-ux.VERSION` — 출처 저장소·버전·커밋·받은 날. 갱신 때 스크립트가 다시 쓴다.
- `sim_user.md` — 자동 시험(loop)의 가상 사용자 지시문. K-스타일 `loop/sim_user.md` 사본이고 `kstyle-run.mjs headless`만 읽는다(플러그인 폴더 밖에 둔 이유: 플러그인 파일을 건드리지 않으려고).
- `.claude-plugin/marketplace.json` — 하네스 원본에는 없다. 프로젝트에서 `kstyle-run.mjs setup`이 만들어(이름 `kstyle-<폴더 이름>-<경로 해시 8자>` — 마켓플레이스 이름은 컴퓨터 전체에서 하나라 프로젝트마다 다르게) 이 폴더를 마켓플레이스로 등록하고, 플러그인을 이 컴퓨터의 이 프로젝트에만(로컬 범위) 켠다. git에서 뺀다. 2단계 끝에 `teardown`이 등록을 내린다. 세션은 `k-style-ui-ux/`를 바로 읽으므로 vendor를 갱신해도 다시 등록하지 않는다.

## 갱신 (하네스 저장소에서만 — 프로젝트에서는 돌리지 않는다)

```
.claude/scripts/kstyle-sync.sh --from <K-스타일 저장소 로컬 경로>     # 로컬 사본에서
.claude/scripts/kstyle-sync.sh --ref <태그·브랜치·커밋>               # 저장소를 임시 폴더에 받아서
.claude/scripts/kstyle-sync.sh --dry-run ...                          # 무엇을 바꿀지만 보임
```

폴더를 통째로 바꿔 끼우고 `VERSION`을 다시 쓰며 루트 `.claude/` 미러까지 맞춥니다. 갱신 뒤 고정 PRD로 시범을 한 번 돌려 3단계 이식 규칙이 깨지지 않는지 봅니다.
