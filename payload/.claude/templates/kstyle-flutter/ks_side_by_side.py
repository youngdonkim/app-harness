#!/usr/bin/env python3
"""ks_side_by_side.py — 원본 HTML 화면과 옮긴 Flutter 화면을 나란히 놓은 페이지를 만든다. AI가 보고 보고하는 참고 그림이다.

**통과 기준이 아니다** — 픽셀 차이를 측정하지 않고, 차이로 막지 않는다(끝 코드는 늘 0, 아래 「시작 못 함」만 1).
통과 기준은 기계 검사(구조 누락 검사·오버플로·분석·라우터 테스트)이고, 디자인은 AI가 이 페이지와 폰에서 보고 보고한다.

쓰는 법 (프로젝트 맨 위에서):
  ① 앱 쪽 그림 — 화면마다 375 × 812(2배) 골든 그림을 다시 찍는다(통과 기준이 아니라 늘 --update-goldens):
       .claude/scripts/build-lock.sh fvm flutter test --flavor dev --tags golden --update-goldens test/kstyle/ks_goldens_test.dart
  ② 이 스크립트 — 원본 HTML을 같은 크기로 찍고(Playwright + Google Chrome) 둘을 나란히 놓는다:
       python3 .claude/templates/kstyle-flutter/ks_side_by_side.py [--only id1,id2]
  결과: mvp/kstyle/compare/index.html (왼쪽 원본 | 오른쪽 앱, 화면 순서대로). 메인은 이 페이지를 찍어 보고 원본과 다른 곳을 보고한다.

원본 HTML은 서체를 인터넷(@import)으로 받는다 — 인터넷이 없으면 원본 쪽 글꼴이 다르게 찍힌다.
앱 쪽은 첫 화면(812 높이)만 찍힌다 — 원본도 같은 높이만 찍는다. 시트·키보드처럼 움직임 뒤의 모습은 폰에서 본다.
시작 못 함(끝 코드 1): screens.json·ROUTES.md가 없음 · --only에 모르는 id · Playwright를 못 띄움.
"""
from __future__ import annotations

import argparse
import html
import json
import pathlib
import shutil
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True  # 템플릿 폴더(.claude/templates/)에 __pycache__를 남기지 않는다
from ks_prepare import parse_routes  # noqa: E402


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="원본 HTML | Flutter 골든 비교 페이지")
    ap.add_argument("--project", default=".")
    ap.add_argument("--goldens", default="test/kstyle/goldens")
    ap.add_argument("--out", default="mvp/kstyle/compare")
    ap.add_argument("--only", default="")
    a = ap.parse_args(argv)
    root = pathlib.Path(a.project).resolve()
    ks = root / "mvp" / "kstyle"
    try:
        screens = json.loads((ks / "out" / "screens.json").read_text(encoding="utf-8"))["screens"]
        rows = parse_routes((ks / "ROUTES.md").read_text(encoding="utf-8"))
    except FileNotFoundError as e:
        print(f"ks_side_by_side: 시작 못 함 — {e.filename}가 없습니다", file=sys.stderr)
        return 1
    only = [x for x in a.only.split(",") if x]
    known = {s["id"] for s in screens}
    bad = [x for x in only if x not in known]
    if bad:
        print(f"ks_side_by_side: 시작 못 함 — 모르는 화면 id: {', '.join(bad)}", file=sys.stderr)
        return 1
    todo = [s for s in screens if s["id"] in rows and not rows[s["id"]]["dropped"] and (not only or s["id"] in only)]

    out = root / a.out
    (out / "html").mkdir(parents=True, exist_ok=True)
    (out / "app").mkdir(parents=True, exist_ok=True)
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("ks_side_by_side: 시작 못 함 — Playwright가 없습니다(bash .claude/scripts/kstyle-tools-check.sh가 설치하는 명령을 알려 줍니다)", file=sys.stderr)
        return 1
    shot_fail = []
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(channel="chrome")
            pg = b.new_page(viewport={"width": 375, "height": 812}, device_scale_factor=2)
            for s in todo:
                src = ks / "out" / s["file"]
                try:
                    pg.goto(src.as_uri(), wait_until="networkidle", timeout=30000)
                    pg.screenshot(path=str(out / "html" / f"{s['id']}.png"))
                except Exception as e:  # 한 화면이 안 찍혀도 나머지는 찍는다
                    shot_fail.append(f"{s['id']} — {str(e).splitlines()[0]}")
            b.close()
    except Exception as e:
        print(f"ks_side_by_side: 시작 못 함 — 브라우저를 못 띄웠습니다: {str(e).splitlines()[0]}", file=sys.stderr)
        return 1

    no_golden = []
    cards = []
    for s in todo:
        g = root / a.goldens / f"{s['id']}.png"
        if g.exists():
            shutil.copyfile(g, out / "app" / f"{s['id']}.png")
        else:
            no_golden.append(s["id"])
        r = rows[s["id"]]
        app_img = f"<img src='app/{s['id']}.png' alt=''>" if g.exists() else "<p class=miss>앱 그림 없음 — 골든을 다시 찍습니다</p>"
        cards.append(
            f"<section><h2>{html.escape(s['id'])} <small>{html.escape(s.get('title', ''))} · <code>{html.escape(r['location'])}</code></small></h2>"
            f"<div class=pair><figure><img src='html/{s['id']}.png' alt=''><figcaption>원본 HTML</figcaption></figure>"
            f"<figure>{app_img}<figcaption>앱(Flutter)</figcaption></figure></div></section>"
        )
    page = f"""<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>비교 이미지 — 원본 HTML | 앱</title>
<style>body{{font-family:-apple-system,sans-serif;margin:24px;background:#f4f4f4;color:#222}}
.note{{background:#fff8e1;padding:12px 16px;border-radius:8px}}section{{margin:32px 0}}h2{{font-size:18px}}small{{color:#666;font-weight:400}}
.pair{{display:flex;gap:24px;align-items:flex-start}}figure{{margin:0}}img{{width:375px;border:1px solid #ddd;background:#fff}}
figcaption{{font-size:13px;color:#666;margin-top:4px}}.miss{{width:375px;height:120px;display:grid;place-items:center;background:#fff;border:1px dashed #bbb}}</style>
</head><body><h1>비교 이미지 — 왼쪽 원본 HTML | 오른쪽 앱</h1>
<p class=note>참고 그림입니다. 통과 기준이 아닙니다. 앱 쪽 그림은 위젯 테스트로 찍어 그림자·움직임·사진 그리기가 실제 폰과 조금 다를 수 있습니다.</p>
{''.join(cards)}</body></html>"""
    (out / "index.html").write_text(page, encoding="utf-8")
    print(f"ks_side_by_side: {out / 'index.html'} — 화면 {len(todo)}장")
    for x in no_golden:
        print(f"  살펴볼 것: {x} — 앱 골든 그림이 없습니다(ks_goldens_test.dart를 --update-goldens로 다시 돌립니다)")
    for x in shot_fail:
        print(f"  살펴볼 것: 원본을 못 찍음 — {x}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
