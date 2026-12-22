#!/usr/bin/env python3
"""app-images.py — 앱 아이콘·시작 화면(스플래시)·앱 안 그림을 만들고 검사한다.

쓰는 때와 그림 정하는 법은 idea-to-mvp references/3-kstyle-port.md §2.5.7.

쓰는 법 (프로젝트 맨 위 폴더에서):
  python3 .claude/scripts/app-images.py launch <그림.png> --icon-bg '#RRGGBB' [--splash-bg '#FFFFFF']
        투명 배경 PNG 한 장으로 안드로이드·iOS 아이콘과 시작 화면을 모두 만든다. 다시 돌리면 새 그림으로 바뀐다
  python3 .claude/scripts/app-images.py webp <그림 …> --to assets/app/<폴더> [--max 480]
        그림을 webp로 바꿔 넣는다. 손실·무손실 가운데 작은 쪽을 고른다. --max는 긴 변의 최대 픽셀
  python3 .claude/scripts/app-images.py check
        아이콘과 시작 화면이 있는지, 앱에 포함하는 assets/app/ 에 PNG·JPG가 남았는지 본다

아이콘과 시작 화면은 폰이 직접 읽는 그림이라 PNG로 둔다. Pillow가 필요하다(kstyle-tools-check.sh 가 확인).
"""
import argparse, io, json, math, pathlib, re, sys

RES = pathlib.Path("android/app/src/main/res")
IOS = pathlib.Path("ios/Runner/Assets.xcassets")
STORYBOARD = pathlib.Path("ios/Runner/Base.lproj/LaunchScreen.storyboard")
DENSITY = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
SPLASH = 144  # 시작 화면 그림의 긴 변(dp·pt)
XML = '<?xml version="1.0" encoding="utf-8"?>\n'


def die(msg):
    print(f"멈춤: {msg}", file=sys.stderr)
    sys.exit(1)


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def rgb(text):
    if not re.fullmatch(r"#[0-9A-Fa-f]{6}", text):
        die(f"색은 '#RRGGBB'로 적습니다: {text}")
    return tuple(int(text[i:i + 2], 16) for i in (1, 3, 5))


def launch(args):
    from PIL import Image
    icon_bg, splash_bg = rgb(args.icon_bg), rgb(args.splash_bg)
    if not RES.is_dir():
        die(f"{RES} 가 없습니다 — 프로젝트 맨 위 폴더에서 부르세요")
    art = Image.open(args.image).convert("RGBA")
    box = art.getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()
    if box is None or box == (0, 0, *art.size) and art.getchannel("A").getextrema()[0] == 255:
        die("투명 배경 PNG가 필요합니다(바탕색은 --icon-bg·--splash-bg가 설치합니다)")
    art = art.crop(box)
    if max(art.size) < 800:
        print(f"살펴볼 것: 그림이 작습니다({art.width}×{art.height}) — 1024 아이콘이 흐려집니다")

    # 그림 가운데에서 가장 먼 점까지의 거리(긴 변을 1로) — 동그란 프레임에 잘리지 않게 줄이는 데 쓴다.
    small = art.copy()
    small.thumbnail((200, 200))
    w, h, px = *small.size, small.getchannel("A").load()
    reach = max(math.hypot(x + .5 - w / 2, y + .5 - h / 2)
                for y in range(h) for x in range(w) if px[x, y] > 128) / max(w, h)

    def scaled(side):
        k = side / max(art.size)
        return art.resize((max(1, round(art.width * k)), max(1, round(art.height * k))), Image.LANCZOS)

    def on(size, side, bg):
        """size 정사각 바탕 가운데에 긴 변 side인 그림. 두 배로 그려 줄인다."""
        base = Image.new("RGBA", (size * 2, size * 2), bg)
        pic = scaled(side * 2)
        base.alpha_composite(pic, ((base.width - pic.width) // 2, (base.height - pic.height) // 2))
        return base.resize((size, size), Image.LANCZOS)

    def save(im, path, opaque=False):
        path.parent.mkdir(parents=True, exist_ok=True)
        (im.convert("RGB") if opaque else im).save(path, optimize=True)

    clear = (*icon_bg, 0)
    # 안드로이드 적응형 아이콘 — 108dp 캔버스에서 지름 66dp 안은 어떤 프레임에도 잘리지 않는다.
    front = min(33 / reach, 66)
    # 안드로이드 12부터의 시작 화면 — 288dp 캔버스에서 지름 192dp 동그라미 안만 보인다.
    splash = min(92 / reach, SPLASH)
    for d, k in DENSITY.items():
        save(on(round(48 * k), 48 * k * .78, (*icon_bg, 255)), RES / f"mipmap-{d}/ic_launcher.png", True)
        save(on(round(108 * k), front * k, clear), RES / f"mipmap-{d}/ic_launcher_foreground.png")
        save(scaled(SPLASH * k), RES / f"drawable-{d}/launch_image.png")
        save(on(round(288 * k), splash * k, (*splash_bg, 0)), RES / f"drawable-{d}/splash_icon.png")
    ns = 'xmlns:android="http://schemas.android.com/apk/res/android"'
    write(RES / "mipmap-anydpi-v26/ic_launcher.xml", f'''{XML}<adaptive-icon {ns}>
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
''')
    write(RES / "values/launch_colors.xml", f'''{XML}<!-- app-images.py가 만든다. -->
<resources>
    <color name="ic_launcher_background">{args.icon_bg.upper()}</color>
    <color name="launch_background">{args.splash_bg.upper()}</color>
</resources>
''')
    old = RES / "values/ic_launcher_background.xml"  # 다른 도구가 만든 같은 이름의 색 — 겹치면 빌드가 멈춘다
    if old.exists():
        old.unlink()
    for d in ("drawable", "drawable-v21"):
        write(RES / d / "launch_background.xml", f'''{XML}<!-- 앱이 켜지는 동안의 화면(안드로이드 11까지). 12부터는 values-v31/styles.xml. -->
<layer-list {ns}>
    <item android:drawable="@color/launch_background" />
    <item>
        <bitmap
            android:gravity="center"
            android:src="@drawable/launch_image" />
    </item>
</layer-list>
''')
    write(RES / "values-v31/styles.xml", f'''{XML}<resources>
    <!-- 앱이 켜지는 동안의 화면(안드로이드 12부터). 그 앞은 drawable/launch_background.xml. -->
    <style name="LaunchTheme" parent="@android:style/Theme.Light.NoTitleBar">
        <item name="android:windowSplashScreenBackground">@color/launch_background</item>
        <item name="android:windowSplashScreenAnimatedIcon">@drawable/splash_icon</item>
    </style>
</resources>
''')
    made = "안드로이드"
    if IOS.is_dir():
        icons = IOS / "AppIcon.appiconset"
        for e in json.loads((icons / "Contents.json").read_text())["images"]:
            if e.get("filename"):
                size = round(float(e["size"].split("x")[0]) * float(e.get("scale", "1x")[:-1]))
                save(on(size, size * .78, (*icon_bg, 255)), icons / e["filename"], True)
        for name, k in (("", 1), ("@2x", 2), ("@3x", 3)):
            save(scaled(SPLASH * k), IOS / f"LaunchImage.imageset/LaunchImage{name}.png")
        size = scaled(SPLASH).size
        text = STORYBOARD.read_text(encoding="utf-8")
        color = " ".join(f'{n}="{v / 255:.4g}"' for n, v in zip(("red", "green", "blue"), splash_bg))
        text = re.sub(r'(<color key="backgroundColor" )red="[^"]*" green="[^"]*" blue="[^"]*"', rf"\g<1>{color}", text)
        text = re.sub(r'(<image name="LaunchImage" )width="[^"]*" height="[^"]*"',
                      rf'\g<1>width="{size[0]}" height="{size[1]}"', text)
        write(STORYBOARD, text)
        made += "·iOS"
    print(f"생성: {made} 아이콘(바탕 {args.icon_bg}) · 시작 화면(바탕 {args.splash_bg})")
    sys.exit(check())


def webp(args):
    from PIL import Image
    out = pathlib.Path(args.to)
    out.mkdir(parents=True, exist_ok=True)
    before = after = 0
    for name in args.images:
        src = pathlib.Path(name)
        im = Image.open(src)
        im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB")
        if args.max and max(im.size) > args.max:
            im.thumbnail((args.max, args.max), Image.LANCZOS)
        tries = []
        for opts in ({"quality": 80, "alpha_quality": 90}, {"lossless": True, "quality": 100}):
            buf = io.BytesIO()
            im.save(buf, format="WEBP", method=6, **opts)
            tries.append(buf.getvalue())
        data = min(tries, key=len)
        (out / f"{src.stem}.webp").write_bytes(data)
        before, after = before + src.stat().st_size, after + len(data)
        if "secret" in src.stem.lower():
            print(f"살펴볼 것: {src.stem} — 이름에 secret이 들면 자동 저장이 비밀 파일로 보고 뺍니다. 이름을 바꾸세요")
    print(f"webp {len(args.images)}개: {before / 1024:.0f}KB → {after / 1024:.0f}KB ({out})")


def check(_=None):
    """걸린 것을 찍고 개수가 있으면 1을 반환한다."""
    bad = []

    def has(path, word=None):
        if not path.is_file() or word and word not in path.read_text(encoding="utf-8"):
            bad.append(f"{path} — {'없음' if not path.is_file() else word + ' 가 없음'}")

    has(RES / "mipmap-anydpi-v26/ic_launcher.xml")
    for d in ("drawable", "drawable-v21"):
        has(RES / d / "launch_background.xml", '<bitmap')
    has(RES / "values-v31/styles.xml", "windowSplashScreenAnimatedIcon")
    for f in RES.glob("values-night*/styles.xml"):
        bad.append(f"{f} — 폰이 어두운 화면이면 이것이 이겨 시작 화면이 빠진다. 지운다(3-0 §2.6 다크 모드 없음)")
    if IOS.is_dir():
        # Flutter가 처음 넣는 LaunchImage는 1픽셀짜리 투명 그림이다.
        for f in ("LaunchImage.png", "LaunchImage@2x.png", "LaunchImage@3x.png"):
            p = IOS / "LaunchImage.imageset" / f
            if not p.is_file() or p.stat().st_size < 500:
                bad.append(f"{p} — 빈 그림")
        has(STORYBOARD, 'image="LaunchImage"')
    listed = re.findall(r"^\s*-\s+(assets/app/\S*)", pathlib.Path("pubspec.yaml").read_text(encoding="utf-8"), re.M)
    for entry in listed:
        p = pathlib.Path(entry)
        for f in sorted(p.iterdir()) if p.is_dir() else [p]:
            if f.suffix.lower() in (".png", ".jpg", ".jpeg"):
                bad.append(f"{f} — webp로 바꾼다(app-images.py webp)")
    for line in bad:
        print(f"걸림: {line}")
    print(f"app-images check: {'걸린 것 없음' if not bad else str(len(bad)) + '건'}")
    return 1 if bad else 0


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    s = p.add_subparsers(dest="cmd", required=True)
    a = s.add_parser("launch")
    a.add_argument("image")
    a.add_argument("--icon-bg", required=True)
    a.add_argument("--splash-bg", default="#FFFFFF")
    a.set_defaults(run=launch)
    a = s.add_parser("webp")
    a.add_argument("images", nargs="+")
    a.add_argument("--to", required=True)
    a.add_argument("--max", type=int)
    a.set_defaults(run=webp)
    s.add_parser("check").set_defaults(run=check)
    args = p.parse_args()
    sys.exit(args.run(args) or 0)


if __name__ == "__main__":
    main()
