---
name: windows
description: 윈도우 컴퓨터에서 하네스를 쓸 때 맥과 다른 것만 적은 문서. 도구마다 무엇으로 설치하는지, 모르면 막히는 것 몇 가지, 건너뛸 iOS 일. 윈도우면 단계 문서보다 먼저 읽는다.
---

단계 문서는 맥 기준이다. 윈도우면 여기 적힌 것만 바꾸고, 나머지는 같은 의미로 알아서 맞춘다. 같은 실패가 두 번이면 멈추고 보고한다.

**되는 것** — 안드로이드 앱과 Firebase 백엔드. **안 되는 것** — 아이폰 앱과 iOS 시뮬레이터(Xcode가 맥에서만 돈다). 화면은 내장 브라우저에 표시해 보며 고치고(`.claude/scripts/web-preview.sh`), 바뀐 화면은 USB로 연결한 안드로이드폰으로 확인한다. 시뮬레이터가 없어 폰이 앱을 볼 수 있는 유일한 기기다. 폰 연결이 끊겨 있으면 다른 일을 먼저 끝내고 마지막에 연결을 요청한다. 아이폰은 케이블로 연결해도 쓸 수 없다. 아이폰만 있으면 3단계는 내장 브라우저로 보고, 4단계부터는 안드로이드폰이 있어야 한다(`3-0-foundation.md` §2.4 「무엇으로 보나」).

## 1. 무엇으로 설치하나

| 도구 | 설치하는 것 |
|---|---|
| Git for Windows(맨 먼저 — 훅과 스크립트가 여기 든 Git Bash에서 돈다) | winget `Git.Git` |
| gh · jq | winget `GitHub.cli` · `jqlang.jq` |
| **fvm** | 공식 GitHub 릴리스(`btwld/fvm`)의 윈도우 zip을 `~/fvm/bin`에 푼다. winget에는 없다 |
| **Flutter** | fvm(맥과 같다) |
| fnm | winget `Schniz.fnm` |
| **Node** | fnm(맥과 같다) |
| 파이썬 | winget `Python.Python.<버전>` |
| Google Chrome · `claude` 명령줄 | winget `Google.Chrome` · `Anthropic.ClaudeCode` |
| Android Studio(수 GB — 묻고 설치한다) | winget `Google.AndroidStudio` |
| Ruby(6단계 앞 fastlane용) | winget `RubyInstallerTeam.RubyWithDevKit.<버전>` |

- winget은 `winget install --id <이름> -e --source winget`으로 부른다. 허용 창과 약관 동의는 사람이 한다.
- **Git을 설치한 뒤에는 꼭 앱을 껐다 켜 달라고 안내하고 멈춘다**(문구는 `github-connect` ①). gh·jq도 이때 함께 설치해 한 번으로 끝낸다.
- **새로 설치한 명령 찾기** — 나머지 도구는 껐다 켜 달라고 하지 않고 AI가 푼다. 새 경로를 윈도우에서 읽어 명령 앞에 붙인다.

  ```bash
  new=$(powershell.exe -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine')+';'+[Environment]::GetEnvironmentVariable('Path','User')" | tr -d '\r')
  PATH="$PATH:$(cygpath -up "$new")" fnm --version
  ```

- **파이썬만 예외다** — 2단계 시안 도구를 다 설치한 뒤 한 번 껐다 켜 달라고 한다. 앱이 처음부터 가짜 `python3`를 알고 있고, 아래 `PYTHONUTF8`도 다시 켜야 들어간다.

## 2. 모르면 막히는 것

- **프로젝트 경로에 한글이 있으면 안드로이드 빌드가 멈춘다** — `C:\dev\cafe-booking` 같은 영문 경로에 둔다.
- **개발자 모드가 꺼져 있으면 Flutter 빌드가 멈춘다** — `start ms-settings:developers`로 화면을 열고 사람이 켠다.
- **폰이 안 보이면** 제조사의 USB 드라이버를 설치한다.
- **npm·npx는 `fnm exec --using=.nvmrc -- npx.cmd …`처럼 `.cmd`까지 적는다** — 윈도우의 fnm은 이름만으로는 `node`밖에 못 찾는다.
- **파이썬은 두 가지를 맞춘다** — 스크립트가 `python3`로 부르니 `python.exe`를 같은 폴더에 `python3.exe`로 복사한다. `.claude/settings.local.json`의 `env`에 `PYTHONUTF8=1`을 더한다(없으면 한글 파일에서 멈춘다).
- **`~/fvm/bin`은 PATH에 없다** — 앞에 `PATH="$HOME/fvm/bin:$PATH"`를 붙인다. `build-lock.sh`와 `sync-main.sh`는 스스로 찾는다.
- **파일 도구와 설정 파일에는 `C:/…` 경로를 쓴다** — `/tmp/…`·`/c/…`는 Git Bash만 안다. `cygpath -m`으로 바꾼다.
- **기기 확인은 `sync-main.sh check --phone`** — 기본값은 iOS 시뮬레이터를 찾는다.
- **`ln -s`는 복사본을 만든다** — `store-release`가 연결한 `android/key.properties`는 비밀번호 파일의 복사본이다. 빌드가 실패해도 꼭 지운다.

## 3. 건너뛸 것

- Xcode·CocoaPods·xcodeproj·iOS 시뮬레이터·iOS flavor·`build ios`. `ios/` 폴더는 지우지 않는다 — 나중에 맥에서 이어 만들 수 있다.
- `flutterfire configure`는 `--platforms=android`로 부르고 `--ios-…` 옵션을 뺀다.
- 점검표에는 「아이폰 앱은 맥에서만 만들 수 있습니다. 아이폰을 이 컴퓨터에 연결해도 앱을 설치할 수 없습니다」 한 줄을 넣는다. 아이폰을 지금 볼지는 묻지 않는다.
