#!/usr/bin/env bash
# android-release-check.sh — 출시 버전(R8·리소스 축소가 켜진 release 빌드)을 연결된 안드로이드폰에 덮어 설치하고 켜 본다.
#
# 왜 필요한가
# - 자동 테스트(flutter test)는 Dart만 돌아서 안드로이드 빌드 설정의 문제(R8·권한·서명)를 못 잡는다.
# - 스토어에 올리기 전과 빌드 도구를 바꿀 때 돌린다. 평소 화면 확인은 개발 버전(flutter run)으로 한다 (docs/device-check.md §1).
# - flutter run은 설치가 끊기거나 서명이 다르면 앱을 지워 로그인이 풀린다. 이 스크립트는 덮어 설치만 한다.
#
# 쓰는 법 (프로젝트 최상위 폴더에서):
#   .claude/scripts/android-release-check.sh                    dev 버전을 지금 작업 폴더 그대로 빌드해 설치하고 켠다
#   .claude/scripts/android-release-check.sh --flavor prod      prod 버전 (lib/main_prod.dart)
#   .claude/scripts/android-release-check.sh --no-install       빌드만 한다 (고치기 전 기준 APK 만들기)
#   .claude/scripts/android-release-check.sh --serial <번호>     폰이 여러 대일 때 고른다 (환경변수 ANDROID_SERIAL도 된다)
#   .claude/scripts/android-release-check.sh --wait <초>         켠 뒤 기다리는 시간 (기본 12)
#   .claude/scripts/android-release-check.sh --dart-define KEY=VALUE   빌드에 넘긴다. 여러 번 쓸 수 있다.
#       이렇게 만든 APK는 확인용이다. 스토어에 올리지 않는다 (파일 이름에 -test가 붙는다).
#   env/<flavor>.json이 있으면(4단계부터) 자동으로 --dart-define-from-file=env/<flavor>.json을 붙인다. 없으면(3단계) 붙이지 않는다.
#
# 서명 주의: 이 출시 버전은 디버그 서명이다. 플레이에서 받은 앱(플레이 서명) 위에는 서명이 달라 덮어 설치되지 않는다.
#   그러면 스크립트는 앱을 지우지 않고 종료 코드 2로 멈춘다. 그때: 폰의 앱을 지워도 되는지(로그인·폰 안 데이터가 사라진다) 사람에게 묻고,
#   된다고 하면 사람이 지운 뒤 다시 돌린다. 안 된다고 하면 폰에 설치된 앱 대신 에뮬레이터·다른 폰에서 본다.
#
# 하는 일 (순서):
#   ① 폰을 찾는다 — 없거나 여러 대인데 안 골랐으면 멈추고 안내한다.
#   ② 지난 APK를 build/release-check/<flavor>-before.apk로 보관한다 (고친 뒤 화면과 나란히 비교하는 용도).
#   ③ build-lock.sh를 앞에 붙여 fvm flutter build apk --release --flavor <flavor> -t lib/main_<flavor>.dart.
#      커밋하지 않은 변경도 들어간다. android/key.properties가 있으면 업로드 키로 서명돼 덮어 설치할 수 없어 멈춘다.
#   ④ adb install -r로 덮어 설치한다. 서명이 달라 실패해도 앱을 지우고 다시 설치하지 않는다 (지우면 로그인이 풀린다).
#   ⑤ 앱을 런처 인텐트(monkey)로 켜고, 기다린 뒤 로그에 충돌(FATAL)이 없고 앱이 떠 있는지 본다.
#
# 마지막 줄에 APK=<경로>를 찍는다. APK·로그는 build/release-check/에 남는다 (build/는 git 제외).
# 사람 담당: 폰 연결·USB 디버깅 켜기. 바뀐 화면을 찍어 보는 일은 AI가 한다. 이 스크립트는 켜지는지까지만 본다.
#
# 맥 기본 bash 3.2에서 돈다.

set -euo pipefail

FLAVOR=dev
INSTALL=1
WAIT=12
SERIAL="${ANDROID_SERIAL:-}"
DEFINES=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --flavor) FLAVOR="${2:?--flavor 뒤에 dev 또는 prod}"; shift 2 ;;
    --no-install) INSTALL=0; shift ;;
    --serial) SERIAL="${2:?--serial 뒤에 기기 번호}"; shift 2 ;;
    --wait) WAIT="${2:?--wait 뒤에 초}"; shift 2 ;;
    --dart-define) DEFINES+=("--dart-define=${2:?--dart-define 뒤에 KEY=VALUE}"); shift 2 ;;
    -h|--help) sed -n '2,35p' "$0"; exit 0 ;;
    *) echo "모르는 옵션: $1 (쓰는 법: $0 --help)" >&2; exit 64 ;;
  esac
done
case "$FLAVOR" in dev|prod) ;; *) echo "flavor는 dev 또는 prod만 된다: $FLAVOR" >&2; exit 64 ;; esac

ROOT=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "git 저장소 안에서 돌려야 한다." >&2; exit 64; }
cd "$ROOT"
ENTRY="lib/main_$FLAVOR.dart"
ENVFILE="env/$FLAVOR.json"
ENVARGS=()
[[ -f "$ENVFILE" ]] && ENVARGS=("--dart-define-from-file=$ENVFILE") || true
[[ -f "$ENTRY" ]] || { echo "$ENTRY 가 없다. 이 프로젝트에 flavor $FLAVOR 가 아직 없다." >&2; exit 64; }
if [[ -e android/key.properties ]]; then
  echo "android/key.properties가 있어 업로드 키로 서명된다. 기기 앱과 서명이 달라 덮어 설치할 수 없어 멈춘다." >&2
  echo "(store-release 도중이 아니라면 이 파일 연결을 사람에게 확인한다.)" >&2
  exit 4
fi

SDK_DEFAULT="$HOME/Library/Android/sdk"
[[ -n "${LOCALAPPDATA:-}" ]] && SDK_DEFAULT="$LOCALAPPDATA/Android/Sdk"   # 윈도우의 Android Studio 기본 위치
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$SDK_DEFAULT}}"
ADB=$(command -v adb 2>/dev/null || true)
[[ -n "$ADB" ]] || ADB="$SDK/platform-tools/adb"
[[ -x "$ADB" ]] || { echo "adb를 찾지 못했다 (ANDROID_HOME=$SDK). 안드로이드 SDK platform-tools 설치를 확인한다." >&2; exit 3; }

# ① 폰 찾기 (설치할 때만)
if [[ $INSTALL -eq 1 && -z "$SERIAL" ]]; then
  DEVICES=$("$ADB" devices | awk 'NR>1 && $2=="device"{print $1}')
  COUNT=$(printf '%s\n' "$DEVICES" | grep -c . || true)
  if [[ $COUNT -eq 0 ]]; then
    echo "연결된 안드로이드폰이 없다 (adb devices가 비었다)." >&2
    echo "먼저 USB에 폰이 보이는지 본다 — 맥은 ioreg -p IOUSB -l | grep -i android, 윈도우는 장치 관리자(안 보이면 폰 제조사의 USB 드라이버). 보이는데 adb에 없으면 폰의 USB 디버깅 허용을 사람에게 부탁한다." >&2
    "$ADB" devices | awk 'NR>1 && NF && $2!="device"{print "상태 이상: "$0}' >&2
    exit 3
  elif [[ $COUNT -gt 1 ]]; then
    echo "폰이 ${COUNT}대 연결돼 있다. --serial <번호> 나 ANDROID_SERIAL로 고른다:" >&2
    printf '  %s\n' $DEVICES >&2
    exit 3
  fi
  SERIAL="$DEVICES"
fi

OUT="$ROOT/build/release-check"
mkdir -p "$OUT"
SUFFIX=""
[[ ${#DEFINES[@]} -gt 0 ]] && SUFFIX="-test" || true
SHA=$(git rev-parse --short HEAD 2>/dev/null || echo nogit)
git diff --quiet HEAD 2>/dev/null || SHA="$SHA-dirty"
STAMP=$(date +%Y%m%d-%H%M%S)
APK_OUT="$OUT/$FLAVOR-$STAMP-$SHA$SUFFIX.apk"
LATEST="$OUT/$FLAVOR-latest.apk"
BEFORE="$OUT/$FLAVOR-before.apk"
LOG="$OUT/build-$FLAVOR.log"

# ② 지난 APK 보관 — 새 빌드가 latest를 덮기 전에 before로 옮긴다
if [[ -f "$LATEST" ]]; then
  mv -f "$LATEST" "$BEFORE"
  echo "지난 APK를 보관했다: $BEFORE"
fi

# ③ 빌드
echo "== $FLAVOR 출시 버전 빌드 ($SHA)"
if ! .claude/scripts/build-lock.sh fvm flutter build apk --release --flavor "$FLAVOR" -t "$ENTRY" \
     ${ENVARGS[@]+"${ENVARGS[@]}"} ${DEFINES[@]+"${DEFINES[@]}"} > "$LOG" 2>&1; then
  echo "빌드 실패. 로그: $LOG" >&2
  tail -20 "$LOG" >&2
  exit 1
fi
BUILT="build/app/outputs/flutter-apk/app-$FLAVOR-release.apk"
[[ -f "$BUILT" ]] || { echo "빌드는 끝났는데 $BUILT 가 없다. 로그: $LOG" >&2; exit 1; }
cp "$BUILT" "$APK_OUT"
cp "$BUILT" "$LATEST"
# 날짜 붙은 APK는 최근 5개만 남긴다 (latest·before는 따로 있다)
# shellcheck disable=SC2012
ls -t "$OUT/$FLAVOR"-2*.apk 2>/dev/null | tail -n +6 | while read -r old; do rm -f "$old"; done
echo "빌드 완료: $(du -h "$APK_OUT" | cut -f1)"

if [[ $INSTALL -eq 0 ]]; then
  echo "APK=$APK_OUT"
  exit 0
fi

# 패키지 이름은 만든 APK에서 읽는다 (flavor 접미사까지 맞는다). 안 되면 gradle의 applicationId에 접미사를 붙여 추정한다.
PKG=""
AAPT2=$(ls -d "$SDK"/build-tools/*/aapt2 2>/dev/null | sort -V | tail -1 || true)
[[ -n "$AAPT2" ]] && PKG=$("$AAPT2" dump packagename "$APK_OUT" 2>/dev/null | tr -d '\r' | head -1 || true)
if [[ -z "$PKG" ]]; then
  GRADLE=android/app/build.gradle.kts
  [[ -f "$GRADLE" ]] || GRADLE=android/app/build.gradle
  PKG=$(grep -oE "applicationId[[:space:]]*=?[[:space:]]*[\"'][^\"']+[\"']" "$GRADLE" 2>/dev/null | head -1 \
        | sed -E "s/^applicationId[[:space:]]*=?[[:space:]]*[\"']([^\"']+)[\"']\$/\1/" || true)
  [[ -n "$PKG" && "$FLAVOR" == dev ]] && PKG="$PKG.dev"
fi
[[ -n "$PKG" ]] || { echo "패키지 이름을 읽지 못했다 (aapt2·build.gradle 둘 다 실패). 사람에게 알린다." >&2; exit 1; }

# ④ 덮어 설치 — 지우고 다시 설치하지 않는다
echo "== 폰($SERIAL)에 덮어 설치: $PKG"
INSTALL_OUT=$("$ADB" -s "$SERIAL" install -r "$APK_OUT" 2>&1 || true)
if ! printf '%s\n' "$INSTALL_OUT" | grep -q '^Success'; then
  echo "설치 실패: $(printf '%s\n' "$INSTALL_OUT" | tail -2 | tr '\n' ' ')" >&2
  if printf '%s\n' "$INSTALL_OUT" | grep -qE 'UPDATE_INCOMPATIBLE|signatures do not match|INSTALL_FAILED_VERSION_DOWNGRADE'; then
    echo "폰에 설치된 앱과 서명(또는 버전)이 달라 덮어 설치할 수 없다. 지우고 설치하면 로그인·폰 안의 데이터가 사라지므로 앱을 지우지 않았다." >&2
    echo "지울지는 사람이 정한다." >&2
    exit 2
  fi
  exit 1
fi

# ⑤ 켜고 확인
"$ADB" -s "$SERIAL" shell am force-stop "$PKG"
"$ADB" -s "$SERIAL" logcat -c
"$ADB" -s "$SERIAL" shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
echo "== ${WAIT}초 기다린 뒤 로그 확인"
sleep "$WAIT"
LOGCAT="$OUT/logcat-$FLAVOR.txt"
"$ADB" -s "$SERIAL" logcat -d > "$LOGCAT"

if grep -A2 "FATAL EXCEPTION" "$LOGCAT" | grep -q "Process: $PKG"; then
  echo "실패: 앱이 충돌했다." >&2
  grep -E "Process: $PKG|Caused by" "$LOGCAT" | head -8 >&2
  echo "로그: $LOGCAT" >&2
  exit 1
fi
if [[ -z "$("$ADB" -s "$SERIAL" shell pidof "$PKG" | tr -d '\r')" ]]; then
  echo "실패: 앱이 떠 있지 않다. 로그: $LOGCAT" >&2
  exit 1
fi
echo "통과: 출시 버전이 ${WAIT}초 동안 충돌 없이 떠 있다. 바뀐 화면은 폰에서 직접 보고, 의심되는 곳은 $BEFORE 와 비교한다."
echo "APK=$APK_OUT"
