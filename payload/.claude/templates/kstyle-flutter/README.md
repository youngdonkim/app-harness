# kstyle-flutter — K-스타일 HTML을 Flutter 앱으로 옮기는 템플릿

idea-to-mvp 3단계가 쓰는 템플릿과 스크립트입니다. 2단계가 `mvp/kstyle/out/`에 들인 K-스타일 HTML 화면(폭 375 모바일 웹 시안)을 Flutter 화면으로 옮길 때, 사람·에이전트가 손으로 채우던 부분을 기계가 만들고, 옮긴 결과를 기계가 판정합니다. 절차의 기준 문서는 idea-to-mvp `references/3-kstyle-port.md`이고, 이 문서는 파일과 순서만 적습니다.

**템플릿은 얇습니다** — 토큰과 기본 컴포넌트 10종만 Dart로 줍니다. 프로젝트는 한 번 복사해 와서 자기 것으로 고쳐 씁니다(다시 돌려도 덮지 않습니다). 큰 헤더·칩·세그먼트·배지·진행 막대 같은 나머지 컴포넌트는 이식 에이전트가 화면 HTML과 `components.css`를 보고 직접 짓습니다. 컴포넌트의 기준은 K-스타일 원본(`.claude/vendor/k-style-ui-ux/core/foundation/`의 `COMPONENTS.md`·`components.css`·`specimens.html`)입니다 — 이 세 파일이 바뀌면 `kstyle-sync.sh`가 이 템플릿을 점검하라고 알립니다.

## 목차

1. [파일](#1-파일)
   - [1.1 스크립트](#11-스크립트)
   - [1.2 Dart 템플릿 — 프로젝트로 복사](#12-dart-템플릿--프로젝트로-복사)
   - [1.3 문서 템플릿](#13-문서-템플릿)
2. [사용 순서](#2-사용-순서)
3. [자동 검사가 판정하는 것과 AI가 보는 것](#3-자동-검사가-판정하는-것과-ai가-보는-것)
4. [사진 — 개발용 빌드에만](#4-사진--개발용-빌드에만)
5. [실측 메모](#5-실측-메모)

---

## 1. 파일

### 1.1 스크립트

모두 파이썬 3 기본 모듈만 씁니다(`ks_side_by_side.py`만 Playwright·Google Chrome — `kstyle-tools-check.sh`가 확인). 프로젝트 맨 위 폴더에서 부릅니다.

| 파일 | 하는 일 | 부르는 법 |
|---|---|---|
| `ks_tokens.py` | `mvp/kstyle/out/tokens.css`(+ `tokens-*.css` 색 그룹)를 `lib/core/design/kstyle/ks_tokens.g.dart`로. 이름은 CSS 변수와 1:1(`--c-text-1` → `cText1`). `:root` 변수 → `ksTokensBase`, `.text-large` → `ksTokensLargeBase`, 추가 규칙(흰 글자 대비 보정으로 붙는 `.btn.primary { font-size; font-weight }`) → `btnPrimaryFontSize`·`btnPrimaryFontWeight`, 색 그룹 → `ksPalettesBase`. **모르는 규칙·모르는 값 형식·기본 구조가 쓰는 변수가 없음이면 실패**(끝 코드 1). `--check`는 쓰지 않고 지금 파일이 tokens.css와 같은지만 봅니다 | 보통은 `ks_prepare.py`가 부릅니다 |
| `ks_prepare.py` | 이식 앞의 기계 준비 — ① `ROUTES.md` 표 검사(걸리면 아무것도 기록하지 않음) ② `--init`이면 Dart 템플릿을 프로젝트에 생성함 ③ 토큰 ④ 그림을 `assets/kstyle/`(모든 빌드)·`assets/kstyle_dev/`(개발용 빌드만)로 나눠 복사하고 `ks_assets.g.dart` ⑤ 화면 HTML의 인라인 아이콘을 `ks_icons.g.dart`로 ⑥ 화면마다 글자·버튼·입력 필드·그림 목록을 `test/kstyle/ks_inventory.g.dart`로, 누르는 것마다 가는 화면(이동 목록)을 `test/kstyle/ks_links.g.dart`로 ⑦ 경로 형식을 `lib/app/ks_paths.g.dart`로 ⑧ 이식 재료 `mvp/kstyle/port/brief.md`(프로젝트 전용 CSS 규칙 — 프로젝트 `components.css`와 vendor 원본의 차이, 탭바, 화면마다 body 클래스·URL·구조 수·기본 구조가 맡지 않는 클래스·아이콘·사진). 생성한 Dart 파일은 `fvm dart format`으로 맞춥니다. pubspec의 assets 줄·`flutter_svg`·`cupertino_ui`·서체 등록이 빠졌으면 넣을 줄을 「살펴볼 것」으로 찍습니다(pubspec은 고치지 않음) | `python3 .claude/templates/kstyle-flutter/ks_prepare.py [--init] [--dry]` |
| `ks_side_by_side.py` | 비교 이미지 — 원본 HTML을 375 × 812(2배)로 찍고, 같은 크기로 찍어 둔 앱 골든 그림과 나란히 놓은 `mvp/kstyle/compare/index.html`. **AI가 보고 보고하는 참고 그림이고 통과 기준이 아닙니다** — 픽셀 차이를 측정하지 않습니다 | 앱 골든을 먼저 찍은 뒤(§2 6번) `python3 .claude/templates/kstyle-flutter/ks_side_by_side.py [--only id1,id2]` |

### 1.2 Dart 템플릿 — 프로젝트로 복사

`ks_prepare.py --init`이 끝의 `.template`을 떼고 `<앱>`(pubspec 이름)을 채워 같은 경로에 놓습니다. 이미 있는 파일은 덮지 않습니다 — 놓인 뒤로는 프로젝트 소유입니다.

| 놓이는 위치 | 무엇 |
|---|---|
| `lib/core/design/kstyle/ks_tokens_override.dart` | **사람이 수정한 토큰 값** — `ksOverride(t, large:)`의 `copyWith`에 바꾼 필드만 적고 이유·날짜를 줄 끝에. 생성 파일을 다시 만들어도 여기 값이 우선합니다 |
| `lib/core/design/kstyle/ks_theme.dart` | `ksTokens`·`ksTokensLarge`(생성 값 위에 덮어쓰기를 얹은 것) · `KsScope`(화면 하나 아래 토큰 세트) · `context.ks`(화면·컴포넌트가 값을 꺼내는 유일한 길) · `KsText`(글자 단계 `title`·`h2`·`body`·`strong`·`sub`·`caption`) · `buildKsTheme`(Material이 끼어들지 않게 맞춘 테마 — 잉크 번짐 끔·옆에서 밀려 들어오는 화면 전환) |
| `lib/shared/kstyle/ks.dart` | 기본 컴포넌트를 한 번에 가져오는 파일 |
| `lib/shared/kstyle/ks_page.dart` | `KsPage` — 원본 `<body class>` + `.page`(plain·text-large·has-cta, 스크롤, 키보드, 안전 영역. 하단 버튼 영역은 높이를 측정해서 본문 끝을 가리지 않음) · `KsBottomVeil`(안드로이드의 버튼 세 개짜리 내비게이션 바 영역을 화면 색으로 덮음 — `KsPage`가 씀. 하단에 붙는 것이 없는 화면을 직접 지으면 `Stack` 안에 놓음) · `KsGutter`(페이지 여백) |
| `lib/shared/kstyle/ks_text.dart` | `KsWordText` — 한글 단어 중간에서 줄을 바꾸지 않는 `Text`(원본 `word-break: keep-all`. `balance`·`pretty`는 원본 `text-wrap`) · `KsBalanced`(단어를 놓은 `Wrap`의 줄 길이 맞추기). 기본 컴포넌트의 글자는 모두 이것이고, 화면도 `Text` 대신 사용함 |
| `lib/shared/kstyle/ks_appbar.dart` | `KsAppbar`(`.appbar`) · `KsAppbarButton`(`.appbar-btn` 44 × 44, 뒤로) |
| `lib/shared/kstyle/ks_tabbar.dart` | `KsTabbar`·`KsTabItem`(`.tabbar` — 셸 경로의 외부 레이아웃에 둠) |
| `lib/shared/kstyle/ks_cta.dart` | `KsCta`(`.cta` 하단 고정 버튼 영역) |
| `lib/shared/kstyle/ks_block.dart` | `KsBlock`(`.block`·`.is-list`·`.block-head`) · `KsBlockLink`(`.block-link`) |
| `lib/shared/kstyle/ks_row.dart` | `KsRow`(`.row` — 왼쪽·가운데·오른쪽, 행의 행동 버튼 줄, is-done·is-add) · `KsRowDate`(`.row-date`) · `KsRowLead`(`.row-art`·`.row-lead`) |
| `lib/shared/kstyle/ks_button.dart` | `KsButton`(`.btn` primary·secondary·tint·small·full·disabled·is-loading·is-done) · `KsPressable`(누르는 것 공통 — 누르는 동안 모습 바꾸기·의미 정보) |
| `lib/shared/kstyle/ks_login_button.dart` | `KsLoginButton.kakao`·`KsLoginButton.google`(`.btn.kakao`·`.btn.google` — 두 회사의 공식 색·로고라 토큰을 쓰지 않음. idea-to-mvp `references/login-buttons.md`) |
| `lib/shared/kstyle/ks_field.dart` | `KsField`(`.field`·`.label`·`.input`·`is-error`·`.field-msg`, textarea, 한글 조합 중 제출 막기) |
| `lib/shared/kstyle/ks_sheet.dart` | `showKsSheet`·`KsSheetBody`(`.dim` + `.sheet`) |
| `lib/shared/kstyle/ks_media.dart` | `KsPhoto`(`.photo` 비율·`.thumb` — 실서비스 빌드에서 개발용 전용 사진은 플레이스홀더 이미지) · `KsArt`(꾸밈 그림) · `KsIcon`(인라인 아이콘, `currentColor`) — §4 |
| `test/kstyle/ks_test_app.dart` | 테스트가 화면을 여는 앱 — 개발용 빌드처럼 열고 URL의 `?state=`를 상태 모의(mock)에 넣음. **「오늘」 같은 덮어쓰기를 프로젝트가 여기에 추가합니다**. 서체 올리기(비교 이미지용) |
| `test/kstyle/ks_coverage_test.dart` | 구조 누락 테스트(§3) |
| `test/kstyle/ks_links_test.dart` | 이동 테스트(§3) |
| `test/kstyle/ks_links_setup.dart` | **이동 테스트의 앞 단계 — 프로젝트가 채웁니다.** `ksLinkSteps`(버튼을 누르기 전에 고르거나 적을 것, 사람이 바꾼 버튼 이름, 원본은 샘플 화면 하나로 잇지만 앱은 누른 항목을 보일 때 알아볼 글자)와 `ksLinkOpen`(화면을 URL 대신 기록을 넣고 열거나 앞 화면에서 눌러 오는 법). 비어 있어도 돕니다 |
| `test/kstyle/ks_overflow_test.dart` | 오버플로 테스트(§3) |
| `test/kstyle/ks_safe_area_test.dart` | 안전 영역·키보드 테스트(§3) — 하단에 붙는 컴포넌트를 새로 지었으면 `_coversBottom`에 더합니다 |
| `test/kstyle/ks_text_test.dart` | 글자 컴포넌트 테스트 — `KsWordText`의 줄바꿈·스크린 리더·줄 길이 맞추기 |
| `test/kstyle/ks_routes_test.dart` | 라우터 테스트 — URL마다 라우터에 길이 있다 |
| `test/kstyle/ks_goldens_test.dart` | 비교 이미지의 앱 쪽 골든(`golden` 태그 — 통과 기준이 아님) |
| `dart_test.yaml` | `golden` 태그 등록(없을 때만) |

생성 파일(`*.g.dart` — `ks_tokens`·`ks_assets`·`ks_icons`·`ks_paths`·`ks_inventory`·`ks_links`)은 손으로 고치지 않고 git에 올립니다. CI가 `golden`을 뺀 테스트를 그대로 돌립니다.

### 1.3 문서 템플릿

| 파일 | 어디로 |
|---|---|
| `ROUTES.md.template` | `mvp/kstyle/ROUTES.md` — 화면 id → 경로 형식(go_router) · URL(같은 화면의 다른 모습은 `?state=`) |
| `DATA.md.template` | `mvp/kstyle/DATA.md` — 대상·저장·조회 함수·예시 데이터·상태 모의(mock)·화면끼리 어긋나는 값·담지 못한 것 |

## 2. 사용 순서

`3-kstyle-port.md`의 ①~⑥ 가운데 이 템플릿이 닿는 부분입니다.

1. **ROUTES** — `screens.json`의 화면 id를 빠짐없이 `mvp/kstyle/ROUTES.md`에(②).
2. **표 검사** — `python3 .claude/templates/kstyle-flutter/ks_prepare.py --dry`. 걸리면 표를 고쳐 다시.
3. **DATA** — 데이터 에이전트가 `DATA.md`와 저장·조회 코드를 만든다(③). 끝나면 ROUTES의 「데이터 흐름」 열.
4. **준비** — `python3 .claude/templates/kstyle-flutter/ks_prepare.py --init` → 「살펴볼 것」대로 pubspec(assets 줄·`flutter_svg`·`cupertino_ui`·서체)을 맞추고 `fvm flutter pub get` → `app.dart`에 `theme: buildKsTheme(ksTokens)` → 다시 `ks_prepare.py`(「살펴볼 것」이 서체·assets로 남지 않을 때까지).
5. **이식** — 주소 단위로 에이전트에 나눠 화면을 짓는다(④). 지시서에 `brief.md`의 그 유저 플로우와 「프로젝트 전용 CSS 규칙」·「탭바」를 포함한다.
6. **통과 검사** — `fvm flutter analyze` · `fvm dart analyze` · `.claude/scripts/build-lock.sh fvm flutter test --flavor dev --exclude-tags golden`(구조 누락 검사·이동·오버플로·안전 영역·라우터 포함, 0건이어야 통과).
7. **비교 이미지** — `.claude/scripts/build-lock.sh fvm flutter test --flavor dev --tags golden --update-goldens test/kstyle/ks_goldens_test.dart` → `python3 .claude/templates/kstyle-flutter/ks_side_by_side.py` → 메인이 `mvp/kstyle/compare/index.html`을 사람에게 연다.
8. **화면을 고칠 때** — 앱 코드에서 고친다. 원본 HTML은 고치지 않는다. 정한 값으로 앱을 짓고, 그래서 앱에 없어지는 원본 글자는 `mvp/kstyle/port/allow.md`에, 달라지는 이동은 `links.md`에 이유와 함께 적는다(§3). 예시 데이터나 흐름을 바꿀 때는 전체 사용자 플로우 시안의 그 화면과 앞뒤 화면을 먼저 열어 보고, 고친 뒤 이동 테스트를 다시 돌린다.

## 3. 자동 검사가 판정하는 것과 AI가 보는 것

| | 무엇을 보나 | 통과 |
|---|---|---|
| 구조 누락 테스트 | 화면마다 ROUTES의 URL로 앱을 열어(375 폭, 아래쪽까지 한 번에 그려지게 아주 긴 화면) 원본의 ① 텍스트 그룹이 화면 글자 안에 있나(띄어쓰기는 보지 않음, 전체가 없으면 굵게·색으로 끊긴 부분마다) ② 누르는 것의 이름(aria-label·첫 글자·그림 alt)이 앱의 누르는 것(버튼·링크) 안에 있나 ③ 입력 필드 수 ④ 그림(`<img>`) 수 ≤ `KsPhoto` + `KsArt` 수 | 빠진 수 0 |
| 이동 테스트 | 이동 목록의 줄마다 그 화면을 열어 버튼을 실제로 누르고, 도착한 곳이 ① 가는 화면과 경로 형식이 같고 ② 같은 경로를 쓰는 다른 화면에는 없는 글자가 하나라도 보이나(주소가 그대로면 새로 나타나야 함). 못 찾은 버튼·꺼진 버튼·그대로인 버튼·다른 곳으로 간 버튼을 구분하고, 어느 버튼으로도 갈 수 없는 화면을 적음 | 실패 0 |
| 뒤로 가기(이동 테스트 안) | 도착한 화면에서 ① 왼쪽 끝을 반쯤 밀면 앞 화면이 딸려 나오나(아이폰) ② 시스템 뒤로 가기로 이전 주소와 모습이 다시 나오나(안드로이드). 같은 주소 안에서 내용만 바뀐 것, 하단 탭, 첫 화면으로 가는 버튼, 뒤로·닫기와 그것과 같은 곳으로 돌아가는 버튼은 보지 않음 | 실패 0 |
| 오버플로 테스트 | URL마다 360 × 740, 글자 배율 1.0·1.3·2.0으로 그려 그리는 도중의 오류(오버플로 등) | 0 |
| 안전 영역 테스트 | URL마다 360 × 780, 위쪽 상태 표시줄 40·아래쪽 내비게이션 바 48로 그려 ① 두 영역에 글자·버튼·입력 필드가 들어가지 않나(스크롤 안의 것은 끝까지 내려서) ② 아래쪽 바 영역을 덮는 것이 있나 | 0 |
| 키보드 테스트(안전 영역 테스트 안) | 입력 필드가 있는 URL마다 입력 필드를 하나씩 눌러 키보드 높이 300을 준 채로 ① 입력 필드 ② 스크롤 밖에 붙은 버튼이 키보드 위에 있나 ③ 오버플로 오류가 없나 | 0 |
| 라우터 테스트 | URL마다 라우터에 맞는 길 | 빠짐 0 |
| `analyze` | `fvm flutter analyze`와 `fvm dart analyze`(Riverpod 린트는 뒤쪽에서만 돎) | 0건 |
| 비교 이미지 | 원본 HTML 그림과 앱 골든 그림을 나란히 | **통과 기준이 아님** — AI가 보고 원본과 다른 곳을 보고하고, 사람은 「이대로 됐어요」를 정함 |

- **사람이 「앱에 없어도 된다」고 정한 원본 글자·버튼·그림**은 `mvp/kstyle/port/allow.md`에 `- <화면 id> · <글자나 버튼 이름>: 이유`(그림은 이름 부분에 `domain/x.svg` 같은 경로) 한 줄로 적습니다. `ks_prepare.py`가 구조 목록에서 뺍니다. 글자는 원본 그대로 적습니다 — 「」로 감싸면 「」까지 글자로 읽습니다. 글자와 이유 사이는 「쌍점+공백」(`: `)이라, 「9:00」처럼 글자 속 쌍점은 그대로 둬도 됩니다. 글자 속에 「쌍점+공백」이 있으면 글자를 백틱으로 감쌉니다. 사람이 말하지 않은 것을 AI가 적지 않습니다 — 자율 진행이면 근거를 대고 적고 줄 끝에 `(위임 — 사람 확인 아직)`.
- **사람이 다르게 하기로 정한 이동과 외부 주소로 나가는 이동**은 `mvp/kstyle/port/links.md`에 같은 형식으로 적습니다 — `- <화면 id> · <원본 버튼 이름>: 이유`. 이유가 없는 줄은 인정하지 않고 「살펴볼 것」에 찍습니다. 버튼 이름만 바뀌었고 가는 곳은 같으면 여기 적지 말고 `ks_links_setup.dart`에 앱의 이름을 적어 그대로 눌러 봅니다. 가는 곳은 맞고 뒤로 가기만 달라야 하면(로그인·한 번 답하면 끝나는 질문·탈퇴) 버튼 이름 뒤에 「 · 뒤로」를 붙입니다 — `- <화면 id> · <원본 버튼 이름> · 뒤로: 이유`.
- **이동 목록에 담는 것** — `<a href>`, 폼 보내기(`action`·`formaction`), `data-*`와 `onclick`에 적힌 `<화면>.html`이나 외부 주소. 자기 화면으로 가는 링크는 뺍니다. 스크립트가 주소를 만들어 옮기는 화면은 담지 못해 「살펴볼 것」에 찍습니다.
- **이동 테스트가 못 보는 것** — 글자를 보내야만 일어나는 분기(`screens.json`의 `branches`에만 있는 것), 왼쪽 끝을 끝까지 밀어 닫는 것(반쯤 밀었다 놓고, 닫힌 뒤 모습은 시스템 뒤로 가기로 봄), 옮겨 간 화면의 데이터가 맞는지(글자 하나만 맞아도 통과). 폰에서 그룹 순서대로 눌러 볼 때 봅니다.
- **구조 누락 테스트가 못 보는 것** — 디자인(색·간격·크기), 순서(글자가 다른 블록에 들어가도 통과), 원본에 없는 것을 더 지은 것, 화면 밖으로 잘린 글자(줄바꿈 없이 넘친 글자는 오류가 아니라 잘림). 이것은 이식 에이전트의 「원본과 다르게 한 곳」 보고와, AI가 비교 이미지와 폰에서 보기가 맡습니다.

## 4. 사진 — 개발용 빌드에만

K-스타일이 검토용으로 가져온 사진(저작권 미확인 — `credits.json`)은 **개발용(`dev`) 빌드에만** 포함되고, 실서비스(`prod`) 빌드에는 같은 크기의 플레이스홀더 이미지가 자동으로 들어갑니다. 두 겹으로 막습니다.

1. **빌드에 안 실림** — `ks_prepare.py`가 `credits.json`에 적힌 파일과 `photos/` 폴더 전부를 `assets/kstyle_dev/`로 복사하고, pubspec에는 그 폴더를 `flavors: [dev]`로 등록합니다(Flutter의 flavor별 자산). 실서비스 앱 번들에는 그 파일이 들어가지 않습니다.
2. **화면은 플레이스홀더 이미지** — `KsPhoto`·`KsArt`는 `ks_assets.g.dart`의 개발용 전용 목록에 든 그림이면 실서비스 빌드(`--flavor prod`로 빌드한 앱 — Flutter가 빌드 때 박는 `appFlavor` 값)에서 그림을 읽지 않고 바탕색 + 그림 아이콘을 그립니다. 화면 모양(비율·크기)은 그대로입니다.

확인 — 실서비스 번들에 개발용 전용 그림이 0개여야 합니다: `unzip -l build/app/outputs/bundle/prodRelease/app-prod-release.aab | grep -c kstyle_dev` → `0`.

실제 사진(직접 찍은 것·권리를 확인한 것)으로 바꾸면 `assets/` 아래 다른 폴더(예: `assets/images/`)에 넣고 화면이 그 경로를 쓰게 고칩니다 — `assets/kstyle*/`는 `ks_prepare.py`가 다시 돌 때 원본 그대로 덮고, 원본에 없는 파일은 지웁니다. 원본에 없어 앱에서 새로 만든 그림은 `assets/app/`에 두고 `KsPhoto('app/<파일>')`로 씁니다(pubspec에 `- assets/app/`).

## 5. 실측 메모

- **Flutter 3.50.3 (2026-12-14)** — Material은 `material_ui` 패키지로 나뉘었습니다. 템플릿은 모두 `package:material_ui/material_ui.dart`로 import하고(`flutter/material.dart`는 deprecated 경고, 앱 기본 구조와 섞으면 ko 로캘 Material 문구를 못 찾음), `ks_theme`의 화면 전환(`CupertinoPageTransitionsBuilder`)은 `material_ui`가 내보내지 않아 `cupertino_ui`를 직접 의존으로 둡니다. 아래 3.47 실측 이후 같은 템플릿으로 `analyze`·`dart analyze` 0건, 기본 컴포넌트(`KsPage`·`KsButton`·`KsField`·`KsSheet`·`KsTabbar`·`KsBlock`)를 그려 보는 테스트 통과를 확인했습니다.

빈 Flutter 앱(Flutter 3.47, 앱 기본 구조 템플릿 app 그룹)에 K-스타일 원본 예시 화면(`core/foundation/examples/`)으로 돌려 확인한 것입니다.

- 생성 토큰과 기본 컴포넌트 10종이 `flutter analyze`·`dart analyze` 0건으로 컴파일됩니다.
- 손으로 옮긴 화면(목록 화면 하나, 입력 화면과 그 오류 모습)이 구조 누락 테스트를 통과하고, 옮기지 않은 빈 화면은 빠진 것을 하나씩 찍으며 실패합니다. 오버플로 테스트는 일부러 넣은 오버플로를 배율마다 잡습니다.
- `flutter test --flavor dev`로 돌려야 개발용 전용 사진이 테스트에서도 그려집니다(없이 돌리면 플레이스홀더 이미지로 그려져 테스트는 그대로 통과).
- 실서비스 빌드(`--flavor prod`) APK에는 `assets/kstyle_dev/`가 0개, 개발용 빌드에는 들어 있었습니다.
- K-스타일 꾸밈 그림(Fluent 3D 그림 SVG)의 필터 효과(`feFlood` 등)를 `flutter_svg`가 그리지 않아, 그림자·광택이 원본보다 밋밋합니다. 테스트 출력에 「unhandled element」 줄이 찍혀도 실패가 아닙니다.
- K-스타일이 실서비스 팔레트를 쓸 때 그림자 변수에 테두리 값(`1px solid …`)이 들어간 경우가 있습니다. 브라우저도 이 값을 버리므로 `ks_tokens.py`는 그림자 없음으로 옮기고 「살펴볼 것」으로 알립니다.
