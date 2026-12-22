---
name: login-buttons
description: 카카오·구글 로그인 버튼을 두 회사의 공식 디자인 안내대로 만드는 규칙. 2단계에서 로그인 버튼이 있는 화면을 가져온 뒤, 3단계에서 그 버튼을 Flutter로 옮길 때, 4-2에서 로그인을 붙일 때, 그 뒤 로그인 버튼을 새로 놓거나 고칠 때 읽는다. 규격 표 · 로고를 공식 파일에서 꺼내는 도구(login-buttons.py) · 검사(kstyle-run.mjs login-check) · Flutter 컴포넌트(KsLoginButton).
---

# 로그인 버튼 — 카카오·구글 공식 안내대로

**로그인 버튼의 모양은 우리가 정하지 않는다.** 카카오와 구글이 색·로고·문구를 정해 두었고, 이와 다르면 두 회사의 안내를 어기는 것이 된다. 앱 색에 맞춰 바꾸거나, 로고를 비슷하게 그리거나, 로고 없이 글자만 두지 않는다. 사람이 앱 색으로 바꿔 달라고 해도 공식 안내와 다르다고 먼저 알린다. (앱 하네스 실측 2026-12-20 — K-스타일이 두 버튼을 앱 색의 「카카오로 계속하기」·「구글로 계속하기」로 그렸고 자동 검사가 통과시켜, 사용자가 표준이 있다고 지적했다.)

## 1. 규격

2026-12-20에 읽은 내용이다. 수정하기 전에 공식 안내를 다시 읽고, 바뀌었으면 공식 안내를 따르고 고칠 문안을 사용자에게 준다(`AGENTS.md` 「규칙이 낡았을 때」).

| | 카카오 | 구글 (라이트 테마) |
|---|---|---|
| 공식 안내 | <https://developers.kakao.com/docs/ko/kakaologin/design-guide> | <https://developers.google.com/identity/branding-guidelines> |
| 바탕 | `#FEE500` | `#FFFFFF` + 안쪽 테두리 1px `#747775` |
| 글자 색 | `#000000` 85% | `#1F1F1F`, 굵기 500 |
| 로고 | 말풍선 심볼 `#000000`. 모양·비율·색을 바꾸지 않음. 카카오 회사 로고를 대신 쓰지 않음 | 여러 색 G 로고를 흰 바탕 위에. 한 가지 색으로 바꾸거나 직접 그리지 않음 |
| 문구 | 「카카오 로그인」(영어 Login with Kakao). 좁으면 「로그인」 | 「Google 계정으로 로그인」·「…가입」·「…계속하기」(영어 Sign in / Sign up / Continue with Google). 「Google」만 쓰지 않음. 한국어 예시는 공식 안내에 없어, 번역을 허용한다는 안내에 따라 정한 문구다 |
| 모서리 | 12px | 사각이나 캡슐(pill) — 카카오와 같은 12px |
| 크기 | 글자 높이가 버튼 높이의 1/3을 넘지 않음 | 다른 로그인 버튼과 크기와 눈에 띄는 정도가 비슷해야 함 |

- 두 버튼은 **같은 크기로** 나란히 둔다. 둘 중 하나만 크거나 진하게 하지 않는다.
- 문구가 정해져 있으니 「카카오로 계속하기」·「구글로 시작하기」로 쓰지 않는다. 앱 말투(해요체 등)로도 바꾸지 않는다.
- 버튼 아래에 약관과 개인정보처리방침이 적용된다는 한 줄을 둔다(`4-2-backend-auth.md` §2).
- **네이버·애플 등 다른 회사**를 더할 때도 같다 — 그 회사의 공식 버튼 안내를 먼저 찾아 읽고, 공식 파일의 로고를 쓰고, 이 표와 `login-buttons.py`·`login-check`에 더할 문안을 사용자에게 준다.

## 2. 2단계 — 화면에 넣기

K-스타일(go)은 버튼을 앱 색으로 그린다. 로그인 버튼이 있는 화면이면 go가 끝난 뒤, 사람에게 화면을 보이기 전에 메인이 바꾼다.

1. **공식 파일을 받아도 되는지 묻는다** — `python3 .claude/scripts/login-buttons.py sources`가 찍는 두 파일(카카오 약 3KB, 구글 약 855KB)의 이름과 주소를 보이고 허락을 받는다. 받지 말라고 하면 로고를 그려 넣지 않고, 로고가 빠져 2단계를 끝낼 수 없다고 알린다.
2. **로고와 버튼 규칙을 넣는다** — `python3 .claude/scripts/login-buttons.py setup out`. `out/assets/brand/`(로고 둘과 출처 `source.json`)와 `out/components.css`의 공식 규격 부분이 생긴다. 주소가 바뀌어 못 받으면 멈춘다 — 공식 안내 페이지에서 새 주소를 찾는다.
3. **버튼을 바꾼다** — 로그인 버튼이 있는 화면마다(가입 안내, 로그인 전 목록, 설정 등):

   ```html
   <a class="btn kakao full" href="…"><img src="../assets/brand/kakao-symbol.svg" alt="">카카오 로그인</a>
   <a class="btn google full" href="…"><img src="../assets/brand/google-g.png" alt="">Google 계정으로 로그인</a>
   ```

4. **가져오고 검사한다** — `kstyle-run.mjs import` 뒤 `node .claude/scripts/kstyle-run.mjs login-check`가 「공식 안내대로입니다」로 끝나야 한다. 다르면 `teardown`이 멈춰 2단계가 끝나지 않는다.

- K-스타일 `audit.py`가 카카오 노란색(`off_token_colors`), 구글 테두리(`shadow_kinds`), 구글 글자 굵기 500(`font_weights`), 두 버튼의 글자 색(`gray_steps`)을 잡을 수 있다. 공식 값이라 그대로 둔다. 이 버튼 말고 다른 것이 함께 걸렸는지는 따로 본다.
- 2-2에서 max가 로그인 화면의 오류 모습을 더하면 그 화면의 버튼도 같은 형식인지 `login-check`로 다시 본다.

## 3. 3단계 — Flutter로 옮기기

- `KsButton`이 아니라 기본 컴포넌트 `KsLoginButton.kakao('카카오 로그인', onPressed: …)`·`KsLoginButton.google('Google 계정으로 로그인', onPressed: …)`을 쓴다(`lib/shared/kstyle/ks_login_button.dart`). 공식 색이 이 파일에만 있어 화면에는 `Color(0x…)`를 쓰지 않는다. 글자는 `.arb`에서 꺼낸다.
- 로고는 `ks_prepare.py`가 `assets/kstyle/brand/`로 복사한다. 모든 빌드에 포함된다.
- 검사 — `node .claude/scripts/kstyle-run.mjs login-check --app`. 화면에 있는 로그인 버튼이 앱에서도 이 컴포넌트인지 본다.
- 문구 검사(`ux-writing-reviewer`)는 이 문구를 고치지 않는다.

## 4. 4단계 — 로그인 붙이기

`onPressed`에 로그인 동작만 잇고 모양은 건드리지 않는다. 로그인 창을 표시하는 동안 `loading: true`로 두 번 누르지 못하게 한다. 로그인 기능 자체(토큰·서명 지문)는 `4-2-backend-auth.md` §11이다.
