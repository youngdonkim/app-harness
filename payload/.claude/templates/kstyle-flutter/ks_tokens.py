#!/usr/bin/env python3
"""ks_tokens.py — K-스타일 tokens.css(+ tokens-*.css 팔레트)를 Flutter 토큰 파일로 옮긴다.

쓰는 법 (프로젝트 맨 위에서):
  python3 .claude/templates/kstyle-flutter/ks_tokens.py [--out-dir mvp/kstyle/out] \
      [--dart lib/core/design/kstyle/ks_tokens.g.dart] [--check]

- 읽는 것: <out-dir>/tokens.css (기본 토큰) · <out-dir>/tokens-*.css (색 팔레트 — 이름은 파일 이름 가운데).
- 쓰는 것: Dart 파일 하나. 이름은 CSS 변수와 1:1 — `--c-text-1` → `cText1`, `--h-btn-s` → `hBtnS`.
  · `:root` 변수 → `ksTokensBase`
  · `.text-large` 변수 → `ksTokensLargeBase`(`ksTokensBase`에 그 변수만 교체한 것)
  · 추가 규칙(아래 TAIL 표 — 예: 흰 글자 대비 보정으로 붙는 `.btn.primary { font-size; font-weight }`) → 이름 붙은 필드
  · tokens-*.css → `ksPalettesBase` (이름 → 토큰 세트)
- 모르는 것은 조용히 넘기지 않고 실패한다(끝 코드 1): 모르는 선택자·모르는 추가 규칙 속성·읽지 못한 값 형식·
  `:root`에 없는 변수를 `.text-large`가 변경함·기본 컴포넌트가 쓰는 변수가 없음.
- `--check`: 파일을 쓰지 않고, 지금 파일과 다르면 끝 코드 1(다시 만들 때가 됐다는 의미).

사람이 고친 값은 이 파일이 아니라 `ks_tokens_override.dart`에 둔다 — 다시 만들어도 남는다.
파이썬 기본 모듈만 쓴다.
"""
from __future__ import annotations

import argparse
import pathlib
import re
import sys

# 기본 컴포넌트(lib/shared/kstyle/)와 테마(ks_theme.dart)가 이름으로 읽는 변수 — 없으면 실패한다.
REQUIRED = """c-bg c-surface c-line c-text-1 c-text-2 c-text-3 c-brand c-on-brand c-brand-text c-brand-tint
c-brand-tint-text c-danger c-danger-tint c-brand-pressed c-focus c-line-strong c-text-disabled c-disabled-bg
c-overlay shadow-2 font tracking fs-title fw-title lh-title fs-h2 fw-h2 lh-h2 fs-body fw-body lh-body fs-strong
fw-strong lh-strong fs-sub fw-sub lh-sub fs-caption fw-caption lh-caption page-x block-pad block-gap row-py stack-s
stack-m stack-l r-s r-m r-l r-pill h-appbar h-btn h-btn-s h-tab h-row icon""".split()

# 추가 규칙 — 선택자 → {CSS 속성: (Dart 필드 이름, 값 형식)}. derive.py가 붙이는 규칙만 안다.
# 새 추가 규칙이 생기면 여기와 기본 컴포넌트를 함께 수정한다(kstyle-sync.sh가 derive.py 변경을 알린다).
TAIL = {
    ".btn.primary": {"font-size": ("btnPrimaryFontSize", "px"), "font-weight": ("btnPrimaryFontWeight", "weight")},
}

NAMED_COLORS = {"white": "FFFFFFFF", "black": "FF000000", "transparent": "00000000"}


class TokenError(Exception):
    pass


WARNINGS: list[str] = []


# ── CSS 읽기 ──────────────────────────────

def strip_comments(css: str) -> str:
    return re.sub(r"/\*.*?\*/", "", css, flags=re.S)


def split_rules(css: str):
    """(선택자, 선언 본문) 목록과 @import 주소 목록. 중첩 블록(@media 등)은 실패."""
    css = strip_comments(css)
    imports = re.findall(r"@import\s+url\(\s*['\"]?([^'\")]+)['\"]?\s*\)\s*;", css)
    css = re.sub(r"@import[^;]*;", "", css)
    rules, i, n = [], 0, len(css)
    while i < n:
        j = css.find("{", i)
        if j < 0:
            if css[i:].strip():
                raise TokenError(f"규칙 밖 글자: {css[i:].strip()[:60]}")
            break
        sel = css[i:j].strip()
        k = css.find("}", j)
        if k < 0:
            raise TokenError(f"닫히지 않은 규칙: {sel}")
        body = css[j + 1:k]
        if "{" in body:
            raise TokenError(f"중첩 규칙은 모릅니다: {sel}")
        if sel.startswith("@"):
            raise TokenError(f"모르는 @규칙: {sel}")
        rules.append((sel, body))
        i = k + 1
    return rules, imports


def decls(body: str):
    out = []
    for part in body.split(";"):
        if not part.strip():
            continue
        if ":" not in part:
            raise TokenError(f"선언을 못 읽음: {part.strip()}")
        k, v = part.split(":", 1)
        out.append((k.strip(), v.strip()))
    return out


# ── 값 형식 ──────────────────────────────

def color_hex(v: str) -> str | None:
    v = v.strip()
    if v.lower() in NAMED_COLORS:
        return NAMED_COLORS[v.lower()]
    m = re.fullmatch(r"#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})", v)
    if m:
        h = m.group(1)
        if len(h) in (3, 4):
            h = "".join(c * 2 for c in h)
        if len(h) == 6:
            h += "FF"
        return (h[6:8] + h[0:6]).upper()  # RRGGBBAA → AARRGGBB
    m = re.fullmatch(r"rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+%?)\s*)?\)", v)
    if m:
        r, g, b = (round(float(x)) for x in m.group(1, 2, 3))
        a = m.group(4)
        alpha = 1.0 if a is None else (float(a[:-1]) / 100 if a.endswith("%") else float(a))
        return f"{round(alpha * 255):02X}{r:02X}{g:02X}{b:02X}"
    return None


def px(v: str) -> float | None:
    m = re.fullmatch(r"(-?[\d.]+)px", v.strip())
    if m:
        return float(m.group(1))
    if v.strip() == "0":
        return 0.0
    return None


def num(v: str) -> float | None:
    return float(v) if re.fullmatch(r"-?[\d.]+", v.strip()) else None


def shadows(v: str):
    """`0 2px 4px 0 rgba(...)` 형식을 쉼표로 여럿. inset은 모른다."""
    parts, depth, cur = [], 0, ""
    for ch in v:
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
        if ch == "," and depth == 0:
            parts.append(cur)
            cur = ""
        else:
            cur += ch
    parts.append(cur)
    out = []
    for p in parts:
        p = p.strip()
        if "inset" in p or "var(" in p:
            return None
        cm = re.search(r"(rgba?\([^)]*\)|#[0-9a-fA-F]{3,8}|\b(?:white|black|transparent)\b)", p)
        if not cm:
            return None
        col = color_hex(cm.group(1))
        lens = (p[:cm.start()] + p[cm.end():]).split()
        vals = [px(x) for x in lens]
        if col is None or any(x is None for x in vals) or not 2 <= len(vals) <= 4:
            return None
        while len(vals) < 4:
            vals.append(0.0)
        out.append((col, *vals))
    return out


def classify(name: str, v: str):
    """(Dart 형식, Dart 값 글자). 못 읽으면 TokenError."""
    if name == "font":
        fams = [f.strip().strip("'\"") for f in v.split(",") if f.strip()]
        if not fams:
            raise TokenError(f"--{name}: 서체 이름이 없음")
        return "String", dart_str(fams[0])
    if name.startswith("fw-"):
        n = num(v)
        if n is None or n % 100 or not 100 <= n <= 900:
            raise TokenError(f"--{name}: 굵기 값을 못 읽음 — {v}")
        return "FontWeight", f"FontWeight.w{int(n)}"
    if name.startswith("shadow"):
        sh = shadows(v)
        if sh is None and re.fullmatch(r"[\d.]+px\s+(solid|dashed|dotted)\s+\S.*", v.strip()):
            # derive.py가 팔레트의 테두리 값을 그림자 항목에 옮긴 경우 — 브라우저도 이 값을 버려 그림자가 없다
            WARNINGS.append(f"--{name}: 그림자가 아닌 테두리 값({v}) — 브라우저처럼 그림자 없음으로 옮김")
            return "List<BoxShadow>", "[]"
        if sh is None:
            raise TokenError(f"--{name}: 그림자 값을 못 읽음 — {v}")
        items = ", ".join(
            f"BoxShadow(color: Color(0x{c}), offset: Offset({fmt(x)}, {fmt(y)}), blurRadius: {fmt(bl)}, spreadRadius: {fmt(sp)})"
            for c, x, y, bl, sp in sh)
        return "List<BoxShadow>", f"[{items}]"
    c = color_hex(v)
    if c is not None:
        return "Color", f"Color(0x{c})"
    p = px(v)
    if p is not None:
        return "double", fmt(p)
    m = re.fullmatch(r"(-?[\d.]+)em", v.strip())
    if m:  # 글자 크기에 곱하는 비율(em) — 예: --tracking
        return "double", fmt(float(m.group(1)))
    n = num(v)
    if n is not None:  # 단위 없는 수 — 줄 간격 등
        return "double", fmt(n)
    raise TokenError(f"--{name}: 값 형식을 모릅니다 — {v}")


def fmt(x: float) -> str:
    s = repr(float(x))
    return s[:-2] if s.endswith(".0") else s


def dart_str(s: str) -> str:
    return "'" + s.replace("\\", "\\\\").replace("'", "\\'") + "'"


def camel(name: str) -> str:
    parts = re.split(r"[-_]", name)
    out = parts[0] + "".join(p[:1].upper() + p[1:] for p in parts[1:])
    if not re.fullmatch(r"[a-z][A-Za-z0-9]*", out):
        raise TokenError(f"--{name}: Dart 이름으로 변환할 수 없음({out})")
    return out


# ── 한 파일 읽기 ──────────────────────────────

def read_tokens(path: pathlib.Path):
    """{'root': {var: value}, 'large': {...}, 'tail': {field: (type, value)}, 'imports': [...]}"""
    rules, imports = split_rules(path.read_text(encoding="utf-8"))
    root, large, tail = {}, {}, {}
    for sel, body in rules:
        sel_n = " ".join(sel.split())
        if sel_n == ":root":
            for k, v in decls(body):
                if not k.startswith("--"):
                    raise TokenError(f"{path.name} :root에 변수 아닌 선언: {k}")
                root[k[2:]] = v
        elif sel_n == ".text-large":
            for k, v in decls(body):
                if not k.startswith("--"):
                    raise TokenError(f"{path.name} .text-large에 변수 아닌 선언: {k}")
                large[k[2:]] = v
        elif sel_n in TAIL:
            for k, v in decls(body):
                if k not in TAIL[sel_n]:
                    raise TokenError(f"{path.name} 추가 규칙 {sel_n}의 모르는 속성: {k} — ks_tokens.py TAIL 표에 추가하고 기본 컴포넌트를 함께 수정합니다")
                field, kind = TAIL[sel_n][k]
                if kind == "px":
                    p = px(v)
                    if p is None:
                        raise TokenError(f"{sel_n} {k}: px 값이 아님 — {v}")
                    tail[field] = ("double", fmt(p))
                else:
                    _, dv = classify("fw-tail", v)
                    tail[field] = ("FontWeight", dv)
        else:
            raise TokenError(f"{path.name}의 모르는 규칙: {sel_n} — ks_tokens.py가 아는 것은 :root · .text-large · {' · '.join(TAIL)}")
    for k in large:
        if k not in root:
            raise TokenError(f"{path.name} .text-large가 :root에 없는 변수를 변경함: --{k}")
    return {"root": root, "large": large, "tail": tail, "imports": imports}


# ── Dart 쓰기 ──────────────────────────────

def build(out_dir: pathlib.Path, rel_src: str) -> str:
    base_path = out_dir / "tokens.css"
    if not base_path.exists():
        raise TokenError(f"{base_path}가 없습니다 — 2단계 결과를 가져왔는지 봅니다(kstyle-run.mjs import)")
    base = read_tokens(base_path)
    missing = [r for r in REQUIRED if r not in base["root"]]
    if missing:
        raise TokenError("기본 컴포넌트가 쓰는 변수가 tokens.css에 없습니다: " + ", ".join("--" + m for m in missing))

    fields = {}  # dart name → (type, css name)
    for k, v in base["root"].items():
        t, _ = classify(k, v)
        fields[camel(k)] = (t, k)
    for tf, kinds in ((f, kind) for sel in TAIL.values() for f, kind in sel.values()):
        fields[tf] = (("double" if kinds == "px" else "FontWeight") + "?", None)

    def values_of(tok, large=False):
        vals = {}
        for k, v in tok["root"].items():
            vals[camel(k)] = classify(k, v)[1]
        if large:
            for k, v in tok["large"].items():
                t, dv = classify(k, v)
                if t != fields[camel(k)][0]:
                    raise TokenError(f".text-large --{k}의 값 형식이 :root와 다름")
                vals[camel(k)] = dv
        for f, (t, dv) in tok["tail"].items():
            vals[f] = dv
        return vals

    def ctor(vals):
        lines = []
        for f, (t, _) in fields.items():
            if f in vals:
                lines.append(f"  {f}: {vals[f]},")
            elif not t.endswith("?"):
                raise TokenError(f"값이 없는 필드: {f}")
        return "KsTokens(\n" + "\n".join(lines) + "\n)"

    palettes = []
    for p in sorted(out_dir.glob("tokens-*.css")):
        tok = read_tokens(p)
        extra = [k for k in tok["root"] if camel(k) not in fields]
        lack = [k for k in base["root"] if k not in tok["root"]]
        if extra or lack:
            raise TokenError(f"{p.name}의 변수가 tokens.css와 다릅니다 — 더 있음 {extra} · 없음 {lack}")
        palettes.append((p.stem[len("tokens-"):], values_of(tok)))

    o = []
    o.append("// 생성 파일 — ks_tokens.py가 " + rel_src + "/tokens.css(+ tokens-*.css)에서 만든다.")
    o.append("// 손으로 고치지 않는다. 사람이 바꾼 값은 ks_tokens_override.dart에 둔다(다시 만들어도 남는다).")
    o.append("// 이름은 CSS 변수와 1:1 — `--c-text-1` → cText1. px는 Flutter 논리 픽셀(dp) 그대로, em·줄 간격은 비율.")
    o.append("// ignore_for_file: lines_longer_than_80_chars")
    o.append("")
    o.append("import 'package:flutter/foundation.dart';")
    o.append("import 'package:flutter/painting.dart';")
    o.append("")
    o.append("/// K-스타일 토큰 세트.")
    o.append("@immutable")
    o.append("class KsTokens {")
    o.append("  const KsTokens({")
    for f, (t, _) in fields.items():
        o.append(f"    {'required ' if not t.endswith('?') else ''}this.{f},")
    o.append("  });")
    o.append("")
    for f, (t, css) in fields.items():
        doc = f"`--{css}`" if css else "추가 규칙 — 없으면 null"
        o.append(f"  /// {doc}")
        o.append(f"  final {t} {f};")
    o.append("")
    o.append("  /// 바꿀 값만 넘긴다(ks_tokens_override.dart가 쓴다).")
    o.append("  KsTokens copyWith({")
    for f, (t, _) in fields.items():
        o.append(f"    {t.rstrip('?')}? {f},")
    o.append("  }) => KsTokens(")
    for f in fields:
        o.append(f"    {f}: {f} ?? this.{f},")
    o.append("  );")
    o.append("}")
    o.append("")
    o.append("/// `:root` — 기본 글자 크기 화면.")
    o.append("const ksTokensBase = " + ctor(values_of(base)) + ";")
    o.append("")
    o.append("/// `.text-large` — 큰 글자 화면(K-스타일 화면 HTML의 `<body class=\"text-large\">`).")
    o.append("const ksTokensLargeBase = " + ctor(values_of(base, large=True)) + ";")
    o.append("")
    o.append("/// tokens-*.css — K-스타일이 뽑아 둔 다른 색 팔레트(이름 → 토큰 세트). 앱은 기본 팔레트만 쓴다.")
    o.append("const ksPalettesBase = <String, KsTokens>{")
    for name, vals in palettes:
        o.append(f"  {dart_str(name)}: " + ctor(vals).replace("\n", "\n  ") + ",")
    o.append("};")
    o.append("")
    o.append("/// tokens.css의 서체 @import 주소 — 앱은 인터넷으로 서체를 받지 않는다. 서체 파일을 assets/fonts/에 넣을 때 출처로 쓴다.")
    o.append("const ksFontImports = <String>[" + ", ".join(dart_str(u) for u in base["imports"]) + "];")
    o.append("")
    return "\n".join(o)


def dart_format(paths) -> str | None:
    """생성한 Dart 파일을 프로젝트 형식대로 맞춘다(CI의 형식 검사가 생성 파일에도 돈다). 못 하면 그 이유."""
    import os
    import shutil
    import subprocess
    fvm = shutil.which("fvm") or (os.path.expanduser("~/fvm/bin/fvm") if os.path.exists(os.path.expanduser("~/fvm/bin/fvm")) else None)
    if not paths:
        return None
    if not fvm:
        return "fvm을 못 찾아 생성한 Dart 파일의 형식을 맞추지 못했습니다 — `fvm dart format <파일>`을 돌립니다"
    r = subprocess.run([fvm, "dart", "format", *map(str, paths)], capture_output=True, text=True)
    return None if r.returncode == 0 else f"dart format 실패: {(r.stderr or r.stdout).strip()[:200]}"


def same_ignoring_format(a: str, b: str) -> bool:
    """dart format이 바꾸는 것(공백·줄바꿈·끝 쉼표)을 빼고 같은가."""
    squash = lambda s: re.sub(r"[\s,]", "", s)
    return squash(a) == squash(b)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="K-스타일 tokens.css → Flutter 토큰 파일")
    ap.add_argument("--out-dir", default="mvp/kstyle/out")
    ap.add_argument("--dart", default="lib/core/design/kstyle/ks_tokens.g.dart")
    ap.add_argument("--check", action="store_true", help="쓰지 않고 지금 파일과 같은지만 본다")
    a = ap.parse_args(argv)
    out_dir, dart = pathlib.Path(a.out_dir), pathlib.Path(a.dart)
    try:
        text = build(out_dir, a.out_dir.rstrip("/"))
    except TokenError as e:
        print(f"ks_tokens: 실패 — {e}", file=sys.stderr)
        return 1
    if a.check:
        same = dart.exists() and same_ignoring_format(dart.read_text(encoding="utf-8"), text)
        print("ks_tokens: 같음" if same else f"ks_tokens: {dart}가 tokens.css와 다릅니다 — 다시 만듭니다")
        return 0 if same else 1
    dart.parent.mkdir(parents=True, exist_ok=True)
    dart.write_text(text, encoding="utf-8")
    fmt_err = dart_format([dart])
    if fmt_err:
        print(f"ks_tokens: 살펴볼 것 — {fmt_err}")
    for w in dict.fromkeys(WARNINGS):
        print(f"ks_tokens: 살펴볼 것 — {w}")
    n = text.count("\n  final ")
    print(f"ks_tokens: {dart} — 필드 {n}개, 색 팔레트 {text.count(': KsTokens(') }개")
    return 0


if __name__ == "__main__":
    sys.exit(main())
