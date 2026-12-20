#!/usr/bin/env python3
"""login-buttons.py — 카카오·구글 로그인 버튼을 두 회사의 공식 안내대로 갖춘다.

로고는 직접 그리지 않고 공식 파일에서 꺼낸다. 규정과 쓰는 때는 idea-to-mvp references/login-buttons.md.

쓰는 법 (프로젝트 맨 위 폴더에서):
  python3 .claude/scripts/login-buttons.py setup out            공식 파일 둘을 받아 out/assets/brand/ 에 로고와 출처를 넣고,
                                                                out/components.css 에 버튼 규칙을 넣는다(이미 있으면 새로 바꾼다)
  python3 .claude/scripts/login-buttons.py setup out --from <폴더>   이미 받아 둔 파일(login-complete-ko.svg · signin-assets.zip)을 쓴다
  python3 .claude/scripts/login-buttons.py sources               받을 파일의 이름·주소만 찍는다(받기 전에 사람에게 보여 줄 때)

검사는 `node .claude/scripts/kstyle-run.mjs login-check` 가 한다. Playwright·Google Chrome 이 필요하다(kstyle-tools-check.sh 가 확인).
"""
import datetime, hashlib, io, json, pathlib, re, sys, urllib.request, zipfile

KAKAO = ("login-complete-ko.svg", "https://developers.kakao.com/tool/images/resource/preview/login-complete-ko.svg")
GOOGLE = ("signin-assets.zip", "https://developers.google.com/static/identity/images/signin-assets.zip")
BEGIN, END = "/* 로그인 버튼 공식 규격 — 시작", "/* 로그인 버튼 공식 규격 — 끝 */"
CSS = BEGIN + """ (login-buttons.py가 넣는다. 손으로 고치지 않는다)
   카카오·구글이 정한 색·로고라 팔레트를 바꿔도 그대로 둔다.
   카카오 https://developers.kakao.com/docs/ko/kakaologin/design-guide
   구글 https://developers.google.com/identity/branding-guidelines (라이트 테마) */
.btn.kakao { background: #FEE500; color: rgba(0, 0, 0, .85); border-radius: 12px; }
.btn.google { background: #FFFFFF; color: #1F1F1F; border-radius: 12px; box-shadow: inset 0 0 0 1px #747775; font-weight: 500; gap: 10px; }
.btn.kakao img, .btn.google img { flex: none; width: 20px; height: 20px; object-fit: contain; }
""" + END


def die(msg):
    print(f"멈춤: {msg}", file=sys.stderr)
    sys.exit(1)


def read(item, folder):
    name, url = item
    if folder:
        f = pathlib.Path(folder) / name
        if not f.is_file():
            die(f"{f} 가 없습니다")
        return f.read_bytes()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=60) as r:
            return r.read()
    except Exception as e:  # 주소가 바뀌었거나 인터넷이 안 됨 — 비슷한 그림으로 대신하지 않는다
        die(f"{url} 을 받지 못했습니다({e}). 공식 안내 페이지에서 새 주소를 찾습니다 — 로고를 직접 그리지 않습니다")


def safe(svg, name):
    if re.search(r"<script|\bon\w+\s*=|(?:href|src)\s*=\s*[\"'](?!#|data:)", svg, re.I):
        die(f"{name} 안에 실행되거나 바깥을 부르는 내용이 있어 쓰지 않습니다")


def setup(out, folder):
    if not (out / "components.css").is_file():
        die(f"{out}/components.css 가 없습니다 — 2-1 그리기가 끝난 뒤에 부릅니다")
    from playwright.sync_api import sync_playwright
    kraw, graw = read(KAKAO, folder), read(GOOGLE, folder)
    ksvg = kraw.decode("utf-8")
    safe(ksvg, KAKAO[0])
    with zipfile.ZipFile(io.BytesIO(graw)) as z:
        names = [n for n in z.namelist() if n.endswith(".svg") and "Android + Web" in n and "Theme=Light" in n
                 and "Show text=No" in n and "Shape=Square" in n]
        if len(names) != 1:
            die(f"{GOOGLE[0]} 의 모양이 바뀌었습니다(라이트·글자 없음·사각 SVG {len(names)}개) — 공식 안내를 다시 읽습니다")
        gsvg = z.read(names[0]).decode("utf-8")
    safe(gsvg, names[0])
    kpath = re.search(r'<path[^>]*\bd="([^"]+)"', ksvg)  # 첫 path 가 말풍선 심볼, 다음이 글자
    mask = re.search(r'<mask[^>]*\bx="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"', gsvg)
    if not kpath or not mask:
        die("공식 파일에서 로고 자리를 찾지 못했습니다 — 파일 모양이 바뀌었으니 공식 안내를 다시 읽습니다")
    glogo = (f'<svg width="20" height="20" viewBox="{" ".join(mask.groups())}" fill="none" xmlns="http://www.w3.org/2000/svg">'
             + gsvg[gsvg.index("<mask"):])
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome")
        page = b.new_page(viewport={"width": 20, "height": 20}, device_scale_factor=8)
        page.set_content(ksvg)
        box = page.evaluate("(() => { const b = document.querySelector('path').getBBox(); return [b.x, b.y, b.width, b.height] })()")
        # 구글 로고의 그러데이션은 앱의 SVG 그리기가 지원하지 않는 방식이라 선명한 PNG(8배)로 옮긴다
        page.set_content(f"<style>body{{margin:0}}svg{{display:block}}</style>{glogo}")
        gpng = page.screenshot(omit_background=True)
        b.close()
    if not (0.8 < box[2] / box[3] < 1.25):
        die("카카오 심볼의 비율이 예상과 다릅니다 — 공식 파일의 첫 도형이 심볼인지 확인합니다")
    vb = " ".join(f"{v:.3f}".rstrip("0").rstrip(".") for v in box)
    files = {"kakao-symbol.svg": (f'<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="{vb}"><path d="{kpath[1]}" fill="#000000"/></svg>\n'.encode(), KAKAO, kraw),
             "google-g.png": (gpng, GOOGLE, graw)}
    brand = out / "assets" / "brand"
    brand.mkdir(parents=True, exist_ok=True)
    src = {}
    for n, (data, item, raw) in files.items():
        (brand / n).write_bytes(data)
        src[n] = {"from": item[1], "source_sha256": hashlib.sha256(raw).hexdigest(), "sha256": hashlib.sha256(data).hexdigest(),
                  "date": datetime.date.today().isoformat()}
    (brand / "source.json").write_text(json.dumps(src, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    css = out / "components.css"
    s = css.read_text(encoding="utf-8")
    s = s[:s.index(BEGIN)].rstrip("\n") + s[s.index(END) + len(END):] if BEGIN in s and END in s else s
    css.write_text(s.rstrip("\n") + "\n\n" + CSS + "\n", encoding="utf-8")
    print(f"로고: {brand} (kakao-symbol.svg · google-g.png · source.json)\n버튼 규칙: {css} (.btn.kakao · .btn.google)")


a = sys.argv[1:]
if a[:1] == ["sources"]:
    for n, u in (KAKAO, GOOGLE):
        print(f"{n}  {u}")
elif a[:1] == ["setup"] and len(a) >= 2:
    setup(pathlib.Path(a[1]), a[a.index("--from") + 1] if "--from" in a[:-1] else None)
else:
    print(__doc__)
    sys.exit(0 if not a or a[0] in ("-h", "--help") else 2)
