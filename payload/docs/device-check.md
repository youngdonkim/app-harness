# 폰·시뮬레이터·빌드 쓰는 법

AI가 화면을 확인하거나, 폰·시뮬레이터·빌드를 쓰거나, 작업이 끝났다고 알리기 전에 읽는다. 무엇을 확인해야 통과인지는 `AGENTS.md` 「검증」에 있고, 여기에는 쓰는 법과 실제로 겪은 실수를 적는다. 무엇으로 볼지는 컴퓨터와 폰의 조합마다 다르다 — `idea-to-mvp`의 `3-0-foundation.md` §2.4 「무엇으로 보나」 표를 먼저 본다.

## 목차

1. [개발 버전으로 보기, 출시 버전을 설치하는 때](#1-개발-버전으로-보기-출시-버전을-설치하는-때)
2. [폰을 누를 때](#2-폰을-누를-때)
3. [여러 세션이 나눠 쓰는 것](#3-여러-세션이-나눠-쓰는-것)
4. [고친 것을 화면에 반영하는 법](#4-고친-것을-화면에-반영하는-법)

---

## 1. 개발 버전으로 보기, 출시 버전을 설치하는 때

평소 화면 확인은 개발 버전으로 한다. AI가 뒤에서 한 번 실행해 두고, 고칠 때마다 핫 리스타트로 본다.

```bash
fvm flutter run --flavor dev -t lib/main_dev.dart -d <기기 이름 또는 ID> --pid-file build/flutter-run.pid
kill -USR2 "$(cat build/flutter-run.pid)"   # 핫 리스타트. 핫 리로드는 -USR1
```

- `env/dev.json`이 있으면(4단계부터) `--dart-define-from-file=env/dev.json`을 붙인다. 확인용 값(`--dart-define`)도 여기에 붙인다.
- 고치기 전에 지금 화면을 먼저 찍어 둔다. 고친 뒤 비교할 그림이 된다.
- `flutter run`은 계속 켜져 있어 `build-lock.sh`를 붙이지 않는다. 실행하기 전에 `build-lock.sh --status`로 다른 빌드가 없는지 본다.
- 윈도우에는 이 신호가 없다. 앱을 멈추고 다시 실행한다.
- 다 봤으면 자기가 실행한 `flutter run`을 끈다.

**출시 버전(`.claude/scripts/android-release-check.sh`)은 두 때에만 설치한다.**

- 스토어에 올리기 전 — 3단계 끝의 실서비스 앱 확인과 `store-release` §4.1.
- 빌드 도구를 바꿀 때 — Gradle·AGP·Kotlin·Flutter 버전, 네이티브 코드가 든 패키지, targetSdk·compileSdk, 코드 줄이기(R8) 규칙. 바꾼 바로 다음에 확인한다.

## 2. 폰을 누를 때

실제로 되풀이된 실수다.

- `flutter run`을 설치 중에 끊지 않는다. 설치가 끊기거나 서명이 다르면 앱이 지워져 로그인이 풀린다.
- 누르기 전에 매번 스크린샷으로 지금 화면을 확인한다. 시스템 권한 창(알림·마이크)은 사람이 누른다. 같은 위치를 반복문으로 연달아 누르지 않는다 — 화면이 바뀌면 그 위치에 다른 버튼이 온다. 글로 찾아 누를 때도 한 번 누를 때마다 화면을 다시 읽는다.
- 앱을 켤 때는 런처와 같은 인텐트(`adb shell monkey -p <앱 패키지 이름> -c android.intent.category.LAUNCHER 1`)로 켠다. `am start -n`은 최근 앱에 카드를 하나 더 만든다.
- `adb devices`가 비었을 때 바로 「연결해 달라」고 하지 않는다. 먼저 `ioreg -p IOUSB -l`에 폰(삼성폰은 `SAMSUNG_Android`)이 보이는지, `ioreg -r -c IOUSBHostInterface -l`에 ADB 인터페이스(`bInterfaceClass` 255)가 있는지 본다. 폰은 보이는데 ADB 인터페이스가 없으면 USB 디버깅이 꺼진 것이라, 그 한 가지만 켜 달라고 한다. 폰이 아예 안 보이면 연결이 끊긴 것이다. 남은 작업을 먼저 끝내고 마지막에 연결을 요청한다.

## 3. 여러 세션이 나눠 쓰는 것

한 맥에서 여러 프로젝트 세션이 함께 돌 수 있다. 세션끼리는 서로의 상태를 모른다.

- **안드로이드폰은 한 번에 한 세션** — 어느 세션이 쓸지는 사람이 정한다. 모르면 폰에서 실행하기 전에 묻는다. 다른 세션은 자기 시뮬레이터로 보고, 없으면 순서를 기다린다.
- **시뮬레이터는 `<폴더 이름> 폰`만 쓴다** — `flutter run -d "<폴더 이름> 폰"`처럼 이름으로 부르고, iOS 시뮬레이터 도구에도 이 이름을 넘긴다. 기종 이름(「iPhone 16」)으로 고르면 다른 세션과 한 시뮬레이터를 나눠 쓰게 된다. 다른 프로젝트 이름의 것은 켜기·끄기·지우기·앱 설치하기 모두 하지 않는다.
- **무거운 빌드는 맥 전체에서 한 번에 하나** — `flutter build apk`·`appbundle`·`ios`와 `flutter test --tags golden` 앞에 `.claude/scripts/build-lock.sh`를 붙인다. 두 벌이 겹치면 매우 느려지거나 Gradle이 죽는다.
  - 「다른 프로젝트가 빌드 중이라 기다립니다」가 나오면 기다린다. 잠금 폴더(`~/.config/harness/locks/build`)를 지우지 않는다. 누가 쓰는지는 `build-lock.sh --status`로 본다.
  - 한 프로젝트 안에서도 안드로이드 빌드와 `flutter test`를 동시에 돌리지 않는다. 같은 빌드 폴더를 쓴다.
- **「Waiting for another flutter command to release the startup lock」은 정상이다** — 여러 프로젝트가 같은 Flutter를 나눠 써서 뜬다. 기다린다. 잠금 파일을 지우거나 다른 flutter 프로세스를 끄지 않는다.

## 4. 고친 것을 화면에 반영하는 법

작업을 끝내고 알릴 때 「이제 무엇을 누르면 보이는지」를 이 표대로 말한다. 모르면 「고쳤는데 안 바뀌었다」를 버그로 착각한다.

| 바꾼 것 | 반영 방법 | 사람이 하는 일 |
|---|---|---|
| 화면 글자·색·배치(위젯의 `build` 안) | 핫 리로드(hot reload — 앱을 켠 채 바뀐 코드만 주입하기) | 실행 중인 터미널에서 `r`. 웹 보기면 없음(AI가 `web-preview.sh reload`) |
| provider 초기값·`main()`·전역 값·열거형 | 핫 리스타트(hot restart — 앱 상태를 비우고 처음부터 다시 그리기) | `R`. 웹 보기면 없음(AI가 `web-preview.sh restart`) |
| Riverpod 코드 생성 대상 | `build_runner`가 다시 만든 뒤 핫 리로드 | AI가 `build_runner watch`를 실행해 둠 |
| 패키지 추가·네이티브 설정(AndroidManifest·Info.plist·Gradle·Podfile)·flavor·Firebase 설정 파일·서체·이미지 자산 | 앱을 멈추고 다시 빌드해 실행 | `q` 뒤 AI가 알려 준 실행 명령 |
| 보안 규칙·색인·서버 함수 | 개발용 Firebase에 배포 — 앱은 그대로 둠 | 없음(AI가 `--project dev`로 배포) |
| Remote Config 값 | 콘솔에서 게시 — 앱은 다음 받아오기 때 반영 | 앱을 껐다 켬 |
| 스토어 등록정보 | 스토어 올리기 도구(fastlane) 또는 콘솔 | 콘솔 검토 대기 |
