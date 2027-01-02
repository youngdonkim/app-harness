# 가상 사용자가 폰에서 앱을 써 보는 시험

별도의 claude 세션(참가자)이 안드로이드폰에 설치한 앱을 처음 보는 사람처럼 쓰고 보고합니다. 도구는 `.claude/scripts/user-test.mjs`이고, 명령마다 하는 일은 그 파일 맨 위 주석에 있습니다.

## 앱에 넣을 것

| 이 폴더의 파일 | 복사할 곳 |
|---|---|
| `main_user_test.dart.template` | `lib/main_user_test.dart` — 「채울 것」을 앱에 맞게 채웁니다 |
| `user_test.dart.template` | `lib/dev/user_test.dart` |

- `participant.md`와 `phone.mjs`는 복사하지 않습니다. 도구가 여기서 읽습니다.
- 채웠으면 `analyze`가 통과해야 합니다.

## 순서

```
node .claude/scripts/user-test.mjs build                     # 시험용 APK (처음이나 앱 코드가 바뀌었을 때)
node .claude/scripts/user-test.mjs check                     # 참가자에게 프로젝트 정보가 안 보이는지
node .claude/scripts/user-test.mjs install                   # 참가자마다 — 빈 상태
node .claude/scripts/user-test.mjs scene "2000-01-03 08:00"  # 장면마다 — 앱의 시각 (필요하면 --font 1.3)
node .claude/scripts/user-test.mjs ask 참가자1 장면1.md       # 뒤에서(background) 돌립니다
node .claude/scripts/user-test.mjs clean                     # 시험이 끝나면
```

- 첫 메시지 파일에 **그 사람이 누구인지, 바람 두 가지, 지금 상황**을 적습니다. 앱이 무엇을 하는지, 무엇을 눌러 보라는 말은 적지 않습니다.
- 다음 장면은 `scene`으로 시각을 옮긴 뒤 같은 이름으로 `ask`를 부릅니다. 참가자는 앞의 일을 기억합니다.
- 폰은 하나라 참가자는 한 번에 한 명씩 돌립니다.
- 답·그림·명령 기록은 `build/user-test/<이름>/`에 남습니다. `flutter clean`을 돌리면 함께 지워지므로 그 전에 `clean`을 돌립니다.

## 사람에게 부탁할 것

- 폰 화면을 켜고 잠금을 풉니다. 시험하는 동안 폰을 쓰지 않습니다.
- **방해 금지 모드를 켭니다** — 화면 위에 뜨는 알림이 그림에 찍힐 수 있습니다.
- 사진 찍기처럼 실제 사물이 필요한 단계는 사람이 찍어야 합니다. 참가자는 막힌 곳만 적습니다.

## 겪은 함정

- **홈 화면 이름에 「개발」이 있으면** 허용 창에도 그 이름이 나와 참가자가 거절합니다. `build`가 실서비스 이름으로 바꿉니다. 앱 화면 안의 개발용 표시는 진입점에서 빼야 합니다.
- **폰 알림은 폰의 실제 시각으로 예약됩니다** — 앱이 예약할 때 옮긴 만큼(`userTestOffset`) 빼야 그때 울립니다.
- **adb 명령을 손으로 덧붙일 때** — zsh는 bash와 달리 따옴표 없는 변수를 띄어쓰기로 나누지 않습니다. `A="adb -s 번호"; $A shell …`은 실패합니다.
- **앱 고유 이름이 달라집니다** — 구글·카카오 로그인, App Check, 패키지 이름으로 제한한 API 키는 시험용 앱에서 안 될 수 있습니다.
- **설정·공유 창·유튜브에는 본인 정보가 보일 수 있습니다** — 참가자가 들어갔으면 `build/user-test/`의 그림을 확인하고, 밖으로 옮기지 않습니다.
