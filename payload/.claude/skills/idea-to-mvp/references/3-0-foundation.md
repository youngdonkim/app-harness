---
name: 3-0-foundation
description: 3단계 맨 앞 ① Flutter 바닥 깔기. 도구 점검표와 서비스 이름·패키지 이름 확인을 한 번 내고, 서브 에이전트 하나가 Flutter·Node 판 고정 → 앱 뼈대(개발용·실서비스용 두 벌 빌드 flavor·서명 자리·다국어·go_router·Result·기기 안 저장소·상태 흉내 `?state=`) → 개발 기기 연결 → 「원본 HTML에 없는 앱 동작 기본값」 자리 넣기까지 한다. 화면 생김새는 K-스타일 토큰·골격 부품(④ 이식)이 맡는다. idea-to-mvp `3-kstyle-port.md` §2.2가 부른다.
---

**들어오는 때** — `mvp/kstyle/status.md`에 `2단계 끝:`이 있고 루트에 앱 코드(`pubspec.yaml`)가 아직 없을 때(SKILL.md §1.2, `3-kstyle-port.md` §2.1). 이미 `pubspec.yaml`이 있으면 처음부터 다시 만들지 않고 §3 체크리스트로 빠진 것만 채운다.

**여기서 만들지 않는 것** — 화면 생김새의 층(토큰·감싸개 부품·부품 목록 문서)은 만들지 않는다. 생김새는 K-스타일 토큰(`lib/core/design/kstyle/`)과 골격 부품(`lib/shared/kstyle/`)이 맡고, 그 둘은 ④ 이식 준비(`ks_prepare.py --init`)가 놓는다. Firebase·플레이 콘솔·업로드 키도 아직 없다(4단계 준비 `4-0-backend-prep.md`).

## 목차

1. [단계 목표](#1-단계-목표)
2. [진행 절차](#2-진행-절차)
   - [2.1 시작 — 도구 점검과 이름 확인](#21-시작--도구-점검과-이름-확인)
   - [2.2 판 맞추기 — Flutter·Node·안드로이드 빌드 도구](#22-판-맞추기--flutternode안드로이드-빌드-도구)
   - [2.3 앱 뼈대 — flavor 둘·서명·다국어·라우터·Result](#23-앱-뼈대--flavor-둘서명다국어라우터result)
   - [2.4 개발 기기 연결 — iOS 시뮬레이터와 안드로이드폰](#24-개발-기기-연결--ios-시뮬레이터와-안드로이드폰)
   - [2.5 상태 흉내 — `?state=`](#25-상태-흉내--state)
   - [2.6 원본 HTML에 없는 앱 동작 기본값](#26-원본-html에-없는-앱-동작-기본값)
3. [완료 체크리스트](#3-완료-체크리스트)
4. [사용자 응대 톤](#4-사용자-응대-톤)

---

## 1. 단계 목표

끝나면 아래가 있다 — **② 주소 약속·③ 데이터·④ 이식이 화면을 바로 지을 수 있는 바닥**이다.

- **루트 앱 코드 뼈대** — 고정 스택 Flutter 앱(안드로이드·iOS, 폰만). 개발용(`dev`)·실서비스용(`prod`) 두 벌 빌드(flavor — 같은 코드로 설정만 다른 앱 두 벌을 빌드하는 장치)와 진입점 둘, 안드로이드 서명 자리, 다국어 문구 파일 구조, 화면 이동 표(go_router), 오류 모양(`Result<T>`·`AppError`), 기기 안 저장소(`shared_preferences`), 상태 흉내. Firebase는 아직 없다.
- **고정한 판** — Flutter `.fvmrc`, Node 주 판 `.nvmrc`, 패키지 `pubspec.lock`. 이 맥·CI가 같은 판을 쓴다. 이 맥에 없던 도구는 AI가 깔았거나, 사람 몫이면 사람이 마쳤다.
- **기술 결정 기록** — `mvp/adr.md`(ADR — 왜 그 기술·판을 골랐는지 적어 두는 문서)에 서비스 이름·패키지 이름, 판 조합과 근거, 안드로이드 빌드 도구 판, 고정 스택 밖으로 들인 패키지(`flutter_svg`).
- **앱 동작 기본값** — §2.6 표의 「어디서」가 「바닥」인 줄이 코드에 들어가 있다.

| 항목 | 값 |
|---|---|
| 사람 몫 | 도구 점검표 보기(Xcode·Android Studio 첫 설정과 약관·폰 USB 디버깅은 사람이 함), 이름 확인 한 번 |
| 위임 | 서브 에이전트 하나(**sonnet** — 틀 복사와 판 고정, 명세가 분명한 일). 메인은 그동안 ② 주소 약속(`ROUTES.md`)을 쓴다 |
| 외부 리소스 | 생기지 않는다 — 계정 대조가 필요 없다 |

**사람 몫이 끝나지 않아도 서브 에이전트는 멈추지 않는다.** Xcode나 Android SDK가 아직 없으면 그 도구가 필요한 빌드(iOS 빌드, 안드로이드 빌드)만 남겨 두고 나머지를 끝까지 한다. 남긴 빌드는 보고의 「남은 빌드」에 적고, 사람이 「됐어」라고 하면 메인이 같은 에이전트를 이어 불러 그 빌드만 돌린다.

**위임 지시서에 꼭 넣을 것** (메인 — 이 문서는 자동으로 들어가지 않는 자료라 에이전트가 알 길이 없다)

- 확정한 서비스 이름·패키지 이름·Dart 패키지 이름(§2.1).
- Flutter는 언제나 `fvm flutter …`·`fvm dart …`, Node는 `fnm exec --using=.nvmrc --`. 이미 깔린 Homebrew의 Flutter·Node를 지우거나 바꾸지 않고 셸 설정 파일을 고치지 않는다.
- 판 고르기·ADR 기록·패키지 들이기 전 확인(§2.2 — 메인이 몇 줄 걸러 적는다).
- 앱 뼈대 틀·서명 틀은 각 `README.md`의 순서대로 복사하고 이름만 채운다(§2.3). 루트의 기존 파일을 덮지 않는다.
- 「`lib/core/design/`에 K-스타일 토큰 밖의 디자인 값 층(토큰·감싸개 부품·`docs/components.md`)을 만들지 마라 — 생김새는 ④에서 K-스타일 토큰과 골격 부품이 놓인다.」
- §2.6 표의 「바닥」 줄(세로 고정·다크 모드 없음).
- 사람 몫 도구가 없으면 그 빌드만 남기고 이어 간다.
- 「바깥 조회(pub.dev·npm registry·공식 문서)와 내려받기에서 같은 실패 2회면 멈추고 보고하라. 401·403·404는 재시도하지 마라.」 「관리자 암호(sudo)가 필요한 명령은 돌리지 말고 명령을 보고에 적어 사람에게 넘겨라.」
- 「시뮬레이터·폰에 앱을 띄우지 마라 — 화면 확인은 메인이 한다. 분석·테스트·빌드까지만.」 「사용자가 띄운 시뮬레이터·`flutter run`·연결된 폰은 건드리지 말고, 네가 띄운 프로세스만 끈다. 이 프로젝트 이름(`<폴더 이름> 폰`)이 아닌 시뮬레이터는 건드리지 않는다. 안드로이드·iOS 빌드는 `.claude/scripts/build-lock.sh`를 앞에 붙이고 둘을 동시에 돌리지 마라. 「다른 flutter 명령이 잠금을 풀기를 기다리는 중」이 나오면 기다린다 — 잠금 파일을 지우거나 프로세스를 끄지 않는다.」
- 「틀이 이 판의 Flutter와 맞지 않으면 프로젝트에 복사한 파일만 고치고, `.claude/templates/`의 틀에 고칠 내용은 `[하네스 제안]` 문안(어느 틀 파일의 어느 자리를 무엇으로)으로 보고하라. 틀 자체는 고치지 마라.」 — 틀은 하네스 사본이라 여기서 고치면 다음 동기화 때 사라진다. 문안이 하네스 저장소에 반영돼야 다음 프로젝트가 같은 문제를 다시 만나지 않는다.
- 「`git checkout`·`git restore`로 파일을 되돌리지 마라. 자동 임시 저장 커밋은 정상이다.」 「전제가 다르면 멈추고 보고하라.」 「재위임 금지: 다른 에이전트를 띄우지 말고, 필요해 보이면 멈추고 보고하라.」

**보고에 담을 것** — 고른 Flutter·Node 판과 근거 · 이 맥에 깐 것과 방법(원래 있던 Flutter·Node를 그대로 뒀는지) · 사람 몫으로 남은 것과 명령 · 들인 패키지(`pubspec.lock`의 판)와 안드로이드 빌드 도구 판(Gradle·안드로이드 Gradle 플러그인·Kotlin·JVM 타깃) · ADR에 적은 것 · 틀을 고친 곳 · 검사·빌드 결과와 남은 빌드.

## 2. 진행 절차

### 2.1 시작 — 도구 점검과 이름 확인

**윈도우면 `windows.md`의 점검표와 까는 법을 쓴다** — 아래 표와 §2.2의 까는 법, §2.4의 시뮬레이터는 맥 기준이다.

**도구 점검표 — 3단계를 시작할 때 한 번에 본다.** 메인이 이름 확인 질문을 내기 전에 아래 확인 명령을 실제로 돌리고, 결과를 한 표로 같은 메시지에 붙인다. 빠진 도구를 처음에 한 번에 알려야 단계 중간에 하나씩 멈추지 않는다. 특히 사람 몫(Xcode 설치, Android Studio 첫 설정, 폰의 USB 디버깅)은 시간이 걸리니, 바닥 깔기가 뒤에서 도는 동안 사람이 함께 하도록 맨 앞에 알린다. 2단계를 기다리는 동안 Xcode·Android Studio를 받아 두라고 안내했으니(`2-kstyle.md` §2.2), 이미 있으면 한 줄로 줄인다.

이 메시지에 3단계 안내(`3-kstyle-port.md` §2.1 4번)를 함께 얹어 한 번에 낸다.

**누가 까나 — 세 갈래다.**

- **AI가 묻지 않고 깐다** — 꼭 필요하고 가벼운 도구다. 깐 뒤 결과만 표로 알린다.
- **AI가 묻고 깐다** — 용량이 커서(수 GB) 사용자가 정해야 하는 도구다. Android Studio가 여기 든다.
- **사람이 한다** — 앱 스토어 로그인, 약관 동의, 관리자 암호, 폰 설정처럼 AI가 대신할 수 없는 일이다. AI는 화면 이름 그대로 한 단계씩 안내한다.

**지금(3단계) 필요한 도구**

| 도구 | 하는 일 | 확인 명령 | 없으면 |
|---|---|---|---|
| git·gh·jq | 코드 변경 이력, GitHub 명령 도구, 하네스 훅(명령 전후에 저절로 도는 검사 스크립트)이 쓰는 JSON 읽기 도구 | `git --version`, `command gh --version`, `jq --version` | git·gh는 프로젝트를 처음 만들 때 `github-connect` ①②가 확인했다. jq가 없으면 메인이 점검 때 `github-connect` ③대로 바로 깐다 — 없으면 main으로 바로 올리기를 막는 훅이 `git push`를 전부 막는다 |
| fvm | 프로젝트마다 Flutter 판을 골라 쓰게 해 주는 도구 | `fvm --version` | AI가 깐다(§2.2) |
| Flutter SDK | 앱을 만드는 도구 본체(수백 MB) | `fvm flutter --version` | fvm이 `.fvmrc`에 적힌 판을 받는다(§2.2). Homebrew로 깔린 Flutter가 따로 있어도 그대로 두고 쓰지 않는다 |
| Xcode + iOS 시뮬레이터 | iOS 빌드 도구와 가상 아이폰. **개발 기기**다 | `xcodebuild -version`, `xcrun simctl list devices available` | **사람 몫** — 아래 「Xcode 준비」 |
| CocoaPods(없을 수 있음) | 옛 방식의 iOS 플러그인 묶음 도구. 최신 Firebase Apple SDK는 CocoaPods 배포를 끝내고 Swift Package Manager(Xcode의 패키지 관리 도구)로만 나오며, Flutter도 SPM이 기본이다. SPM을 지원하지 않는 플러그인이 생겼을 때만 필요하다 | `pod --version` | 지금은 깔지 않는다. 그런 플러그인이 생겼을 때 AI가 `brew install cocoapods`로 깐다 |
| xcodeproj(Ruby 도구) | Xcode 프로젝트 파일을 고치는 도구. 앱 뼈대 틀의 iOS flavor 스크립트가 쓴다 | `ruby -e 'require "xcodeproj"; puts Xcodeproj::VERSION'` | AI가 `gem install --user-install xcodeproj`로 깐다 — 사용자 폴더에 깔아 관리자 암호가 필요 없다 |
| Android Studio + Android SDK | 안드로이드 빌드 도구. Android Studio 안에 자바 실행기(JDK)도 들어 있다 | `fvm flutter doctor` | **AI가 묻고 깐다**(수 GB) — 허락하면 `brew install --cask android-studio`. 첫 설정과 약관은 **사람 몫** — 아래 「Android Studio 준비」 |
| JDK(자바) | 안드로이드 빌드 도구(Gradle)가 쓴다. 지도 패키지가 높은 판을 요구해서, CI(`.github/workflows/ci.yml`의 `java-version`)와 같은 판 이상이어야 한다 | `fvm flutter doctor -v`의 Java 줄 | Android Studio에 든 것을 쓴다. 판이 낮으면 Android Studio를 최신으로 올린다 |
| 실제 안드로이드폰 | 개발 기기. USB로 연결한다 | `fvm flutter devices`에 보이는지 | **사람 몫** — 아래 「안드로이드폰 준비」 |
| Node.js(fnm) | 4단계의 서버 함수·Firebase CLI·보안 규칙 테스트가 이 위에서 돈다. 앱 코드와는 상관없다 | `fnm --version`, `fnm exec --using=.nvmrc -- node -v` | 가벼워서 지금 AI가 깔아 둔다(§2.2) — 4단계 준비가 기다리지 않게 하려는 것이다 |

**나중 단계에서 깔 도구** — 지금 깔지 않고, 점검표에도 넣지 않는다. 그 단계 문서가 깐다.

| 도구 | 하는 일 | 언제 |
|---|---|---|
| Firebase CLI | Firebase 배포·프로젝트 관리 명령 도구. 저장소 최상위 `package.json`의 개발 의존성으로 판을 고정한다 | 4단계 준비(`4-0-backend-prep.md`) |
| FlutterFire CLI | 앱에 Firebase 설정 파일을 만들어 주는 도구 | 4단계 준비 |
| fastlane | 스토어 정보·앱 번들을 플레이에 올리는 도구 | 6단계 앞 |

**Xcode 준비 (사람 몫)** — Xcode가 없거나 낡았을 때만 안내한다.

1. 맥의 App Store에서 Xcode를 받거나 업데이트한다. 용량이 커서(수십 GB) 시간이 걸린다.
2. 터미널에서 아래 두 줄을 차례로 친다. 관리자 암호를 묻고, 두 번째 줄은 약관을 보여 준다(`agree` 입력).

   ```bash
   sudo sh -c 'xcode-select -s /Applications/Xcode.app/Contents/Developer && xcodebuild -runFirstLaunch'
   sudo xcodebuild -license
   ```

3. 끝나면 「됐어」라고 알려 주면 된다. 그다음 iOS 시뮬레이터 받기(`xcodebuild -downloadPlatform iOS`)는 AI가 한다.

**Xcode가 4단계에 필요한 판보다 낮으면 지금 알린다.** Firebase iOS SDK 최신 판은 최신 Xcode가 있어야 빌드된다. Xcode가 낡으면 4단계에서 iOS 빌드가 「firebase-ios-sdk … contains incompatible tools version」으로 멈춘다. 3단계에는 Firebase가 없어 지금 Xcode로도 되니, 점검표의 「이어서 하는 일」 칸에 「4단계 전에 App Store에서 Xcode를 최신으로 업데이트해 주세요(용량이 큽니다)」라고 적어 둔다. 판단 근거는 Firebase iOS SDK 공식 저장소의 요구 Xcode 판과 지금 `xcodebuild -version`이다.

**Android Studio 준비 (사람 몫)** — AI가 Android Studio를 깐 뒤에 안내한다.

1. Android Studio를 한 번 연다. 첫 화면의 설정 마법사(Setup Wizard)에서 「Standard」를 고르고 끝까지 진행한다. Android SDK를 내려받는 단계와 약관 동의가 여기 있다.
2. 첫 화면 「More Actions → SDK Manager」 → 「SDK Tools」 탭에서 「Android SDK Command-line Tools」에 체크하고 「Apply」를 누른다. 이 도구가 있어야 다음 약관 명령이 돈다.
3. 터미널에서 프로젝트 폴더로 가 `fvm flutter doctor --android-licenses`를 치고, 나오는 약관마다 `y`를 누른다. 「All SDK package licenses accepted」가 나오면 된다.

**안드로이드폰 준비 (사람 몫)** — 폰 화면 이름은 제조사마다 조금 다르다. 안내할 때 「삼성이면 이 이름」처럼 사용자의 폰에 맞춰 바꿔 말한다.

1. 폰의 「설정 → 휴대전화 정보 → 소프트웨어 정보」에서 「빌드 번호」를 일곱 번 누른다. 「개발자 모드를 켰습니다」가 뜬다.
2. 「설정 → 개발자 옵션」에서 「USB 디버깅」을 켠다.
3. 폰을 USB로 맥에 연결하면 폰에 「USB 디버깅을 허용하시겠습니까?」가 뜬다. 「이 컴퓨터에서 항상 허용」에 체크하고 「허용」을 누른다.

AI는 `fvm flutter devices`로 폰이 보이는지 확인한다. 폰은 ④ 이식 뒤 출시판을 깔아 볼 때(`3-kstyle-port.md` §2.5.5) 필요하니, 지금 안 돼도 이 문서는 멈추지 않는다.

**점검표를 보여 주는 문안** — 판 숫자는 그때 확인한 값을 넣는다. 골자:

> 시작하기 전에 이 맥에 필요한 도구가 있는지 봤습니다.
>
> | 도구 | 상태 | 이어서 하는 일 |
> |---|---|---|
> | git·gh·jq | 있음 | 없음 |
> | fvm·Flutter | 없음 | 제가 깔고, 이 프로젝트에 쓸 Flutter 판을 정하겠습니다 |
> | Xcode | [판]판 있음 | [없음 / 4단계 전에 App Store에서 최신으로 업데이트해 주세요(용량이 큽니다)] |
> | Android Studio | 없음 | 수 GB라 여쭙니다 — 깔아도 될까요? 깔고 나면 첫 설정과 약관 동의를 한 단계씩 안내하겠습니다 |
> | 안드로이드폰 | 연결 안 됨 | 폰에서 USB 디버깅을 켜 주세요(아래 안내). 3단계 끝에 앱을 폰에 깔아 볼 때 필요합니다 |
> | Node.js | 있음([판]판) | 4단계 서버 함수용 판을 정해 제가 따로 받아 두겠습니다. 원래 있던 판은 그대로 둡니다 |

다 있으면 표 대신 「필요한 도구는 다 있습니다」 한 줄로 줄인다. 사람 몫이 있으면 표 아래에 위 「준비」 단계 중 해당하는 것만 붙인다.

**깐 것을 알리는 문안** — 바닥 깔기 서브 에이전트의 보고가 오면, 메인이 그다음 응답에 이 맥에 깐 것을 결과 표로 붙인다. 깐 것이 없으면 내지 않는다. 골자(판 숫자와 방법은 보고 그대로):

> 바닥을 깔며 이 맥에 깐 것입니다.
>
> | 도구 | 한 일 |
> |---|---|
> | fvm(Flutter 판 관리 도구) | Homebrew(맥용 프로그램 설치 도구)로 깔았습니다 |
> | Flutter [판]판 | fvm으로 이 프로젝트용으로 받았습니다. 원래 있던 Flutter는 그대로 두었습니다 |
> | fnm(Node 판 관리 도구)·Node.js [판]판 | 4단계 서버 함수용으로 받았습니다. 원래 있던 Node는 그대로 두었습니다 |
> | xcodeproj | iOS 빌드 설정을 고치는 도구라 깔았습니다 |

표 행은 실제로 한 일만 남긴다. 사람 몫이 남았으면 표 아래에 한 줄로 적고, 그 일이 꼭 지금 필요한지도 함께 적는다.

**Dart·Flutter 공식 플러그인 (선택)** — Dart·Flutter 팀이 낸 클로드 코드 플러그인(분석기 진단·테스트 실행을 AI가 직접 부르는 MCP 서버가 들어 있음)이 있다. 없어도 절차는 막히지 않는다(분석·테스트는 `fvm` 명령으로 돈다). 이름 확인 질문과 같은 메시지에 한 줄로만 알린다. 설치는 사용자 설정을 바꾸는 일이라 사용자 몫이고, 명령은 안내하기 전에 Flutter 공식 문서의 AI 도구 안내 페이지로 다시 확인한다.

**이름 확인 — 인터뷰 모드다** (SKILL.md §1.5 에스컬레이션 기준 (c) "결과를 되돌리기 비싼 갈림길"). 앱을 만들기 전에 서비스 이름과 패키지 이름을 확인받는다.

**왜 앱을 만들기 전인가** — 패키지 이름(`app.example` 같은 앱의 고유 이름. iOS에서는 번들 ID)은 앱을 만드는 명령(`flutter create`)에 들어가 안드로이드·iOS 설정 수십 곳에 박힌다. 그리고 플레이에 한 번 올리면 바꿀 수 없다 — 바꾸면 스토어에서 완전히 다른 앱이 된다. 나중에 바꾸면 옛 이름이 설정 구석구석에 남는다. 이전 앱에서 확인한 교훈이다. 그래서 첫 명령 전에 한 번 못 박는다.

**무엇을 확인하나** — 1단계 끝에서 정한 서비스 이름과 패키지 이름(`1-intent.md`가 적어 두는 자리)을 그대로 보여 주고 확인만 받는다. 1단계에서 정하지 못했으면 여기서 정한다. **서비스 이름**은 `intent.md` 「1. 서비스」와 K-스타일 화면의 앱 이름을 함께 본다 — 다르면 질문에 둘 다 보이고 고르게 한다.

| 값 | 뜻 | 예 |
|---|---|---|
| 서비스 이름 | 홈 화면에 뜨는 앱 이름 | 예시앱 |
| 패키지 이름 | 앱의 고유 이름. 보통 가진 도메인을 거꾸로 쓴다(`example.app` → `app.example`). 개발용 앱은 끝에 `.dev`가 붙는다 | `app.example`(개발용 `app.example.dev`) |
| Dart 패키지 이름 | 코드 안에서 쓰는 이름. 패키지 이름의 마지막 조각이다(영문 소문자·숫자·`_`) | `example` |

질문 골자:

> 앱을 만들기 전에 이름 하나만 확인하겠습니다. 앱 이름은 **[서비스 이름]**, 앱의 고유 이름(패키지 이름)은 **`[패키지 이름]`** 으로 만들겠습니다. 패키지 이름은 플레이에 한 번 올리면 바꿀 수 없어서, 지금 맞는지 꼭 봐 주세요.
>
> 예시 답변: 「그대로 가 주세요」 / 「도메인을 바꿀 거라 `com.예시`로 해 주세요」

**답이 오면** 확정 값을 `mvp/adr.md`에 한 항목으로 적고(「ADR-NNNN: 서비스 이름·패키지 이름 — 플레이에 올리면 못 바꿈」), 확정한 패키지 이름을 `AGENTS.md` 「이 프로젝트가 쓰는 도구」 첫 문단의 「앱 패키지 이름」 줄에 적는다(예: 「앱 패키지 이름은 `app.example`(개발용 앱은 `app.example.dev`)이다.」). 처음에는 그 줄이 자리 표시로 비어 있고, 이미 값이 있으면 확정 값과 같은지 보고 다르면 고친다. 그다음 바로 §2.2부터 위임한다.

**스택은 묻지 않는다** — Flutter + Firebase로 고정이고, 지원 기기는 폰뿐이다(§2.2).

### 2.2 판 맞추기 — Flutter·Node·안드로이드 빌드 도구

**고정 스택 — 후보 제시·사용자 선택 없음.** idea-to-mvp 앱은 무조건 이 조합으로 빌드한다.

| 영역 | 고정 |
|---|---|
| 언어·SDK | Flutter stable + Dart, fvm으로 판 고정 |
| 지원 기기 | 폰만(안드로이드·iOS). 태블릿은 지원하지 않는다 |
| 부품 바탕 | Material 3 위에 K-스타일 골격 부품(`lib/shared/kstyle/`). 생김새 값은 K-스타일 토큰(`ks_tokens.g.dart` + 사람이 고친 값 `ks_tokens_override.dart`)에서만 꺼낸다 |
| 상태 관리 | Riverpod 3 + `riverpod_generator`(코드 생성) + `riverpod_lint`(Riverpod 전용 린트) |
| 화면 이동 | go_router — 화면 하나 = 경로 하나 |
| 3단계 저장 | `shared_preferences`(기기 안 이름=값 저장소)에 JSON으로 |
| 백엔드 | FlutterFire(Firebase 공식 Flutter 플러그인 모음) — 4단계에서 붙인다 |
| 오류 모양 | `Result<T>` + `AppError` — 앱 뼈대 틀이 깐다 |
| 다국어 | Flutter 공식 다국어(`flutter_localizations` + `.arb` 문구 파일). 문구 파일 구조는 처음부터 두고, 넣는 말은 한국어뿐이다 |
| 린트 | `flutter_lints` + `riverpod_lint` |
| 테스트 | `flutter_test`(내장) + `integration_test` |
| 그림 | `flutter_svg` — 고정 스택 밖이지만 K-스타일 그림·아이콘이 SVG라 늘 들인다. 들이기 전 확인(아래 「패키지를 들이기 전에」)과 ADR 한 줄 |

**왜 고정** — 빌드가 싼 시대엔 *뭘 쓸지*를 매번 고르는 일을 없애고 *뭘 만들지*에 집중한다. 3단계에서 지은 화면 코드가 그대로 실서비스 화면이 되려면 처음부터 실서비스와 같은 바닥 위에서 지어야 한다. 고정 스택 밖의 패키지(지도·아이콘 등)는 검증 가설에 필요할 때만 더한다 — 판을 고정하고 `adr.md`에 기록한다. 스택에서 빼거나 다른 것으로 갈아타지 않는다.

**판 숫자는 이 문서에 적지 않는다** — 판은 빨리 바뀐다. 그때 조사해 `mvp/adr.md`에 적고, 뒤 단계는 그 기록을 참조만 한다. 조사는 공식 문서·pub.dev(Flutter 패키지 저장소)·npm registry로 하고, 학습 시점 이후의 판은 기억으로 적지 않는다.

**Flutter 판부터 정한다.**

1. **fvm 깔기** — `fvm --version`이 되면 건너뛴다. 없으면 묻지 않고 공식 설치 방법으로 깐다.
   - Homebrew가 있으면: `brew tap btwld/fvm && brew install btwld/fvm/fvm`
   - Homebrew가 없거나 위 명령이 실패하면: `curl -fsSL https://fvm.app/install.sh | bash`
   - 공식 설치 스크립트로 깔았으면 `~/fvm/bin`에 생기고 명령 경로(PATH)에는 없다. 셸 설정 파일은 고치지 않으니, 이 프로젝트의 flutter·dart 명령은 `~/fvm/bin/fvm`처럼 전체 경로로 부르거나 명령 앞에 `PATH=$HOME/fvm/bin:$PATH`를 붙인다. 이 사실을 `AGENTS.md` 「이 프로젝트가 쓰는 도구」의 fvm 줄과 이후 지시서에 한 줄로 넘긴다. 빌드 잠금 스크립트(`build-lock.sh`)는 `fvm`이 명령 경로에 없으면 `~/fvm/bin/fvm`을 스스로 찾아 쓴다. 사람에게는 `~/.zshrc`에 `export PATH="$HOME/fvm/bin:$PATH"`를 넣으면 터미널에서도 `fvm`이 된다고 안내한다.
   - 같은 실패가 두 번이면 멈추고 무엇이 실패했는지 보고한다.
2. **고를 판** — 지금의 Flutter stable 최신이다. Flutter 공식 릴리스 목록으로 확인한다.

   ```bash
   curl -s https://storage.googleapis.com/flutter_infra_release/releases/releases_macos.json \
     | jq -r '.current_release.stable as $h | .releases[] | select(.hash == $h) | .version'
   ```

   Xcode·Android 빌드 도구가 그 판을 받는지는 아래 5번의 빌드와 `fvm flutter doctor`로 확인한다. 막히면 바로 앞 stable로 한 단계 물러서고 ADR에 이유를 적는다.
3. **판 고정** — 저장소 최상위 폴더에서 `fvm install <판>` → `fvm use <판> --force`. `.fvmrc`(Flutter 판 한 줄이 든 JSON — 정본)와 `.fvm/` 폴더가 생긴다. `--force`는 아직 `pubspec.yaml`이 없어 fvm이 묻는 확인을 건너뛰게 한다. `.fvm/`은 무시 목록(`.gitignore`)에 들어가야 한다 — fvm이 스스로 더하지만, 들어갔는지 확인한다. `.fvmrc`는 git에 올린다.
4. **부르는 법** — 이 프로젝트의 flutter·dart 명령은 언제나 `fvm flutter …`·`fvm dart …`로, 저장소 최상위 폴더에서 부른다. fvm이 그 폴더의 `.fvmrc`를 읽어 판을 고르므로 셸 설정 파일을 고칠 필요가 없다. 이 맥에 Homebrew로 깔린 Flutter는 지우지도 바꾸지도 않는다 — 사용자의 다른 프로젝트가 쓸 수 있어서다.
5. **확인** — `fvm flutter --version`의 판이 `.fvmrc`와 같은지, `fvm flutter doctor`가 무엇을 빠졌다고 하는지 본다. 사람 몫(Xcode·Android SDK·약관)으로 빠진 것은 보고에 남기고 이어 간다.

**판을 맞춰야 하는 자리**

| 자리 | 맞추는 법 |
|---|---|
| 이 맥 | `.fvmrc` + `fvm flutter …`(위 3·4번) |
| `pubspec.yaml`의 `environment` | Dart `sdk`와 `flutter` 하한을 고른 판에 맞춘다 |
| CI | `.github/workflows/ci.yml`이 `.fvmrc`를 읽어 같은 판을 깐다 — 따로 고칠 것이 없다. CI의 Flutter를 「stable 최신」으로 바꾸지 않는다. 이전 앱에서 확인한 교훈: CI만 판이 앞서가 빌드가 어긋났다 |
| 안드로이드 빌드 도구 | `flutter create`가 넣은 Gradle·안드로이드 Gradle 플러그인·Kotlin 판과 JVM 타깃(자바 바이트코드 판)을 ADR에 적어 둔다. **Flutter 판을 올릴 때마다 이 넷을 함께 확인한다** — 이전 앱에서 확인한 교훈: Flutter를 올리자 안드로이드 JVM 타깃이 어긋나 빌드가 깨졌다 |
| `.nvmrc` | Node 주 판(아래) |

**Node 주 판을 정한다** — Node.js(자바스크립트 실행기)는 앱이 아니라 4단계의 서버 함수(Cloud Functions, TypeScript)·Firebase CLI·보안 규칙 테스트가 쓴다. 가벼우니 지금 받아 두어 4단계 준비가 기다리지 않게 한다.

1. **고를 주 판** — 아래 셋을 모두 만족하는 것 중 가장 새 것이다.
   - ① Cloud Functions for Firebase가 지원한다 — Firebase 공식 문서 「Node.js 버전 설정」의 지원 목록으로 확인한다. 4단계에서 서버 함수 실행 판이 이 값을 그대로 쓴다.
   - ② Firebase CLI가 받는다 — `curl -s https://registry.npmjs.org/firebase-tools/latest | jq -r .engines.node`
   - ③ LTS(장기 지원판 — 오래 보안 수정을 받는 판)다. Node.js 공식 릴리스 일정으로 확인한다.

     ```bash
     curl -s https://raw.githubusercontent.com/nodejs/Release/main/schedule.json \
       | jq -r --arg t "$(date +%F)" 'to_entries[] | select(.value.lts != null and .value.lts <= $t and .value."end" > $t) | "\(.key) LTS 시작 \(.value.lts) 지원 끝 \(.value."end")"'
     ```

2. **`.nvmrc`** — 루트에 주 판 숫자 한 줄을 적어 git에 올린다. CI의 Node 단계가 이 파일을 읽는다. `package.json`은 지금 만들지 않는다 — 4단계 준비에서 앱 뼈대 틀의 backend 묶음이 넣는다.
3. **fnm으로 받기 — 묻지 않고 한다.** fnm(Node 판 관리 도구 — 여러 판을 깔아 두고 명령마다 골라 쓰게 해 주는 프로그램)으로 이 프로젝트의 판만 받는다. 원래 있던 Node·Homebrew는 지우지도 바꾸지도 않는다.
   - **fnm 깔기** — `fnm --version`(또는 `~/.local/share/fnm/fnm --version`)이 되면 건너뛴다. Homebrew가 있으면 `brew install fnm`. 그것이 실패하거나 Homebrew가 없으면 fnm 공식 GitHub 릴리스의 실행 파일을 사용자 폴더에 푼다(관리자 암호 창이 뜨지 않는다).

     ```bash
     tmp="$(mktemp -d)" && mkdir -p ~/.local/share/fnm \
       && curl -fsSL -o "$tmp/fnm-macos.zip" https://github.com/Schniz/fnm/releases/latest/download/fnm-macos.zip \
       && unzip -o "$tmp/fnm-macos.zip" -d ~/.local/share/fnm && chmod +x ~/.local/share/fnm/fnm && rm -rf "$tmp"
     ```

   - **판 받기** — `fnm install <주 판>` 뒤 `fnm exec --using=.nvmrc -- node -v`로 주 판을 확인한다.
   - **부르는 법** — 이 프로젝트의 node·npm·npx 명령은 언제나 `fnm exec --using=.nvmrc --`를 앞에 붙여 저장소 최상위 폴더에서 부른다. fnm이 명령 경로에 없으면 `~/.local/share/fnm/fnm`처럼 전체 경로로 부른다.
   - **하지 않는 것** — 셸 설정 파일(`~/.zshrc` 등)에 fnm을 넣지 않는다. `fnm env`·`fnm use`·`fnm default`는 셸 설정이 있어야 듣는 명령이라 쓰지 않는다. AI의 명령은 부를 때마다 새 셸에서 돌아 앞 명령의 상태가 이어지지 않으니, 명령마다 판을 붙이는 방식이 맞다.
   - **실패하면** — 같은 실패가 두 번이면 멈추고 알린다. Node는 4단계에야 쓰므로, 이 문서의 나머지는 이어 간다.

**패키지를 들이기 전에 확인한다** — 고정 스택 밖의 패키지를 더할 때마다(이 문서에서든 뒤 단계에서든) pub.dev에서 「최근 발행일·지원 플랫폼·관리 주체」를 본다. 1년 넘게 새 판이 없거나 안드로이드·iOS 중 하나를 지원하지 않으면 들이지 않고 다른 길을 찾는다. 이전 앱에서 확인한 교훈: 관리가 끊긴 패키지 하나 때문에 Flutter를 올리자 컴파일이 깨졌다. 들인 패키지와 확인 결과는 ADR에 한 줄씩 적는다.

**ADR에 적는 것** — 고른 Flutter 판과 그 근거, Dart 하한, Node 주 판과 ①②③을 무엇으로 확인했는지, 안드로이드 빌드 도구 넷의 판, 고정 스택 밖으로 들인 패키지. 패키지의 정확한 판은 `pubspec.lock`이 기록하니 ADR에 옮겨 적지 않는다. 이 맥에 무엇을 깔았는지는 컴퓨터마다 다른 일이라 ADR이 아니라 보고와 「깐 것을 알리는 문안」에 적는다.

### 2.3 앱 뼈대 — flavor 둘·서명·다국어·라우터·Result

앱 뼈대 틀 `.claude/templates/firebase/README.md` §3의 ①~⑩을 그대로 하고, ⑪은 ④ 이식 준비로 미룬다. 넣는 순서·파일·채울 자리는 틀 README와 서명 틀 `.claude/templates/android-signing/README.md`가 정본이다. 이 절은 지킬 것만 적는다.

1. **앱을 만든다** — `fvm flutter create --org <패키지 앞부분> --project-name <Dart 패키지 이름> --platforms android,ios .` 값은 §2.1에서 확정한 것이다. 예를 들어 패키지 이름이 `app.example`이면 `--org app --project-name example`이다.
2. **견본 둘 지우기 → app 묶음(`apply.sh app`) → 패키지** — 패키지는 판 숫자를 적지 않고 `pub add`가 고르게 둔다. 틀 ④의 목록에 더해:

   ```bash
   fvm flutter pub add shared_preferences flutter_svg
   fvm flutter pub add dev:riverpod_lint
   ```

   **Flutter 3.50부터 Material은 `material_ui` 패키지다 — 틀은 `package:material_ui/material_ui.dart`로 import한다**(`flutter/material.dart`는 deprecated 경고, 앱 뼈대와 섞으면 ko 로캘 Material 문구를 못 찾는다. 2026-12-14 실측, Flutter 3.50.3).
   `riverpod_lint`는 `analysis_options.yaml` **맨 위 `plugins:`**(analyzer 밖)에 `riverpod_lint: ^<판>`으로 붙인다 — `analyzer:` 아래 목록형(`- riverpod_lint`)은 `analysis_options_deprecated_plugins` 경고가 나고 린트가 아예 돌지 않는다(일부러 `avoid_public_notifier_properties`에 걸린 코드로 확인, 2026-12-14 실측, Flutter 3.50.3 · riverpod_lint 3.2.0). 맨 위 `plugins:` 형은 `fvm flutter analyze`와 `fvm dart analyze` 둘 다에서 돌고 경고도 없다. 이전 판(3.47, 2026-10 실측)은 목록형이 `dart analyze`에서만 돌았다 — 그래서 이 하네스의 모든 분석 자리는 두 명령을 함께 돌린다. `flutter_lints`는 `flutter create`가 이미 넣는다.
3. **상태 흉내 파일(⑤ — app 묶음이 이미 넣음) → pubspec·analysis_options(⑥) → 안드로이드 flavor(⑦) → 서명(⑧) → iOS flavor(⑨)** — 상태 흉내는 §2.5. 업로드 키는 지금 만들지 않는다(키가 없으면 개발용 서명으로 빌드된다 — 플레이 준비 `4-0-backend-prep.md` §3.7에서 만든다). iOS flavor는 `ruby tool/ios_flavors.rb <패키지 이름> <서비스 이름>` — xcodeproj가 없으면 §2.1 표대로 깐다.
4. **만들고 검사(⑩)** — 틀의 명령 전부. iOS 빌드는 Xcode가, 안드로이드 빌드는 Android SDK가 있어야 하니, 없으면 그 빌드만 「남은 빌드」로 보고한다.
5. **⑪은 미룬다** — 테마(`buildKsTheme`)는 ④ 이식 준비가 K-스타일 토큰을 놓은 뒤 `app.dart`에 잇는다. 라우터의 첫 화면 자리는 ④가 첫 화면을 옮길 때 바꾼다.

**루트에 이미 있는 파일을 덮지 않는다** — 루트에는 `AGENTS.md`·`CLAUDE.md`·`README.md`·`mvp/`·`docs/`·`.claude/`·`.github/`·`.gitignore`가 이미 있다. `flutter create`는 이미 있는 파일을 덮지 않고 건너뛴다. 그래서 Flutter가 넣으려던 무시 목록 줄이 빠진다. 같은 명령을 임시 폴더에서 한 번 더 돌려 만든 `.gitignore`의 줄을 루트 `.gitignore`에 합친다(이미 있는 줄은 그대로 둔다). 그 밖에 겹치는 파일을 덮어야 할 것 같으면 멈추고 보고한다.

**Firebase 없이 돈다** — app 묶음의 백엔드 준비 자리(`lib/core/firebase/backend_init.dart`)는 아무것도 하지 않는 빈 판이다. 4단계 준비가 backend 묶음으로 바꿔 넣는다. 설정 파일 대조 스크립트도 Firebase 설정 파일이 없으면 그 부분을 건너뛰어 통과한다.

**CI가 이때부터 돈다** — CI(저장소에 올릴 때마다 자동으로 도는 검사)는 `pubspec.yaml`이 생기면 Flutter 검사를 돌리기 시작한다. 그래서 위 4번이 모두 통과해야 한다. 생성 파일(`*.g.dart`)과 `pubspec.lock`은 git에 올린다 — CI가 「다시 만들었더니 달라졌다」를 잡는다.

### 2.4 개발 기기 연결 — iOS 시뮬레이터와 안드로이드폰

개발 기기는 둘이다. **iOS 시뮬레이터**(맥 안의 가상 아이폰)와 **USB로 연결한 실제 안드로이드폰**이다. 개발에 Firebase 에뮬레이터(내 컴퓨터에서 Firebase를 흉내 내는 도구)는 쓰지 않는다.

1. **iOS 시뮬레이터 — 이 프로젝트 전용 하나를 만든다** — Xcode가 준비됐으면 AI가 `xcodebuild -downloadPlatform iOS`로 시뮬레이터 런타임을 받는다. 그다음 프로젝트 폴더 이름(저장소 최상위 폴더의 이름)을 붙인 `<폴더 이름> 폰`을 보통 크기 아이폰 기종(예: iPhone 16)으로 `xcrun simctl create`로 만든다.

   ```bash
   xcrun simctl list devicetypes | grep iPhone   # 기종 이름 보기
   NAME=$(basename "$PWD")
   xcrun simctl list devices | grep -qF "$NAME 폰 (" || xcrun simctl create "$NAME 폰" "<아이폰 기종 이름>"
   ```

   - **왜 전용으로 만드나요?** — 한 맥에서 여러 프로젝트를 동시에 돌리면, 기종 이름(「iPhone 16」 같은)으로 고른 시뮬레이터 하나에 두 프로젝트의 앱이 함께 뜬다. 화면에는 나중에 띄운 것만 보여 어느 프로젝트를 보는지 헷갈린다. 이름에 폴더 이름이 들어 있으면 시뮬레이터 창 제목만 보고 어느 프로젝트인지 안다.
   - **이미 같은 이름이 있으면 새로 만들지 않고 그것을 쓴다** — 위 명령이 이름을 먼저 찾아본다. 같은 이름이 둘 이상 생기면 `flutter run -d`가 하나를 고르지 못하니, 하나만 남기도록 사람에게 알린다(AI가 지우지 않는다).
   - **이후 모든 실행 명령은 이 이름으로 기기를 부른다** — `flutter run -d "<폴더 이름> 폰"`처럼 쓴다. iOS 시뮬레이터 조작 도구를 쓸 때도 이 이름을 기기 이름(`device`)으로 넘긴다. 기기를 안 정하면 도구가 다른 프로젝트의 시뮬레이터를 고를 수 있다.
   - **꺼진 시뮬레이터는 `flutter run`이 찾지 못한다** — 띄우기 전에 켠다: `xcrun simctl boot "$NAME 폰" 2>/dev/null; open -a Simulator`(이미 켜져 있으면 첫 명령은 아무 일도 하지 않는다).
   - **다른 프로젝트 이름의 시뮬레이터는 건드리지 않는다** — 켜기·끄기·지우기·앱 깔기 모두다(`AGENTS.md` 「검증」).
2. **안드로이드폰** — 사람이 §2.1 「안드로이드폰 준비」를 마쳤으면 `fvm flutter devices`에 폰이 보인다. 보이지 않으면 케이블(충전 전용 케이블이 아닌지)과 폰의 허용 창을 다시 보도록 안내한다.
3. **실행 명령을 정해 둔다** — 사람이 앱을 직접 띄울 때 쓰는 명령이다. ④ 이식이 화면을 옮긴 뒤 보고에 그대로 붙인다.

   ```bash
   fvm flutter run --flavor dev -t lib/main_dev.dart -d "$(basename "$PWD") 폰"   # 이 프로젝트 전용 아이폰 시뮬레이터
   fvm flutter run --flavor dev -t lib/main_dev.dart -d <폰 이름 또는 ID>         # USB로 연결한 안드로이드폰
   ```

   폰 이름·ID는 `fvm flutter devices`의 둘째 칸이다. **안드로이드폰은 한 번에 한 세션만 쓴다** — 한 맥에서 여러 프로젝트 세션이 돌면 사람이 「지금 폰은 어느 세션이 쓴다」고 정하고, 다른 세션은 시뮬레이터로만 본다(`AGENTS.md` 「검증」).
4. **고친 것이 화면에 들어가는 길** — 코드를 고치면 반영하는 방법이 종류마다 다르다(핫 리로드 `r`, 핫 리스타트 `R`, 다시 빌드). 그 표는 `AGENTS.md` 「검증」 절에 있고, AI는 작업을 끝낼 때마다 그 표대로 「이제 무엇을 누르면 보이는지」 알린다.

### 2.5 상태 흉내 — `?state=`

같은 화면의 다른 모습(빈 화면·오류·완료·시트 열림 …)을 개발용 앱에서 주소 하나로 바로 여는 장치다. 앱 뼈대 틀이 넣는 그대로 쓰고 새 표시(`?ks=` 같은)를 만들지 않는다.

- `lib/core/dev_state/dev_state.dart` — 앱 뼈대 틀의 app 묶음이 함께 넣는다(틀 README §3 ⑤).
- `lib/dev/dev_route_state.dart`(앱 뼈대 틀) — 개발용 진입점만 넘기는 덮어쓰기. 주소의 `?state=` 값을 두 곳에 넣는다.
  - `devStateProvider` — `empty`·`loading`·`error`·`forbidden` 넷. 저장·조회 코드가 함수 맨 앞의 `devStateAnswer`로 답한다(빈 결과·끝나지 않는 응답·실패).
  - `devViewProvider` — `?state=` 값 그대로. 화면이 스스로 그리는 모습(시트를 연 채로·입력 오류를 띄운 채로 등)을 화면이 읽는다.
- 실서비스 진입점은 덮어쓰기를 넘기지 않아 늘 꺼져 있다 — 라우터 테스트(`test/app/router_test.dart`)가 본다.
- 어느 화면의 어느 모습을 어떤 값으로 여는지는 ② `mvp/kstyle/ROUTES.md`의 여는 주소 칸이 정한다.

### 2.6 원본 HTML에 없는 앱 동작 기본값

K-스타일 HTML은 폰 크기 웹 화면이라 앱에만 있는 동작이 그려져 있지 않다. 그 자리를 아래 기본값으로 처리하고, 원본에 그 동작의 그림이 따로 있으면 원본이 이긴다. 사람이 바꾸자고 하면 그 줄을 바꾸고 `mvp/adr.md`에 「디자인:」 머리로 이유를 한 줄 적는다(SKILL.md §3.1).

「어디서」 — **바닥**: 이 문서(3-0)의 에이전트가 넣는다 · **골격**: 골격 부품(`lib/shared/kstyle/`)에 이미 들어 있다 · **셸**: ④ 이식 준비가 탭 셸(하단 탭이 있는 화면들을 감싸는 바깥 틀 — `3-kstyle-port.md` §2.5.1)을 지을 때 넣는다 · **이식**: 이식 지시서의 규칙으로 화면마다 지킨다(`3-kstyle-port.md` §2.5.2).

| 자리 | 기본 처리 | 어디서 |
|---|---|---|
| 키보드가 올라올 때 하단 버튼 | 화면이 줄어 하단 고정 버튼(`KsCta`)이 키보드 바로 위에 선다. 포커스를 받은 입력칸은 버튼 높이만큼 더 올라와 가리지 않는다 | 골격 |
| 키보드 내리기 | 입력칸 밖을 누르거나 화면을 끌어 올리면 내려간다 | 골격 |
| 한글 입력 | 조합 중의 Enter가 제출로 새지 않는다 | 골격(`KsField`) · 이식(직접 짠 입력칸 — `3-flutter-quality.md` Q22) |
| 안전 영역 | 화면을 폰의 위아래 끝까지 그리고 두 시스템 바는 비치게 둔다. 위쪽(상태 표시줄·노치)은 위쪽 바나 `KsPage`가, 아래쪽(내비게이션 바·홈 표시줄)은 하단 버튼·탭바·시트가 비운다. 하단에 붙는 것이 없는 화면은 안드로이드의 버튼 세 개짜리 바 자리만 화면 색으로 덮고(`KsBottomVeil`), 제스처 방식과 아이폰 홈 표시줄은 비치게 둔다 | 바닥(`bootstrap.dart`·`app.dart`) · 골격 |
| 화면 방향 | 세로 고정 — `bootstrap.dart`에서 `SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp])` | 바닥 |
| 시스템 뒤로 가기(안드로이드 뒤로 버튼·쓸어 넘기기, iOS 왼쪽 끝 쓸기) | 앞 화면으로. 탭 첫 화면에서는 첫 탭이 아니면 첫 탭으로, 첫 탭이면 앱을 닫는다. 쓰던 글을 버리고 떠날 때 묻는 창은 원본에 그 확인 화면이 있을 때만 | 셸 · 이식 |
| 화면 전환 | 들어가는 화면은 옆에서 밀려 들어오고 뒤로 가면 밀려 나간다(안드로이드·iOS 같음). 탭끼리는 움직임 없이 바뀐다. 시트는 아래에서 올라온다 | 골격(`buildKsTheme`) · 셸 |
| 눌림 표시 | 잉크 번짐 없이 누르는 동안 색이 짙어진다(주 버튼은 `--c-brand-pressed`, 행은 옅어짐) — K-스타일 `:active`와 같은 모양 | 골격(`KsPressable`) · 이식(직접 짠 누르는 것도 `KsPressable`) |
| 시간이 걸리는 버튼 | 누르면 도는 표시를 보이고 다시 누르지 못한다. 실패하면 원래대로 되돌리고 오류를 보인다 | 골격(`KsButton(loading:)`) · 이식 |
| 날짜·시간 고르개 | 원본에 고르는 시트 그림이 있으면 그대로 짓고, 없으면 기기 기본 고르개(`showDatePicker`·`showTimePicker`, 한국어) | 이식 |
| 당겨서 새로 고침 | 넣지 않는다 — 데이터가 기기 안에 있다. 4단계에서 서버 데이터가 생기면 그때 정한다 | 이식 |
| 진동(햅틱) | 없음 | 이식 |
| 오래 누르기·옆으로 밀어 지우기 | 원본에 없으면 넣지 않는다 | 이식 |
| 같은 탭을 다시 누름 | 그 탭의 첫 화면으로 돌아가고 맨 위로 올라간다 | 셸 |
| 로딩 | 원본에 그림이 없으면 그 자리에 작은 도는 표시만(문구 없음) | 이식 |
| 불러오기 실패 | 원본에 오류 화면이 있으면 그대로. 없으면 그 자리에 짧은 안내 한 줄과 「다시 시도」 — 원본에 없는 문구라 이식 보고와 문구 검사에 올린다 | 이식 |
| 글자 크기(기기 설정) | 따른다 — 막거나 낮게 묶지 않는다. 2.0배까지 넘치지 않게(넘침 테스트) | 골격(높이를 고정하지 않음) · 이식 |
| 어두운 화면(다크 모드) | 없음 — 밝은 테마 하나(K-스타일 원본이 밝은 화면만) | 바닥(`theme`만 두고 `darkTheme`을 두지 않음) |
| 스크롤 끝 | 기기 기본(안드로이드 늘어남, iOS 튕김) | 골격 |
| 앱 이름·아이콘 | 이름은 flavor마다(개발용 「<앱 이름> 개발」 — 앱 뼈대 틀). 아이콘은 Flutter 기본 그림 그대로 두고, 플레이에 올리기 전에 사람과 정한다 | 바닥 |

## 3. 완료 체크리스트

- [ ] **도구 점검표** (§2.1) — 지금 필요한 도구의 확인 결과를 한 표로 보여 줬다. AI가 깔 수 있는 것은 묻지 않고 깔았고, Android Studio는 묻고 깔았고, 깐 것을 결과 표로 알렸다. 사람 몫(Xcode, Android Studio 첫 설정과 약관, 폰의 USB 디버깅)을 한 단계씩 안내했다. Xcode가 4단계에 필요한 판보다 낮으면 「4단계 전에 업데이트」를 알렸다.
- [ ] **이름 확정** (§2.1) — 서비스 이름·패키지 이름·Dart 패키지 이름을 사용자에게 확인받아 `mvp/adr.md`에 적었고, `AGENTS.md` 「앱 패키지 이름」 줄이 같다.
- [ ] **판** (§2.2) — `.fvmrc`·`.nvmrc`가 있고 `fvm flutter --version`·`fnm exec --using=.nvmrc -- node -v`가 그 판. `.fvm/`은 무시 목록에 있다. `pubspec.yaml`의 `environment`가 같은 판에 맞다. 원래 있던 Flutter·Node·셸 설정은 그대로. ADR에 판·근거·안드로이드 빌드 도구 넷·`flutter_svg` 확인 결과.
- [ ] **앱 뼈대** (§2.3) — 앱 뼈대 틀 README §3 ①~⑩. 진입점 `main_dev.dart`·`main_prod.dart`, flavor `dev`·`prod`(안드로이드·iOS), 서명 자리, `shared_preferences`·`flutter_svg`·`riverpod_lint`. 루트에 원래 있던 파일을 덮지 않았고, Flutter의 무시 목록 줄을 합쳤다. `pubspec.lock`·생성 파일이 git에 있다. K-스타일 토큰 밖의 디자인 값 층은 **없다**.
- [ ] **개발 기기** (§2.4) — iOS 시뮬레이터 런타임이 있고 `<폴더 이름> 폰` 시뮬레이터가 하나 보이고, 안드로이드폰이 보이거나 사람에게 안내했다.
- [ ] **상태 흉내** (§2.5) — `dev_state.dart`(`devViewProvider` 포함)와 `dev_route_state.dart`, 라우터 테스트 통과.
- [ ] **앱 동작 기본값** (§2.6) — 「바닥」 줄(세로 고정·다크 모드 없음·flavor별 앱 이름)이 코드에 있다. 「셸」 줄은 ④ 이식 준비에서 확인한다.
- [ ] **화면 밖 검사** — 앱 뼈대 틀 README §3 ⑩의 명령이 통과했다(남은 빌드는 사람이 마친 뒤 통과).
- [ ] **단계 이름표** — `.claude/scripts/stage-tag.sh 3-0 "3단계 바닥 깔기 끝"`(SKILL.md §3.2).

## 4. 사용자 응대 톤

- **톤**: SKILL.md §1.3 따름 — `AGENTS.md` 응답 톤(~입니다 체)·친근·짧게.
- **가벼운 설치는 묻지 않고 결과로 알린다** — 「깔아도 될까요?」라고 묻지 않고, 무엇을 어떤 방법으로 깔았는지 결과 표로 알린다(§2.1 「깐 것을 알리는 문안」). 원래 있던 Flutter·Node를 그대로 뒀으면 왜 그랬는지 한 줄(다른 프로젝트가 그 판을 쓸 수 있습니다)을 붙인다.
- **큰 설치는 크기와 용도를 알리고 묻는다** — Android Studio는 「수 GB이고, 안드로이드 앱을 빌드하는 데 필요합니다」처럼 알리고 답을 기다린다.
- **사람 몫은 화면 이름 그대로, 한 단계씩** — 「설정 → 개발자 옵션 → USB 디버깅」처럼 사용자가 화면에서 보는 이름으로 적는다. 관리자 암호가 필요한 명령은 그대로 복사해 칠 수 있게 코드 블록으로 준다. 끝나면 「됐어」라고만 알려 달라고 한다.
- **도구 점검표는 표 하나로 끝낸다** — 확인한 결과와 이어서 할 일만 적는다. 다 있으면 한 줄로 줄인다.
- **이름 질문은 짧게 한 번** — 왜 지금 못 박는지(플레이에 올리면 못 바꿉니다) 한 줄만 붙인다. 판 숫자 같은 조사 내용은 묻지 않는다 — AI가 조사해 정하고 ADR에 남긴다.
- **개발 용어는 처음 나올 때 풀이한다** — flavor·셸·시뮬레이터 같은 말.
- 「왜 또 개발환경을 까나요」에는 한 줄로 — 「2단계는 화면을 웹으로만 그려서 앱을 만드는 도구가 필요 없었습니다. 이제 그 화면을 실제 앱으로 옮기니 앱 만드는 바닥을 깝니다.」
- 바닥은 뒤에서 깔리고, 그동안 메인은 화면 주소 표를 쓴다고 알린다 — 기다리게 하지 않는다. 사람 몫도 그사이에 하면 된다고 알린다.
