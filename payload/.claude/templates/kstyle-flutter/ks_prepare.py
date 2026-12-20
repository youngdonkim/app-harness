#!/usr/bin/env python3
"""ks_prepare.py — 3단계 ④ 이식 앞의 기계 준비. 사람·에이전트가 손으로 채우던 자리를 K-스타일 HTML과 ROUTES.md에서 만든다.

쓰는 법 (프로젝트 맨 위에서, mvp/kstyle/ROUTES.md를 쓴 뒤):
  python3 .claude/templates/kstyle-flutter/ks_prepare.py [--init] [--dry] [--project <폴더>]

하는 일 (차례대로 — ①에서 걸리면 아무것도 쓰지 않고 끝 코드 1):
  ① ROUTES.md 표 검사 — screens.json의 화면 id가 표에 빠짐없이 있나(주소 칸이 「없음」인 줄은 사람이 뺀 화면),
     여는 주소가 `/`로 시작하고 물음표 뒤는 `state=<영문 소문자>` 하나뿐인가, 기본 화면 줄의 경로 꼴이 여는 주소와 맞나.
  ② --init이면 골격 틀(lib/·test/의 *.template)을 프로젝트에 놓는다 — 이미 있는 파일은 덮지 않는다. `<앱>`은 pubspec 이름.
  ③ 토큰 — ks_tokens.py로 lib/core/design/kstyle/ks_tokens.g.dart를 다시 만든다(모르는 규칙이면 실패, 끝 코드 1).
  ④ 그림 — mvp/kstyle/out/assets/를 assets/kstyle/(모든 빌드)과 assets/kstyle_dev/(개발용 빌드만 — credits.json에 적힌
     파일과 photos/ 폴더 전부)로 나눠 복사하고, lib/shared/kstyle/ks_assets.g.dart(개발용 전용 그림 목록)를 쓴다.
     pubspec.yaml의 assets 줄·flutter_svg·cupertino_ui·서체 등록이 빠졌으면 「살펴볼 것」에 넣을 줄을 찍는다(pubspec은 고치지 않는다).
  ⑤ 아이콘 — 화면 HTML의 인라인 <svg>를 겹치지 않게 모아 lib/shared/kstyle/ks_icons.g.dart로(KsIcon('i03')로 쓴다).
  ⑥ 구조 목록 — 화면마다 글자·버튼·입력칸·그림을 뽑아 test/kstyle/ks_inventory.g.dart로(구조 덮임·넘침·라우터 테스트가 읽음).
     mvp/kstyle/port/allow.md의 「- <화면 id> · <글자나 버튼 이름>: 이유」 줄은 목록에서 뺀다 — 사람이 「앱에 없어도 된다」고
     정한 것만 적는다(자율 진행이면 AI가 근거를 대고 적고 줄 끝에 `(위임 — 사람 확인 아직)`).
  ⑦ 주소 모음 — 기본 화면의 경로 꼴을 lib/app/ks_paths.g.dart로.
  ⑧ 이식 재료 — mvp/kstyle/port/brief.md: 프로젝트 전용 CSS 규칙(out/components.css와 vendor 원본의 차이), 탭바,
     화면마다 body 클래스·여는 주소·구조 수·골격이 맡지 않는 클래스·아이콘·그림. 이식 지시서에 이 파일의 해당 줄을 싣는다.

끝 코드 0 = 끝(살펴볼 것이 있어도) · 1 = 시작 못 함(파일 없음·표 검사 실패·토큰 실패).
--dry: ①과 ③의 검사만 하고 아무것도 쓰지 않는다. 파이썬 기본 모듈만 쓴다.
"""
from __future__ import annotations

import argparse
import hashlib
import html
import json
import pathlib
import re
import shutil
import sys
from html.parser import HTMLParser

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True  # 틀 폴더(.claude/templates/)에 __pycache__를 남기지 않는다
import ks_tokens  # noqa: E402  (같은 폴더의 틀 스크립트)

STATE_RE = re.compile(r"^[a-z][a-z0-9-]*$")
DATA_STATES = {"empty", "loading", "error", "forbidden"}  # dev_state.dart의 DevState — 저장·조회 코드가 답한다

# 골격 부품(lib/shared/kstyle/)이 맡는 K-스타일 클래스 — 나머지는 이식 에이전트가 HTML·CSS를 보고 짠다
SKELETON_CLASSES = set("""page plain has-tab has-cta text-large appbar appbar-btn appbar-title tabbar tab cta block is-list
block-head h2 block-link row row-main row-title row-sub row-trail row-lead row-art row-date is-add is-done btn kakao google primary
secondary tint small full is-loading field label input field-msg is-error dim sheet photo thumb is-l is-3x4 is-1x1
is-16x9""".split())

INLINE = {"span", "strong", "em", "b", "i", "small", "sup", "sub", "mark", "abbr", "time", "code", "q", "s", "u", "bdi", "data"}
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
SKIP_TEXT = {"script", "style", "template", "noscript", "title", "head", "option"}
INTERACTIVE_ROLES = {"button", "switch", "checkbox", "radio", "tab", "link", "menuitem", "option"}
TEXT_INPUT_EXCLUDE = {"hidden", "checkbox", "radio", "submit", "button", "reset", "range", "file", "image", "color"}

LOOK: list[str] = []


def die(msg: str):
    print(f"ks_prepare: {msg}", file=sys.stderr)
    sys.exit(1)


def norm(s: str) -> str:
    return " ".join(html.unescape(s).replace("\u00a0", " ").split())


def dart_str(s: str) -> str:
    return "'" + s.replace("\\", "\\\\").replace("'", "\\'").replace("$", "\\$").replace("\n", "\\n") + "'"


def camel(name: str) -> str:
    parts = [p for p in re.split(r"[^A-Za-z0-9]+", name) if p]
    out = parts[0].lower() + "".join(p[:1].upper() + p[1:] for p in parts[1:])
    return ("s" + out) if out[:1].isdigit() else out


# ── HTML 읽기 ──────────────────────────────

class Screen(HTMLParser):
    """화면 HTML 한 장 — 글자 묶음·버튼·입력칸·그림·아이콘·클래스·탭바."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title, self.body_classes = "", []
        self.texts: list[tuple[str, list[str]]] = []
        self.buttons: list[str] = []
        self.inputs: list[str] = []
        self.images: list[tuple[str, str]] = []
        self.classes: set[str] = set()
        self.icons: list[tuple[str, str]] = []  # (svg 글, 쓰인 자리)
        self.tabs: list[dict] = []
        self._stack: list[dict] = []
        self._parts: list[str] = [""]
        self._in_body = self._in_title = False
        self._svg: list[str] | None = None
        self._svg_depth = 0
        self._inter: list[dict] = []
        self._tab: dict | None = None

    # 글자 묶음
    def _flush(self):
        parts = [norm(p) for p in self._parts if norm(p)]
        full = norm(" ".join(self._parts))
        if full:
            self.texts.append((full, parts))
        self._parts = [""]

    def _skip(self) -> bool:
        return any(e["skip"] for e in self._stack)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if self._svg is not None:
            self._svg.append(self.get_starttag_text())
            if tag not in VOID:
                self._svg_depth += 1
            return
        if tag == "title":
            self._in_title = True
        if tag == "body":
            self._in_body = True
            self.body_classes = (a.get("class") or "").split()
            return
        if not self._in_body:
            return
        cls = (a.get("class") or "").split()
        self.classes.update(cls)
        if tag == "svg":
            self._svg, self._svg_depth = [self.get_starttag_text()], 1
            return
        if tag == "br":
            self._parts.append("")
            self._parts[-2] += " "
            return
        if tag not in INLINE:
            self._flush()
        else:
            self._parts.append("")
        hidden = a.get("aria-hidden") == "true" or "hidden" in a
        el = {"tag": tag, "skip": tag in SKIP_TEXT or hidden, "cls": cls}
        if tag == "nav" and "tabbar" in cls:
            el["tabbar"] = True
        if tag == "a" and "tab" in cls and any(e.get("tabbar") for e in self._stack):
            self._tab = {"label": "", "href": a.get("href", ""), "current": a.get("aria-current") == "page", "icon": ""}
        if tag == "img":
            src = re.sub(r"^(\.\./)+", "", a.get("src", ""))
            src = re.sub(r"^assets/", "", src)
            self.images.append((src, norm(a.get("alt") or "")))
            if self._inter and not self._inter[-1]["text"]:
                self._inter[-1]["alt"] = self._inter[-1].get("alt") or norm(a.get("alt") or "")
            return
        if tag == "input":
            t = (a.get("type") or "text").lower()
            if t in TEXT_INPUT_EXCLUDE:
                if t != "hidden":
                    self.buttons.append(norm(a.get("aria-label") or a.get("value") or ""))
            else:
                self.inputs.append(a.get("id") or a.get("name") or a.get("placeholder") or t)
            return
        if tag in VOID:
            return
        if tag == "textarea":
            self.inputs.append(a.get("id") or a.get("name") or a.get("placeholder") or "textarea")
            el["skip"] = True  # 안의 글은 입력값
        interactive = (tag == "a" and "href" in a) or tag in ("button", "select", "summary") or (a.get("role") in INTERACTIVE_ROLES)
        if interactive:
            el["inter"] = True
            self._inter.append({"aria": norm(a.get("aria-label") or ""), "text": "", "first": "", "alt": ""})
            if tag == "select":
                el["skip"] = True
        self._stack.append(el)

    def handle_startendtag(self, tag, attrs):
        if self._svg is not None:
            self._svg.append(self.get_starttag_text())
            return
        self.handle_starttag(tag, attrs)
        if tag not in VOID and self._stack and self._stack[-1]["tag"] == tag:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        if self._svg is not None:
            self._svg.append(f"</{tag}>")
            self._svg_depth -= 1
            if self._svg_depth == 0:
                svg = norm("".join(self._svg))
                ctx = self._tab and "탭바" or (self._stack[-1]["cls"][0] if self._stack and self._stack[-1]["cls"] else (self._stack[-1]["tag"] if self._stack else "body"))
                self.icons.append((svg, ctx))
                if self._tab is not None:
                    self._tab["icon"] = svg
                self._svg = None
            return
        if tag == "title":
            self._in_title = False
            return
        if tag == "body":
            self._flush()
            self._in_body = False
            return
        if not self._in_body or tag in VOID:
            return
        # 짝이 맞는 가장 가까운 여는 태그까지 닫는다
        idx = next((i for i in range(len(self._stack) - 1, -1, -1) if self._stack[i]["tag"] == tag), None)
        if idx is None:
            return
        while len(self._stack) > idx:
            el = self._stack.pop()
            if el["tag"] not in INLINE:
                self._flush()
            else:
                self._parts.append("")
            if el.get("inter"):
                it = self._inter.pop()
                # 이름 = aria-label · 안의 첫 글자 묶음 · 그림 alt — 행 전체가 링크면 첫 글자(날짜·제목)로 찾는다
                self.buttons.append(it["aria"] or it["first"] or it["alt"])
            if el["tag"] == "a" and self._tab is not None and not any(e["tag"] == "a" for e in self._stack):
                self._tab["label"] = norm(self._tab["label"])
                self.tabs.append(self._tab)
                self._tab = None

    def handle_data(self, data):
        if self._svg is not None:
            self._svg.append(html.escape(data, quote=False))
            return
        if self._in_title:
            self.title += data
            return
        if not self._in_body:
            return
        if not self._skip():
            self._parts[-1] += data
        for it in self._inter:
            it["text"] += data
            if not it["first"] and norm(data) and not self._skip():
                it["first"] = norm(data)
        if self._tab is not None:
            self._tab["label"] += data


def read_screen(path: pathlib.Path) -> Screen:
    s = Screen()
    s.feed(path.read_text(encoding="utf-8"))
    s.close()
    s.title = norm(s.title)
    return s


# ── ROUTES.md ──────────────────────────────

def parse_routes(text: str):
    rows = {}
    header = None
    for line in text.splitlines():
        t = line.strip()
        if not t.startswith("|") or "채울 것" in t:
            continue
        cells = [c.strip() for c in t.strip("|").split("|")]
        if header is None and any("화면 id" in c for c in cells):
            header = cells
            continue
        if set(t) <= set("|-: "):
            continue
        sid = cells[0].replace("`", "").strip()
        if not re.fullmatch(r"[A-Za-z0-9][\w.\-]*", sid):
            continue
        pat = re.search(r"`([^`]+)`", cells[1] if len(cells) > 1 else "")
        loc = re.search(r"`([^`]+)`", cells[2] if len(cells) > 2 else "")
        rows[sid] = {
            "pattern": pat.group(1) if pat else (cells[1] if len(cells) > 1 else ""),
            "location": loc.group(1) if loc else (cells[2] if len(cells) > 2 else ""),
            "dropped": (cells[2] if len(cells) > 2 else "").replace("`", "").startswith("없음"),
            "note": cells[3] if len(cells) > 3 else "",
        }
    return rows


def pattern_matches(pattern: str, path: str) -> bool:
    ps = [p for p in pattern.split("/") if p]
    xs = [p for p in path.split("/") if p]
    return len(ps) == len(xs) and all(p.startswith(":") or p == x for p, x in zip(ps, xs))


def check_routes(screens, rows):
    errs = []
    by_id = {s["id"]: s for s in screens}
    for s in screens:
        if s["id"] not in rows:
            errs.append(f"{s['id']} — screens.json의 화면인데 ROUTES.md 표에 줄이 없습니다(뺀 화면이면 여는 주소 칸에 「없음(사람이 뺌)」)")
    for sid, r in rows.items():
        if sid not in by_id:
            LOOK.append(f"ROUTES.md의 {sid} — screens.json에 없는 화면 id")
            continue
        if r["dropped"]:
            continue
        loc = r["location"]
        if not loc.startswith("/"):
            errs.append(f"{sid} — 여는 주소가 `/`로 시작하지 않습니다: {loc or '(빈 칸)'}")
            continue
        path, _, query = loc.partition("?")
        state = None
        if query:
            m = re.fullmatch(r"state=([^&]+)", query)
            if not m or not STATE_RE.match(m.group(1)):
                errs.append(f"{sid} — 물음표 뒤는 `state=<영문 소문자>` 하나만 씁니다(새 ?ks= 를 만들지 않습니다): {loc}")
                continue
            state = m.group(1)
        r["path"], r["state"] = path, state
        s = by_id[sid]
        base = s.get("state_of")
        if base:
            if not state:
                LOOK.append(f"{sid} — K-스타일 상태 화면(state_of {base})인데 여는 주소에 ?state= 가 없습니다(실제로 눌러 가는 주소면 그대로 둠)")
            if base in rows and not rows[base]["dropped"] and rows[base]["location"].split("?")[0] != path:
                LOOK.append(f"{sid} — 기본 화면 {base}와 여는 주소의 경로가 다릅니다")
        else:
            pat = r["pattern"]
            if not pat.startswith("/"):
                errs.append(f"{sid} — 기본 화면 줄의 경로 꼴이 `/`로 시작하지 않습니다: {pat or '(빈 칸)'}")
            elif not pattern_matches(pat, path):
                errs.append(f"{sid} — 경로 꼴 {pat}이 여는 주소 {path}와 맞지 않습니다")
    return errs


# ── 쓰기 도우미 ──────────────────────────────

class Out:
    def __init__(self, root: pathlib.Path, dry: bool):
        self.root, self.dry, self.wrote = root, dry, []

    def write(self, rel: str, text: str):
        p = self.root / rel
        if p.exists() and (p.read_text(encoding="utf-8") == text or (rel.endswith(".dart") and ks_tokens.same_ignoring_format(p.read_text(encoding="utf-8"), text))):
            return
        if not self.dry:
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(text, encoding="utf-8")
        self.wrote.append(rel)


def css_blocks(css: str):
    """components.css를 맨 위 규칙 단위로 — {선택자: 본문}. @keyframes 같은 블록은 통째로 한 덩어리."""
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    out, depth, start, sel_start = {}, 0, 0, 0
    i = 0
    while i < len(css):
        ch = css[i]
        if ch == "{":
            if depth == 0:
                start = i
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                sel = " ".join(css[sel_start:start].split())
                body = " ".join(css[start + 1:i].split())
                out[sel] = (out[sel] + " | " + body) if sel in out else body
                sel_start = i + 1
        i += 1
    return out


def components_diff(project_css: pathlib.Path, vendor_css: pathlib.Path) -> list[str]:
    if not project_css.exists():
        return ["(out/components.css 없음)"]
    if not vendor_css.exists():
        LOOK.append(f"vendor 원본 {vendor_css}가 없어 프로젝트 전용 CSS 규칙을 못 뽑았습니다")
        return ["(vendor 원본 없음 — 비교 못 함)"]
    p, v = css_blocks(project_css.read_text(encoding="utf-8")), css_blocks(vendor_css.read_text(encoding="utf-8"))
    lines = []
    for sel, body in p.items():
        if sel not in v:
            lines.append(f"더함 — {sel} {{ {body} }}")
        elif v[sel] != body:
            lines.append(f"바꿈 — {sel} {{ {body} }}   (원본: {{ {v[sel]} }})")
    for sel in v:
        if sel not in p:
            lines.append(f"뺌 — {sel}")
    return lines


# ── 본 차례 ──────────────────────────────

def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="K-스타일 HTML → Flutter 이식 준비")
    ap.add_argument("--project", default=".")
    ap.add_argument("--init", action="store_true", help="골격 틀(lib/·test/)을 놓는다 — 이미 있는 파일은 덮지 않음")
    ap.add_argument("--dry", action="store_true")
    ap.add_argument("--vendor", default=".claude/vendor/k-style-ui-ux/core/foundation/components.css")
    a = ap.parse_args(argv)
    root = pathlib.Path(a.project).resolve()
    ks = root / "mvp" / "kstyle"
    out_dir = ks / "out"
    sj = out_dir / "screens.json"
    if not sj.exists():
        die("mvp/kstyle/out/screens.json이 없습니다 — 2단계 결과를 가져옵니다(kstyle-run.mjs import)")
    routes_md = ks / "ROUTES.md"
    if not routes_md.exists():
        die("mvp/kstyle/ROUTES.md가 없습니다 — 3-kstyle-port.md ②로 먼저 씁니다")
    screens = json.loads(sj.read_text(encoding="utf-8"))["screens"]
    rows = parse_routes(routes_md.read_text(encoding="utf-8"))
    if not rows:
        die("ROUTES.md 표에서 화면 줄을 못 읽었습니다")

    # ① 표 검사
    errs = check_routes(screens, rows)
    if errs:
        print("ks_prepare: ROUTES.md 표 검사에 걸려 아무것도 쓰지 않았습니다 — 고친 뒤 다시 돌립니다", file=sys.stderr)
        for e in errs:
            print(f"  - {e}", file=sys.stderr)
        return 1

    # ③ 토큰(검사 겸)
    try:
        tokens_text = ks_tokens.build(out_dir, "mvp/kstyle/out")
    except ks_tokens.TokenError as e:
        die(f"토큰 실패 — {e}")
    for w in dict.fromkeys(ks_tokens.WARNINGS):
        LOOK.append(w)
    if a.dry:
        print("ks_prepare: 검사 통과(--dry — 아무것도 쓰지 않음)")
        for l in LOOK:
            print(f"  살펴볼 것: {l}")
        return 0

    o = Out(root, False)
    pubspec = (root / "pubspec.yaml").read_text(encoding="utf-8") if (root / "pubspec.yaml").exists() else ""
    m = re.search(r"^name:\s*([a-z0-9_]+)", pubspec, re.M)
    app = m.group(1) if m else None

    # ② 골격 틀
    placed, kept = [], []
    if a.init:
        if not app:
            die("--init: pubspec.yaml의 name을 못 읽었습니다 — 3-0 바닥 깔기를 먼저 합니다")
        for t in sorted(HERE.rglob("*.template")):
            rel = t.relative_to(HERE)
            if rel.parts[0] not in ("lib", "test") and rel.name != "dart_test.yaml.template":
                continue
            dst = root / str(rel)[: -len(".template")]
            if dst.exists():
                kept.append(str(dst.relative_to(root)))
                continue
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_text(t.read_text(encoding="utf-8").replace("<앱>", app), encoding="utf-8")
            placed.append(str(dst.relative_to(root)))

    o.write("lib/core/design/kstyle/ks_tokens.g.dart", tokens_text)

    # 화면 읽기
    parsed = {}
    for s in screens:
        f = out_dir / s["file"]
        if not f.exists():
            LOOK.append(f"{s['id']} — 화면 파일이 없습니다: {s['file']}")
            continue
        parsed[s["id"]] = read_screen(f)

    # ④ 그림
    credits = []
    if (out_dir / "credits.json").exists():
        try:
            credits = json.loads((out_dir / "credits.json").read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            LOOK.append("credits.json을 못 읽었습니다 — photos/ 폴더만 개발용 전용으로 나눕니다")
    credited = {re.sub(r"^assets/", "", c.get("file", "")) for c in credits if isinstance(c, dict)}
    src_assets = out_dir / "assets"
    common_dirs, dev_dirs, dev_only = set(), set(), set()
    want_files = set()
    if src_assets.exists():
        for f in sorted(p for p in src_assets.rglob("*") if p.is_file() and p.name != ".DS_Store"):
            rel = f.relative_to(src_assets).as_posix()
            is_dev = rel in credited or rel.startswith("photos/")
            base = "assets/kstyle_dev" if is_dev else "assets/kstyle"
            dst = root / base / rel
            want_files.add(dst)
            (dev_dirs if is_dev else common_dirs).add(f"{base}/{pathlib.PurePosixPath(rel).parent.as_posix()}/".replace("/./", "/"))
            if is_dev:
                dev_only.add(rel)
            if not dst.exists() or dst.read_bytes() != f.read_bytes():
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(f, dst)
                o.wrote.append(str(dst.relative_to(root)))
    for base in ("assets/kstyle", "assets/kstyle_dev"):
        for f in (root / base).rglob("*") if (root / base).exists() else []:
            if f.is_file() and f not in want_files:
                f.unlink()
                o.wrote.append(f"(지움) {f.relative_to(root)}")
    o.write("lib/shared/kstyle/ks_assets.g.dart", "\n".join([
        "// 생성 파일 — ks_prepare.py가 mvp/kstyle/out/assets/와 credits.json에서 만든다. 손으로 고치지 않는다.",
        "",
        "/// 개발용 빌드에만 들어가는 그림(K-스타일이 검토용으로 가져온 사진 — 저작권 미확인).",
        "/// 실서비스 빌드에는 이 파일들이 실리지 않고(pubspec `flavors: [dev]`), KsPhoto가 자리 그림을 그린다.",
        "const ksDevOnlyAssets = <String>{",
        *[f"  {dart_str(r)}," for r in sorted(dev_only)],
        "};",
        "",
    ]))
    need = [f"    - {d}" for d in sorted(common_dirs)] + [f"    - path: {d}\n      flavors:\n        - dev" for d in sorted(dev_dirs)]
    miss_assets = [d for d in sorted(common_dirs) if not re.search(rf"^\s*-\s*{re.escape(d)}\s*$", pubspec, re.M)]
    miss_assets += [d for d in sorted(dev_dirs) if not re.search(rf"path:\s*{re.escape(d)}\s*\n\s*flavors:\s*\n\s*-\s*dev\b", pubspec)]
    if miss_assets:
        LOOK.append("pubspec.yaml `flutter: assets:`에 이 줄이 필요합니다(개발용 전용은 flavors: [dev]):\n" + "\n".join(need))
    if pubspec and not re.search(r"^\s+flutter_svg:", pubspec, re.M):
        LOOK.append("pubspec.yaml에 flutter_svg가 없습니다 — `fvm flutter pub add flutter_svg`(K-스타일 그림·아이콘이 SVG)")
    if pubspec and not re.search(r"^\s+cupertino_ui:", pubspec, re.M):
        LOOK.append("pubspec.yaml에 cupertino_ui가 없습니다 — `fvm flutter pub add cupertino_ui`(ks_theme의 화면 전환이 씀, Flutter 3.50~)")
    fam = re.search(r"const KsTokens\(.*?font: '([^']+)'", tokens_text, re.S)
    if fam and pubspec and not re.search(rf"family:\s*['\"]?{re.escape(fam.group(1))}['\"]?\s*$", pubspec, re.M):
        LOOK.append(f"서체 「{fam.group(1)}」가 pubspec.yaml fonts에 없습니다 — 서체 파일을 assets/fonts/에 넣고 등록합니다(출처: ks_tokens.g.dart의 ksFontImports)")

    # ⑤ 아이콘
    icon_ids, icon_use = {}, {}
    for sid, sc in parsed.items():
        for svg, ctx in sc.icons:
            if svg not in icon_ids:
                icon_ids[svg] = f"i{len(icon_ids) + 1:02d}"
            icon_use.setdefault(icon_ids[svg], set()).add(f"{sid}:{ctx}")
    o.write("lib/shared/kstyle/ks_icons.g.dart", "\n".join([
        "// 생성 파일 — ks_prepare.py가 K-스타일 화면 HTML의 인라인 <svg>를 모아 만든다. 손으로 고치지 않는다.",
        "// 어느 화면 어디에 쓰였는지는 mvp/kstyle/port/brief.md 「아이콘」. `KsIcon('i03')`로 그린다(색은 currentColor).",
        "// ignore_for_file: lines_longer_than_80_chars",
        "",
        "const ksIcons = <String, String>{",
        *[f"  {dart_str(i)}: {dart_str(svg)}," for svg, i in icon_ids.items()],
        "};",
        "",
    ]))

    # ⑥ 구조 목록 · ⑦ 주소 모음
    allow: dict[str, set[str]] = {}
    allow_md = ks / "port" / "allow.md"
    if allow_md.exists():
        for line in allow_md.read_text(encoding="utf-8").splitlines():
            # `- <화면 id> · <글자>: 이유` — 글자와 이유는 「쌍점+공백」으로 가른다(글자 속 「9:00」 같은 쌍점은 그대로).
            # 글자 속에 「쌍점+공백」까지 있으면 글자를 백틱으로 감싼다. 「」는 글자의 일부로 본다(벗기지 않는다).
            m = re.match(r"^\s*[-*]\s*`?([\w.\-]+)`?\s*·\s*(`[^`]+`|.+?)\s*:\s+\S", line)
            if m:
                allow.setdefault(m.group(1), set()).add(norm(m.group(2).strip("`")))
    allowed_hits = 0
    inv = []
    for s in screens:
        r = rows.get(s["id"])
        sc = parsed.get(s["id"])
        if not r or r["dropped"] or sc is None:
            continue
        skip = allow.get(s["id"], set())
        kept_texts = [(f, ps) for f, ps in sc.texts if f not in skip]
        kept_buttons = [b for b in sc.buttons if b not in skip or not b]
        allowed_hits += len(sc.texts) - len(kept_texts) + len(sc.buttons) - len(kept_buttons)
        texts = ", ".join(f"KsInvText({dart_str(f)}, [{', '.join(dart_str(p) for p in ps)}])" for f, ps in kept_texts)
        inv.append("\n".join([
            "  KsInvScreen(",
            f"    id: {dart_str(s['id'])},",
            f"    location: {dart_str(r['location'])},",
            f"    textLarge: {'true' if 'text-large' in sc.body_classes else 'false'},",
            f"    texts: [{texts}],",
            f"    buttons: [{', '.join(dart_str(b) for b in kept_buttons)}],",
            f"    inputs: [{', '.join(dart_str(i) for i in sc.inputs)}],",
            f"    images: [{', '.join(dart_str(src) for src, _ in sc.images)}],",
            "  ),",
        ]))
    o.write("test/kstyle/ks_inventory.g.dart", "\n".join([
        "// 생성 파일 — ks_prepare.py가 K-스타일 화면 HTML과 mvp/kstyle/ROUTES.md에서 만든다. 손으로 고치지 않는다.",
        "// 화면마다 원본에 있는 글자 묶음·버튼 이름·입력칸·그림. 구조 덮임·넘침·라우터 테스트가 읽는다.",
        "// ignore_for_file: lines_longer_than_80_chars",
        "",
        "/// 글자 묶음 하나 — [full]은 묶음 전체, [parts]는 굵게·색 등 안쪽 글자 단위로 끊은 조각.",
        "class KsInvText {",
        "  const KsInvText(this.full, this.parts);",
        "  final String full;",
        "  final List<String> parts;",
        "}",
        "",
        "/// 원본 화면 하나.",
        "class KsInvScreen {",
        "  const KsInvScreen({required this.id, required this.location, required this.textLarge, required this.texts, required this.buttons, required this.inputs, required this.images});",
        "  final String id;",
        "  /// ROUTES.md의 여는 주소(경로 + `?state=`).",
        "  final String location;",
        "  /// 원본 `<body class=\"text-large\">` — 큰 글자 화면.",
        "  final bool textLarge;",
        "  final List<KsInvText> texts;",
        "  /// 누르는 것마다 이름(aria-label·글자·그림 alt). 이름이 없으면 빈 글자.",
        "  final List<String> buttons;",
        "  final List<String> inputs;",
        "  /// 그림 파일(K-스타일 assets/ 기준 경로).",
        "  final List<String> images;",
        "}",
        "",
        "const ksInventory = <KsInvScreen>[",
        *inv,
        "];",
        "",
    ]))
    path_lines = []
    for s in screens:
        r = rows.get(s["id"])
        if not r or r["dropped"] or s.get("state_of"):
            continue
        path_lines += [f"  /// {s['id']} — {norm(s.get('title', ''))}", f"  static const {camel(s['id'])} = {dart_str(r['pattern'])};"]
    o.write("lib/app/ks_paths.g.dart", "\n".join([
        "// 생성 파일 — ks_prepare.py가 mvp/kstyle/ROUTES.md 「경로 꼴」에서 만든다. 손으로 고치지 않는다.",
        "// 라우터(router.dart)와 화면이 주소를 글자로 다시 쓰지 않고 이 이름을 쓴다.",
        "",
        "abstract final class KsPaths {",
        *path_lines,
        "}",
        "",
    ]))

    # ⑧ 이식 재료
    diff = components_diff(out_dir / "components.css", root / a.vendor)
    tabs = next((sc.tabs for sc in parsed.values() if sc.tabs), [])
    file_to_id = {pathlib.PurePosixPath(s["file"]).name: s["id"] for s in screens}
    b = ["# 이식 재료 (ks_prepare.py가 만듦 — 손으로 고치지 않는다)", "",
         "이식 지시서에 이 파일의 해당 화면 줄과 「프로젝트 전용 CSS 규칙」·「탭바」를 싣는다. 값은 `ks_tokens.g.dart`, 부품은 `lib/shared/kstyle/`.", "",
         "## 프로젝트 전용 CSS 규칙", "",
         "K-스타일이 이 프로젝트에서 `components.css`에 더하거나 바꾼 규칙이다(vendor 원본과의 차이). 골격 부품은 원본 규칙만 옮겼으니, 이 규칙이 닿는 화면은 이식 에이전트가 반영한다.", ""]
    b += [f"- `{l}`" for l in diff] or ["- 없음"]
    b += ["", "## 탭바", ""]
    if tabs:
        b += ["| 차례 | 이름 | 가는 화면 | 여는 주소 | 아이콘 |", "|---|---|---|---|---|"]
        for n, t in enumerate(tabs, 1):
            tid = file_to_id.get(pathlib.PurePosixPath(t["href"]).name, "?")
            loc = rows.get(tid, {}).get("location", "?")
            b.append(f"| {n} | {t['label']} | {tid} | `{loc}` | {icon_ids.get(t['icon'], '-')} |")
    else:
        b.append("- 화면 HTML에 탭바가 없습니다.")
    b += ["", "## 화면", ""]
    for s in screens:
        sc, r = parsed.get(s["id"]), rows.get(s["id"], {})
        if sc is None or r.get("dropped"):
            continue
        extra = sorted(c for c in sc.classes if c not in SKELETON_CLASSES)
        ics = sorted({icon_ids[svg] for svg, _ in sc.icons})
        dev_imgs = sorted({src for src, _ in sc.images if src in dev_only})
        st = r.get("state")
        b += [f"### {s['id']} — {sc.title}", "",
              f"- 원본: `mvp/kstyle/out/{s['file']}` · body 클래스: {' '.join(sc.body_classes) or '없음'}",
              f"- 여는 주소: `{r.get('location')}`" + (f" — `?state={st}`는 " + ("저장·조회 코드가 답하는 상태(devStateProvider)" if st in DATA_STATES else "화면이 읽는 모습(devViewProvider)") if st else ""),
              f"- 구조: 글자 묶음 {len(sc.texts)} · 버튼 {len(sc.buttons)} · 입력칸 {len(sc.inputs)} · 그림 {len(sc.images)}",
              f"- 골격이 맡지 않는 클래스(직접 짠다): {' '.join(extra) or '없음'}",
              f"- 아이콘: {' '.join(ics) or '없음'}" + (f" · 개발용 전용 사진: {' '.join(dev_imgs)}" if dev_imgs else ""), ""]
    b += ["## 아이콘", "", "| id | 쓰인 자리(화면:자리) |", "|---|---|"]
    for i, uses in sorted(icon_use.items()):
        b.append(f"| {i} | {' · '.join(sorted(uses)[:6])}{' …' if len(uses) > 6 else ''} |")
    b += ["", "## 그림", "",
          f"- 모든 빌드: `assets/kstyle/` — {len(want_files) - len(dev_only)}개",
          f"- 개발용 빌드만: `assets/kstyle_dev/` — {len(dev_only)}개(credits.json·photos/). 실서비스 빌드에는 KsPhoto가 자리 그림을 그린다.", ""]
    o.write("mvp/kstyle/port/brief.md", "\n".join(b))

    # 생성한 Dart 파일과 새로 놓은 골격 틀의 형식을 프로젝트 형식대로(CI 형식 검사)
    fmt_err = ks_tokens.dart_format([root / w for w in o.wrote + placed if w.endswith(".dart")])
    if fmt_err:
        LOOK.append(fmt_err)

    # 보고
    if allow:
        print(f"  allow.md: 구조 목록에서 뺀 것 {allowed_hits}개(사람이 「앱에 없어도 된다」고 정한 것)")
    print(f"ks_prepare: 끝 — 화면 {len(inv)}장 · 아이콘 {len(icon_ids)}개 · 그림 {len(want_files)}개(개발용 전용 {len(dev_only)}) · 프로젝트 전용 CSS 규칙 {len([d for d in diff if not d.startswith('(')])}개")
    if a.init:
        print(f"  골격 틀: 놓음 {len(placed)} · 이미 있어 그대로 {len(kept)}")
    for w in o.wrote[:40]:
        print(f"  씀: {w}")
    if len(o.wrote) > 40:
        print(f"  … 그 밖 {len(o.wrote) - 40}개")
    for l in LOOK:
        print(f"  살펴볼 것: {l}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
