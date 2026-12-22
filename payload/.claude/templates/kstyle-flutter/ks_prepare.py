#!/usr/bin/env python3
"""ks_prepare.py — 3단계 ④ 이식 앞의 기계 준비. 사람·에이전트가 손으로 채우던 항목을 K-스타일 HTML과 ROUTES.md에서 만든다.

쓰는 법 (프로젝트 맨 위에서, mvp/kstyle/ROUTES.md를 쓴 뒤):
  python3 .claude/templates/kstyle-flutter/ks_prepare.py [--init] [--dry] [--project <폴더>]

하는 일 (순서대로 — ①에서 걸리면 아무것도 쓰지 않고 끝 코드 1):
  ① ROUTES.md 표 검사 — screens.json의 화면 id가 표에 빠짐없이 있나(주소 열이 「없음」인 줄은 사람이 뺀 화면),
     URL이 `/`로 시작하고 물음표 뒤는 `state=<영문 소문자>` 하나뿐인가, 기본 화면 줄의 경로 형식이 URL과 맞나.
  ② --init이면 기본 구조 템플릿(lib/·test/의 *.template)을 프로젝트에 놓는다 — 이미 있는 파일은 덮지 않는다. `<앱>`은 pubspec 이름.
  ③ 토큰 — ks_tokens.py로 lib/core/design/kstyle/ks_tokens.g.dart를 다시 만든다(모르는 규칙이면 실패, 끝 코드 1).
  ④ 그림 — mvp/kstyle/out/assets/를 assets/kstyle/(모든 빌드)과 assets/kstyle_dev/(개발용 빌드만 — credits.json에 적힌
     파일과 photos/ 폴더 전부)로 나눠 복사하고, lib/shared/kstyle/ks_assets.g.dart(개발용 전용 그림 목록)를 쓴다.
     pubspec.yaml의 assets 줄·flutter_svg·cupertino_ui·서체 등록이 빠졌으면 「살펴볼 것」에 넣을 줄을 찍는다(pubspec은 고치지 않는다).
  ⑤ 아이콘 — 화면 HTML의 인라인 <svg>를 겹치지 않게 모아 lib/shared/kstyle/ks_icons.g.dart로(KsIcon('i03')로 쓴다).
  ⑥ 구조 목록 — 화면마다 글자·버튼·입력 필드·그림을 뽑아 test/kstyle/ks_inventory.g.dart로(구조 누락 검사·오버플로·라우터 테스트가 읽음).
     mvp/kstyle/port/allow.md의 「- <화면 id> · <글자·버튼 이름·그림 경로>: 이유」 줄은 목록에서 뺀다 — 사람이 「앱에 없어도 된다」고
     정한 것만 적는다(자율 진행이면 AI가 근거를 대고 적고 줄 끝에 `(위임 — 사람 확인 아직)`).
     이동 목록 — 누르는 것마다 「화면 id · 버튼 이름 · 가는 화면 id(또는 외부 주소)」를 test/kstyle/ks_links.g.dart로(이동 테스트가
     읽음). 가는 곳은 href·formaction·폼 action·data-*·onclick에 적힌 `<화면>.html`이나 외부 주소에서 읽는다.
     mvp/kstyle/port/links.md의 「- <화면 id> · <버튼 이름>: 이유」 줄은 예외로 표시한다(allow.md와 같은 형식).
     뒤로 가기만 예외면 버튼 이름 뒤에 「 · 뒤로」를 붙인다.
  ⑦ 라우트 상수 — 기본 화면의 경로 형식을 lib/app/ks_paths.g.dart로.
  ⑧ 이식 재료 — mvp/kstyle/port/brief.md: 프로젝트 전용 CSS 규칙(out/components.css와 vendor 원본의 차이), 탭바,
     화면마다 body 클래스·URL·구조 수·기본 구조가 맡지 않는 클래스·아이콘·그림. 이식 지시서에 이 파일의 해당 줄을 포함한다.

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
sys.dont_write_bytecode = True  # 템플릿 폴더(.claude/templates/)에 __pycache__를 남기지 않는다
import ks_tokens  # noqa: E402  (같은 폴더의 템플릿 스크립트)

STATE_RE = re.compile(r"^[a-z][a-z0-9-]*$")
DATA_STATES = {"empty", "loading", "error", "forbidden"}  # dev_state.dart의 DevState — 저장·조회 코드가 답한다

# 기본 컴포넌트(lib/shared/kstyle/)가 맡는 K-스타일 클래스 — 나머지는 이식 에이전트가 HTML·CSS를 보고 짠다
SKELETON_CLASSES = set("""page plain has-tab has-cta text-large appbar appbar-btn appbar-title tabbar tab cta block is-list
block-head h2 block-link row row-main row-title row-sub row-trail row-lead row-art row-date is-add is-done btn kakao google primary
secondary tint small full is-loading field label input field-msg is-error dim sheet photo thumb is-l is-3x4 is-1x1
is-16x9""".split())

INLINE = {"span", "strong", "em", "b", "i", "small", "sup", "sub", "mark", "abbr", "time", "code", "q", "s", "u", "bdi", "data"}
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
SKIP_TEXT = {"script", "style", "template", "noscript", "title", "head", "option"}
INTERACTIVE_ROLES = {"button", "switch", "checkbox", "radio", "tab", "link", "menuitem", "option"}
TEXT_INPUT_EXCLUDE = {"hidden", "checkbox", "radio", "submit", "button", "reset", "range", "file", "image", "color"}

# 누르면 가는 곳 — 이동 목록
PAGE_RE = re.compile(r"([\w.\-]+)\.html(?=$|[?#'\"\s)])")
OUTSIDE_RE = re.compile(r"(?:https?:)?//[^\s'\"]+|(?:mailto|tel|sms|intent|market):[^\s'\"]+")
BACK_SUFFIX = " · 뒤로"  # links.md에서 뒤로 가기만 예외인 줄
SCRIPT_GO_RE = re.compile(r"location(?:\.href)?\s*=[^=]|location\.(?:assign|replace)\s*\(|window\.open\s*\(")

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


def read_allow(path: pathlib.Path) -> dict[tuple[str, str], str]:
    """`- <화면 id> · <글자>: 이유` 줄 — {(화면 id, 글자): 이유}. 이유가 없는 줄은 인정하지 않고 「살펴볼 것」으로 알린다."""
    out: dict[tuple[str, str], str] = {}
    if not path.exists():
        return out
    for line in path.read_text(encoding="utf-8").splitlines():
        # 글자와 이유는 「쌍점+공백」으로 구분한다(글자 속 「9:00」 같은 쌍점은 그대로).
        # 글자 속에 「쌍점+공백」까지 있으면 글자를 백틱으로 감싼다. 「」는 글자의 일부로 본다(벗기지 않는다).
        m = re.match(r"^\s*[-*]\s*`?([\w.\-]+)`?\s*·\s*(`[^`]+`|.+?)\s*:\s+(\S.*)$", line)
        if m:
            out[(m.group(1), norm(m.group(2).strip("`")))] = m.group(3).strip()
        elif re.match(r"^\s*[-*]\s*`?[\w.\-]+`?\s*·", line):
            LOOK.append(f"{path.name} — 이유가 없어 인정하지 않은 줄: {line.strip()}")
    return out


def go_target(a: dict) -> str | None:
    """누르면 가는 곳 — `<화면>.html`의 화면 파일 이름이나 외부 주소. 위치 이동(`#…`)이나 갈 곳이 없으면 None."""
    for key in ["href", "formaction", "onclick", *sorted(k for k in a if k.startswith("data-"))]:
        v = (a.get(key) or "").strip()
        # data-*는 그림 주소 같은 다른 값일 수 있어 화면 파일만 본다.
        out = None if key.startswith("data-") else OUTSIDE_RE.search(v) if key == "onclick" else OUTSIDE_RE.match(v)
        if out:
            return out.group(0)
        page = PAGE_RE.search(v)
        if page:
            return page.group(1) + ".html"
    return None


# ── HTML 읽기 ──────────────────────────────

class Screen(HTMLParser):
    """화면 HTML 한 장 — 텍스트 그룹·버튼·입력 필드·그림·아이콘·클래스·탭바."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title, self.body_classes = "", []
        self.texts: list[tuple[str, list[str]]] = []
        self.buttons: list[str] = []
        self.links: list[dict] = []  # 이동 목록 — {name, to, off, tab}
        self.scripts: list[str] = []
        self.script_go = False  # 화면 안 스크립트가 화면을 옮기나
        self.inputs: list[str] = []
        self.hints: list[str] = []  # 입력 필드의 안내 글(placeholder)
        self.images: list[tuple[str, str]] = []
        self.classes: set[str] = set()
        self.icons: list[tuple[str, str]] = []  # (svg 글, 쓰인 위치)
        self.tabs: list[dict] = []
        self._stack: list[dict] = []
        self._parts: list[str] = [""]
        self._in_body = self._in_title = False
        self._svg: list[str] | None = None
        self._svg_depth = 0
        self._inter: list[dict] = []
        self._go: list[dict] = []
        self._in_script = False
        self._tab: dict | None = None

    # 텍스트 그룹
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
        if tag == "script":
            self._in_script = True
            if a.get("src"):
                self.scripts.append(re.sub(r"^(\.\./)+", "", a["src"]))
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
        if tag == "form":
            el["form"] = go_target({"href": a.get("action")})
        to = go_target(a) if tag not in ("form", "img", "source") else None
        if to is None and (tag == "button" or tag == "input") and (a.get("type") or ("submit" if tag == "button" else "")).lower() == "submit":
            to = next((e["form"] for e in reversed(self._stack) if "form" in e), None)
        if a.get("placeholder"):
            self.hints.append(norm(a["placeholder"]))
        off = a.get("aria-disabled") == "true" or "disabled" in a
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
            for it in self._go:
                it["alt"] = it["alt"] or norm(a.get("alt") or "")
            return
        if tag == "input":
            t = (a.get("type") or "text").lower()
            if t in TEXT_INPUT_EXCLUDE:
                if t != "hidden":
                    self.buttons.append(norm(a.get("aria-label") or a.get("value") or ""))
                    if to and not hidden and not self._skip():
                        self.links.append({"name": self.buttons[-1], "to": to, "off": off, "tab": False})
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
        if to and not el["skip"] and not self._skip():
            el["go"] = True
            self._go.append({"aria": norm(a.get("aria-label") or ""), "first": "", "alt": "", "to": to, "off": off, "tab": any(e.get("tabbar") for e in self._stack)})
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
        if tag == "script":
            self._in_script = False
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
                # 이름 = aria-label · 안의 첫 텍스트 그룹 · 그림 alt — 행 전체가 링크면 첫 글자(날짜·제목)로 찾는다
                self.buttons.append(it["aria"] or it["first"] or it["alt"])
            if el.get("go"):
                it = self._go.pop()
                self.links.append({"name": it["aria"] or it["first"] or it["alt"], "to": it["to"], "off": it["off"], "tab": it["tab"]})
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
        if self._in_script and SCRIPT_GO_RE.search(data):
            self.script_go = True
        if not self._in_body:
            return
        if not self._skip():
            self._parts[-1] += data
        for it in self._inter:
            it["text"] += data
            if not it["first"] and norm(data) and not self._skip():
                it["first"] = norm(data)
        for it in self._go:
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
            errs.append(f"{s['id']} — screens.json의 화면인데 ROUTES.md 표에 줄이 없습니다(뺀 화면이면 URL 열에 「없음(사람이 뺌)」)")
    for sid, r in rows.items():
        if sid not in by_id:
            LOOK.append(f"ROUTES.md의 {sid} — screens.json에 없는 화면 id")
            continue
        if r["dropped"]:
            continue
        loc = r["location"]
        if not loc.startswith("/"):
            errs.append(f"{sid} — URL이 `/`로 시작하지 않습니다: {loc or '(빈 값)'}")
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
                LOOK.append(f"{sid} — K-스타일 상태 화면(state_of {base})인데 URL에 ?state= 가 없습니다(실제로 눌러 가는 주소면 그대로 둠)")
            if base in rows and not rows[base]["dropped"] and rows[base]["location"].split("?")[0] != path:
                LOOK.append(f"{sid} — 기본 화면 {base}와 URL의 경로가 다릅니다")
        else:
            pat = r["pattern"]
            if not pat.startswith("/"):
                errs.append(f"{sid} — 기본 화면 줄의 경로 형식이 `/`로 시작하지 않습니다: {pat or '(빈 값)'}")
            elif not pattern_matches(pat, path):
                errs.append(f"{sid} — 경로 형식 {pat}이 URL {path}와 맞지 않습니다")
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
    """components.css를 맨 위 규칙 단위로 — {선택자: 본문}. @keyframes 같은 블록은 전체가 한 항목."""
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
            lines.append(f"추가 — {sel} {{ {body} }}")
        elif v[sel] != body:
            lines.append(f"변경 — {sel} {{ {body} }}   (원본: {{ {v[sel]} }})")
    for sel in v:
        if sel not in p:
            lines.append(f"제외 — {sel}")
    return lines


# ── 이동 목록 ──────────────────────────────

def squeeze(s: str) -> str:
    return re.sub(r"\s+", "", s)


def build_links(screens, rows, parsed, allow, ks: pathlib.Path, out_dir: pathlib.Path):
    """누르는 것마다 가는 곳(ks_links.g.dart). 자기 화면으로 가는 링크는 옮겨 가는 것이 아니라 뺀다."""
    by_id = {s["id"]: s for s in screens}
    file_to_id = {pathlib.PurePosixPath(s["file"]).name: s["id"] for s in screens}
    live = [s["id"] for s in screens if s["id"] in parsed and s["id"] in rows and not rows[s["id"]]["dropped"]]

    def pattern(sid: str) -> str:
        own, base = rows[sid]["pattern"], by_id[sid].get("state_of")
        path = rows[sid]["location"].partition("?")[0]
        for p in [own, rows.get(base, {}).get("pattern", ""), *(r["pattern"] for r in rows.values())]:
            if p.startswith("/") and pattern_matches(p, path):
                return p
        return path

    patterns = {sid: pattern(sid) for sid in live}
    all_text = {sid: "\n".join(squeeze(x) for x in [*(x for f, ps in parsed[sid].texts for x in (f, *ps)), *parsed[sid].hints]) for sid in live}

    def marks(sid: str) -> list[str]:
        # 같은 경로 형식을 쓰는 다른 화면에 없는 글자. 그 화면 자신의 다른 모습(오류 등)은 글자가 겹치는 것이 당연해 비교하지 않는다.
        others = [x for x in live if x != sid and patterns[x] == patterns[sid] and by_id[x].get("state_of") != sid]
        texts = [f for f, _ in parsed[sid].texts if f not in allow.get(sid, set()) and len(squeeze(f)) > 1]
        return list(dict.fromkeys(f for f in texts if not any(squeeze(f) in all_text[x] for x in others)))

    allowed = read_allow(ks / "port" / "links.md")
    used, out, selfs = set(), [], 0
    for sid in live:
        if parsed[sid].script_go or any(
            SCRIPT_GO_RE.search((out_dir / x).read_text(encoding="utf-8"))
            for x in parsed[sid].scripts if (out_dir / x).is_file()
        ):
            LOOK.append(f"{sid} — 스크립트가 화면을 옮깁니다(location …). 이동 목록에 담지 못하니 이 이동은 손으로 눌러 봅니다")
        seen: dict[str, int] = {}
        for l in parsed[sid].links:
            nth = seen.get(l["name"], 0)
            seen[l["name"]] = nth + 1
            to, url = "", ""
            if l["to"].endswith(".html") and not OUTSIDE_RE.match(l["to"]):
                to = file_to_id.get(l["to"], "")
                if not to:
                    LOOK.append(f"{sid} · {l['name']} — screens.json에 없는 화면으로 갑니다: {l['to']}")
                    continue
                if to == sid:
                    selfs += 1
                    continue
            else:
                url = l["to"]
            reason = allowed.get((sid, l["name"]))
            back = allowed.get((sid, l["name"] + BACK_SUFFIX))
            used.update((sid, n) for n in (l["name"], l["name"] + BACK_SUFFIX) if (sid, n) in allowed)
            if reason is None and to and to not in live:
                reason = "가는 화면을 사람이 제외함(ROUTES.md)"
            out.append({"from": sid, "button": l["name"], "nth": nth, "to": to, "url": url, "off": l["off"], "tab": l["tab"], "reason": reason, "back": back})
    for sid, name in allowed:
        if (sid, name) not in used:
            LOOK.append(f"links.md의 「{sid} · {name}」 — 이동 목록에 없는 줄입니다(화면 id와 버튼 이름을 원본 그대로 적습니다)")
    mark = {sid: marks(sid) for sid in live}

    def row(l) -> str:
        parts = [dart_str(l["from"]), dart_str(l["button"])]
        if l["nth"]:
            parts.append(f"nth: {l['nth']}")
        parts.append(f"to: {dart_str(l['to'])}" if l["to"] else f"url: {dart_str(l['url'])}")
        if l["off"]:
            parts.append("off: true")
        if l["tab"]:
            parts.append("tab: true")
        if l["reason"] is not None:
            parts.append(f"allow: {dart_str(l['reason'])}")
        if l["back"] is not None:
            parts.append(f"allowBack: {dart_str(l['back'])}")
        return f"  KsLink({', '.join(parts)}),"

    text = "\n".join([
        "// 생성 파일 — ks_prepare.py가 K-스타일 화면 HTML의 누르는 것과 mvp/kstyle/ROUTES.md·port/links.md에서 만든다. 손으로 고치지 않는다.",
        "// 화면마다 버튼을 누르면 가는 곳. 이동 테스트(ks_links_test.dart)가 읽는다.",
        "// ignore_for_file: lines_longer_than_80_chars",
        "",
        "/// 누르면 옮겨 가는 것 하나.",
        "class KsLink {",
        "  const KsLink(this.from, this.button, {this.nth = 0, this.to = '', this.url = '', this.off = false, this.tab = false, this.allow, this.allowBack});",
        "  /// 버튼이 있는 화면 id.",
        "  final String from;",
        "  /// 버튼 이름(aria-label·첫 글자·그림 alt).",
        "  final String button;",
        "  /// 그 화면에서 이름이 같은 것 가운데 몇 번째인가(0부터).",
        "  final int nth;",
        "  /// 가는 화면 id. 외부로 나가면 빈 글자이고 [url]에 주소가 있다.",
        "  final String to;",
        "  final String url;",
        "  /// 원본에서 처음에 꺼져 있는 버튼(`aria-disabled`) — 먼저 고르거나 적어야 켜진다.",
        "  final bool off;",
        "  /// 다르게 하기로 정한 이유(links.md). 있으면 테스트가 누르지 않는다.",
        "  final String? allow;",
        "  /// 하단 탭 — 옮겨도 쌓이지 않아 뒤로 가기를 보지 않는다.",
        "  final bool tab;",
        "  /// 뒤로 가도 이 화면으로 돌아오지 않기로 정한 이유(links.md의 「 · 뒤로」 줄).",
        "  final String? allowBack;",
        "}",
        "",
        "/// 원본 화면 하나를 앱에서 알아보는 법.",
        "class KsLinkScreen {",
        "  const KsLinkScreen({required this.pattern, required this.location, required this.marks, this.stateOf});",
        "  /// ROUTES.md의 경로 형식.",
        "  final String pattern;",
        "  /// ROUTES.md의 URL.",
        "  final String location;",
        "  /// 같은 경로 형식을 쓰는 다른 화면에는 없는 글자 — 하나라도 보이면 이 화면이다. 비면 다른 화면의 글자가 없는지로 판별한다.",
        "  final List<String> marks;",
        "  /// 다른 화면의 상태 모습이면 그 화면 id.",
        "  final String? stateOf;",
        "}",
        "",
        "const ksLinkScreens = <String, KsLinkScreen>{",
        *[
            f"  {dart_str(sid)}: KsLinkScreen(pattern: {dart_str(patterns[sid])}, location: {dart_str(rows[sid]['location'])}, "
            f"marks: [{', '.join(dart_str(m) for m in mark[sid])}]"
            + (f", stateOf: {dart_str(by_id[sid]['state_of'])}" if by_id[sid].get("state_of") else "") + "),"
            for sid in live
        ],
        "};",
        "",
        "const ksLinks = <KsLink>[",
        *[row(l) for l in out],
        "];",
        "",
    ])
    count = {"all": len(out), "allow": sum(l["reason"] is not None for l in out), "outside": sum(bool(l["url"]) for l in out), "self": selfs}
    return count, text


# ── 본 실행 순서 ──────────────────────────────

def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="K-스타일 HTML → Flutter 이식 준비")
    ap.add_argument("--project", default=".")
    ap.add_argument("--init", action="store_true", help="기본 구조 템플릿(lib/·test/)을 놓는다 — 이미 있는 파일은 덮지 않음")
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

    # ② 기본 구조 템플릿
    placed, kept = [], []
    if a.init:
        if not app:
            die("--init: pubspec.yaml의 name을 못 읽었습니다 — 3-0 초기 설정을 먼저 합니다")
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

    # 스크린 리더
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
                o.wrote.append(f"(삭제) {f.relative_to(root)}")
    o.write("lib/shared/kstyle/ks_assets.g.dart", "\n".join([
        "// 생성 파일 — ks_prepare.py가 mvp/kstyle/out/assets/와 credits.json에서 만든다. 손으로 고치지 않는다.",
        "",
        "/// 개발용 빌드에만 들어가는 그림(K-스타일이 검토용으로 가져온 사진 — 저작권 미확인).",
        "/// 실서비스 빌드에는 이 파일들이 포함되지 않고(pubspec `flavors: [dev]`), KsPhoto가 플레이스홀더 이미지를 그린다.",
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
        LOOK.append("pubspec.yaml에 cupertino_ui가 없습니다 — `fvm flutter pub add cupertino_ui`(ks_theme의 화면 전환이 사용함, Flutter 3.50~)")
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

    # ⑥ 구조 목록 · ⑦ 라우트 상수
    allow: dict[str, set[str]] = {}
    for sid, text in read_allow(ks / "port" / "allow.md"):
        allow.setdefault(sid, set()).add(text)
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
        kept_images = [src for src, _ in sc.images if src not in skip]
        allowed_hits += len(sc.texts) - len(kept_texts) + len(sc.buttons) - len(kept_buttons) + len(sc.images) - len(kept_images)
        texts = ", ".join(f"KsInvText({dart_str(f)}, [{', '.join(dart_str(p) for p in ps)}])" for f, ps in kept_texts)
        inv.append("\n".join([
            "  KsInvScreen(",
            f"    id: {dart_str(s['id'])},",
            f"    location: {dart_str(r['location'])},",
            f"    textLarge: {'true' if 'text-large' in sc.body_classes else 'false'},",
            f"    texts: [{texts}],",
            f"    buttons: [{', '.join(dart_str(b) for b in kept_buttons)}],",
            f"    inputs: [{', '.join(dart_str(i) for i in sc.inputs)}],",
            f"    images: [{', '.join(dart_str(src) for src in kept_images)}],",
            "  ),",
        ]))
    o.write("test/kstyle/ks_inventory.g.dart", "\n".join([
        "// 생성 파일 — ks_prepare.py가 K-스타일 화면 HTML과 mvp/kstyle/ROUTES.md에서 만든다. 손으로 고치지 않는다.",
        "// 화면마다 원본에 있는 텍스트 그룹·버튼 이름·입력 필드·그림. 구조 누락 검사·오버플로·라우터 테스트가 읽는다.",
        "// ignore_for_file: lines_longer_than_80_chars",
        "",
        "/// 텍스트 그룹 하나 — [full]은 그룹 전체, [parts]는 굵게·색 등 안쪽 글자 단위로 끊은 부분.",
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
        "  /// ROUTES.md의 URL(경로 + `?state=`).",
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
    links, links_text = build_links(screens, rows, parsed, allow, ks, out_dir)
    o.write("test/kstyle/ks_links.g.dart", links_text)

    path_lines = []
    for s in screens:
        r = rows.get(s["id"])
        if not r or r["dropped"] or s.get("state_of"):
            continue
        path_lines += [f"  /// {s['id']} — {norm(s.get('title', ''))}", f"  static const {camel(s['id'])} = {dart_str(r['pattern'])};"]
    o.write("lib/app/ks_paths.g.dart", "\n".join([
        "// 생성 파일 — ks_prepare.py가 mvp/kstyle/ROUTES.md 「경로 형식」에서 만든다. 손으로 고치지 않는다.",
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
    b = ["# 이식 재료 (ks_prepare.py가 생성함 — 손으로 수정하지 않는다)", "",
         "이식 지시서에 이 파일의 해당 화면 줄과 「프로젝트 전용 CSS 규칙」·「탭바」를 포함한다. 값은 `ks_tokens.g.dart`, 컴포넌트는 `lib/shared/kstyle/`.", "",
         "## 프로젝트 전용 CSS 규칙", "",
         "K-스타일이 이 프로젝트에서 `components.css`에 더하거나 바꾼 규칙이다(vendor 원본과의 차이). 기본 컴포넌트는 원본 규칙만 옮겼으니, 이 규칙이 닿는 화면은 이식 에이전트가 반영한다.", ""]
    b += [f"- `{l}`" for l in diff] or ["- 없음"]
    b += ["", "## 탭바", ""]
    if tabs:
        b += ["| 순서 | 이름 | 가는 화면 | URL | 아이콘 |", "|---|---|---|---|---|"]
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
              f"- URL: `{r.get('location')}`" + (f" — `?state={st}`는 " + ("저장·조회 코드가 답하는 상태(devStateProvider)" if st in DATA_STATES else "화면이 읽는 모습(devViewProvider)") if st else ""),
              f"- 구조: 텍스트 그룹 {len(sc.texts)} · 버튼 {len(sc.buttons)} · 입력 필드 {len(sc.inputs)} · 그림 {len(sc.images)}",
              f"- 기본 구조가 맡지 않는 클래스(직접 짠다): {' '.join(extra) or '없음'}",
              f"- 아이콘: {' '.join(ics) or '없음'}" + (f" · 개발용 전용 사진: {' '.join(dev_imgs)}" if dev_imgs else ""), ""]
    b += ["## 아이콘", "", "| id | 쓰인 위치(화면:위치) |", "|---|---|"]
    for i, uses in sorted(icon_use.items()):
        b.append(f"| {i} | {' · '.join(sorted(uses)[:6])}{' …' if len(uses) > 6 else ''} |")
    b += ["", "## 그림", "",
          f"- 모든 빌드: `assets/kstyle/` — {len(want_files) - len(dev_only)}개",
          f"- 개발용 빌드만: `assets/kstyle_dev/` — {len(dev_only)}개(credits.json·photos/). 실서비스 빌드에는 KsPhoto가 플레이스홀더 이미지를 그린다.", ""]
    o.write("mvp/kstyle/port/brief.md", "\n".join(b))

    # 생성한 Dart 파일과 새로 놓은 기본 구조 템플릿의 형식을 프로젝트 형식대로(CI 형식 검사)
    fmt_err = ks_tokens.dart_format([root / w for w in o.wrote + placed if w.endswith(".dart")])
    if fmt_err:
        LOOK.append(fmt_err)

    # 보고
    if allow:
        print(f"  allow.md: 구조 목록에서 뺀 것 {allowed_hits}개(사람이 「앱에 없어도 된다」고 정한 것)")
    print(f"ks_prepare: 끝 — 화면 {len(inv)}장 · 아이콘 {len(icon_ids)}개 · 그림 {len(want_files)}개(개발용 전용 {len(dev_only)}) · 프로젝트 전용 CSS 규칙 {len([d for d in diff if not d.startswith('(')])}개")
    print(f"  이동 목록: {links['all']}개(외부 주소 {links['outside']}) · links.md 예외 {links['allow']}개 · 자기 화면으로 가는 링크 {links['self']}개는 제외함")
    if a.init:
        print(f"  기본 구조 템플릿: 놓음 {len(placed)} · 이미 있어 그대로 {len(kept)}")
    for w in o.wrote[:40]:
        print(f"  작성: {w}")
    if len(o.wrote) > 40:
        print(f"  … 그 밖 {len(o.wrote) - 40}개")
    for l in LOOK:
        print(f"  살펴볼 것: {l}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
