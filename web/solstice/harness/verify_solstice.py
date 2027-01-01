#!/usr/bin/env python3
"""Zero-dependency verifier for the Solstice progressive single-page site."""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse

VOID_TAGS = frozenset(
    {
        "area",
        "base",
        "br",
        "col",
        "embed",
        "hr",
        "img",
        "input",
        "link",
        "meta",
        "param",
        "source",
        "track",
        "wbr",
    }
)

EVENT_ATTRS = frozenset(
    {
        "onclick",
        "onchange",
        "onfocus",
        "oninput",
        "onkeydown",
        "onsubmit",
    }
)


class SolsticeParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.errors: list[str] = []
        self.saw_doctype = False
        self.html_lang: str | None = None
        self.stack: list[str] = []
        self.seen_tags: set[str] = set()
        self.hrefs: list[str] = []
        self.srcs: list[str] = []
        self.inline_styles: list[str] = []
        self.event_handlers: dict[str, list[str]] = {}
        self.styles: list[tuple[dict[str, str], str]] = []
        self.scripts: list[tuple[dict[str, str], str]] = []
        self._capture_tag: str | None = None
        self._capture_attrs: dict[str, str] = {}
        self._capture_buf: list[str] = []
        self._svg_depth = 0

    def handle_decl(self, decl: str) -> None:
        if decl.strip().lower() == "doctype html":
            self.saw_doctype = True

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = {k.lower(): (v if v is not None else "") for k, v in attrs}
        t = tag.lower()
        self.seen_tags.add(t)

        if t == "html":
            self.html_lang = attr_map.get("lang")
        if t == "img" and not attr_map.get("alt", "").strip():
            self.errors.append("index.html: <img> missing non-empty alt text")
        if "href" in attr_map:
            self.hrefs.append(attr_map["href"])
        if "src" in attr_map:
            self.srcs.append(attr_map["src"])
        if "style" in attr_map and attr_map["style"].strip():
            self.inline_styles.append(attr_map["style"])
        for name, val in attr_map.items():
            if name in EVENT_ATTRS and val.strip():
                self.event_handlers.setdefault(name, []).append(val)

        if t == "svg":
            self._svg_depth += 1

        if t in {"style", "script"} and self._capture_tag is None:
            self._capture_tag = t
            self._capture_attrs = attr_map
            self._capture_buf = []

        if self._svg_depth == 0 and t not in VOID_TAGS:
            self.stack.append(t)
        elif self._svg_depth > 0 and t not in VOID_TAGS:
            self.stack.append(t)

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = {k.lower(): (v if v is not None else "") for k, v in attrs}
        t = tag.lower()
        self.seen_tags.add(t)
        if t == "img" and not attr_map.get("alt", "").strip():
            self.errors.append("index.html: <img> missing non-empty alt text")
        if "href" in attr_map:
            self.hrefs.append(attr_map["href"])
        if "src" in attr_map:
            self.srcs.append(attr_map["src"])
        if "style" in attr_map and attr_map["style"].strip():
            self.inline_styles.append(attr_map["style"])
        for name, val in attr_map.items():
            if name in EVENT_ATTRS and val.strip():
                self.event_handlers.setdefault(name, []).append(val)

    def handle_data(self, data: str) -> None:
        if self._capture_tag is not None:
            self._capture_buf.append(data)

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in VOID_TAGS:
            return
        if self._capture_tag == t:
            body = "".join(self._capture_buf)
            if t == "style":
                self.styles.append((self._capture_attrs, body))
            else:
                self.scripts.append((self._capture_attrs, body))
            self._capture_tag = None
            self._capture_attrs = {}
            self._capture_buf = []

        if t == "svg" and self._svg_depth > 0:
            self._svg_depth -= 1

        if not self.stack or self.stack[-1] != t:
            top = self.stack[-1] if self.stack else "<none>"
            self.errors.append(f"index.html: mismatched </{t}> (expected </{top}>)")
            if t in self.stack:
                while self.stack and self.stack[-1] != t:
                    self.stack.pop()
                if self.stack:
                    self.stack.pop()
        else:
            self.stack.pop()


def is_local_ref(url: str) -> bool:
    if not url or url.startswith("#"):
        return False
    parsed = urlparse(url)
    return parsed.scheme == "" and parsed.netloc == ""


def strip_css_comments(text: str) -> str:
    return re.sub(r"/\*.*?\*/", "", text, flags=re.DOTALL)


def check_balanced_braces(css_text: str, label: str, errors: list[str]) -> None:
    raw = strip_css_comments(css_text)
    depth = 0
    for ch in raw:
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth < 0:
                errors.append(f"{label}: unexpected '}}'")
                depth = 0
    if depth != 0:
        errors.append(f"{label}: unbalanced braces (depth={depth})")


def check_js_syntax(code: str, is_module: bool, label: str, errors: list[str]) -> None:
    node = shutil.which("node")
    if not node or not code.strip():
        return
    suffix = ".mjs" if is_module else ".js"
    with tempfile.NamedTemporaryFile("w", suffix=suffix, encoding="utf-8", delete=False) as tf:
        tf.write(code)
        tmp_path = Path(tf.name)
    try:
        res = subprocess.run(
            [node, "--check", str(tmp_path)],
            capture_output=True,
            text=True,
            check=False,
        )
        if res.returncode != 0:
            detail = (res.stderr or res.stdout).strip().splitlines()[0:3]
            errors.append(f"{label}: JS syntax error: {' | '.join(detail)}")
    finally:
        tmp_path.unlink(missing_ok=True)


def check_svg_asset(path: Path, require_current_color: bool, errors: list[str]) -> None:
    if not path.is_file():
        errors.append(f"missing SVG asset {path.name}")
        return
    raw = path.read_text(encoding="utf-8")
    try:
        root = ET.fromstring(raw)
    except ET.ParseError as exc:
        errors.append(f"{path.name}: invalid XML: {exc}")
        return
    if not root.tag.endswith("svg"):
        errors.append(f"{path.name}: expected <svg>, got <{root.tag}>")
    style_els = [el for el in root.iter() if el.tag.endswith("style")]
    if not style_els:
        errors.append(f"{path.name}: expected embedded <style> block")
    else:
        for idx, el in enumerate(style_els, 1):
            check_balanced_braces(el.text or "", f"{path.name} <style #{idx}>", errors)
    if require_current_color and "currentColor" not in raw:
        errors.append(f"{path.name}: expected currentColor in stage >= 3")


def verify(site_dir: Path, stage: int) -> list[str]:
    errors: list[str] = []
    index = site_dir / "index.html"
    if not index.is_file():
        return ["missing index.html"]

    parser = SolsticeParser()
    parser.feed(index.read_text(encoding="utf-8"))
    errors.extend(parser.errors)

    if not parser.saw_doctype:
        errors.append("index.html: missing <!DOCTYPE html>")
    if parser.html_lang != "en":
        errors.append(f"index.html: expected <html lang=\"en\">, got {parser.html_lang!r}")
    if parser.stack:
        errors.append(f"index.html: unclosed tags: {parser.stack}")
    for landmark in ("header", "main", "footer"):
        if landmark not in parser.seen_tags:
            errors.append(f"index.html: missing landmark <{landmark}>")

    for ref in parser.hrefs + parser.srcs:
        if is_local_ref(ref):
            clean = ref.split("#", 1)[0].split("?", 1)[0]
            if not (site_dir / clean).is_file():
                errors.append(f"index.html: broken local reference {ref!r}")

    if not parser.styles:
        errors.append("index.html: expected embedded <style> block")
    if not parser.inline_styles:
        errors.append("index.html: expected inline style=\"...\" attributes")

    combined_css = ""
    for idx, (_attrs, body) in enumerate(parser.styles, 1):
        check_balanced_braces(body, f"index.html <style #{idx}>", errors)
        combined_css += "\n" + strip_css_comments(body)

    script_types: set[str] = set()
    catalog_data = None
    js_combined = ""
    for idx, (attrs, body) in enumerate(parser.scripts, 1):
        stype = attrs.get("type", "").split(";", 1)[0].strip().lower()
        script_types.add(stype or "text/javascript")
        if attrs.get("src"):
            continue
        if stype in {"application/json", "application/ld+json", "importmap"}:
            try:
                parsed = json.loads(body)
            except json.JSONDecodeError as exc:
                errors.append(f"index.html <script #{idx} type={stype!r}>: invalid JSON: {exc}")
                continue
            if attrs.get("id") == "station-catalog":
                catalog_data = parsed
        elif stype in {"", "text/javascript", "application/javascript"}:
            js_combined += "\n" + body
            check_js_syntax(body, False, f"index.html <script #{idx}>", errors)
        elif stype == "module":
            js_combined += "\n" + body
            check_js_syntax(body, True, f"index.html <script #{idx} type='module'>", errors)

    if catalog_data is None:
        errors.append("index.html: missing <script type=\"application/json\" id=\"station-catalog\">")
    elif not isinstance(catalog_data, list) or len(catalog_data) < 3:
        errors.append("station-catalog must be a JSON array with >= 3 stations")

    if "text/javascript" not in script_types:
        errors.append("index.html: expected inline JavaScript <script>")

    assets = site_dir / "assets"
    check_svg_asset(assets / "dial.svg", stage >= 3, errors)

    if stage >= 2:
        if "svg" not in parser.seen_tags:
            errors.append("stage >= 2 requires inline <svg> in index.html")
        for ev in ("onclick", "oninput", "onchange", "onsubmit"):
            if ev not in parser.event_handlers:
                errors.append(f"stage >= 2 requires inline {ev} event handler")
        if "/**" not in js_combined or "@param" not in js_combined:
            errors.append("stage >= 2 requires JSDoc /** @param */ comment in inline <script>")
        if "--" not in combined_css:
            errors.append("stage >= 2 requires CSS custom properties (--*) in <style>")
        check_svg_asset(assets / "compass.svg", stage >= 3, errors)

    if stage >= 3:
        for req_type in ("application/ld+json", "importmap", "module", "text/plain"):
            if req_type not in script_types:
                errors.append(f"stage >= 3 requires <script type=\"{req_type}\">")
        onclicks = " ".join(parser.event_handlers.get("onclick", []))
        if "setTheme(" not in onclicks:
            errors.append("stage >= 3 requires onclick=\"setTheme(...)\" theme switcher buttons")
        check_svg_asset(assets / "twilight-band.svg", False, errors)

    if stage >= 4:
        has_media_print = "@media print" in combined_css or any(
            attrs.get("media", "").strip().lower() == "print" for attrs, _ in parser.styles
        )
        if not has_media_print:
            errors.append("stage 4 requires @media print rules or <style media=\"print\">")
        if not isinstance(catalog_data, list) or len(catalog_data) < 6:
            errors.append("stage 4 station-catalog requires >= 6 stations")
        onclicks = " ".join(parser.event_handlers.get("onclick", []))
        if "exportCatalog(" not in onclicks:
            errors.append("stage 4 requires exportCatalog(...) onclick handlers")
        if "onfocus" not in parser.event_handlers:
            errors.append("stage 4 requires onfocus keyboard/focus handler")

    return errors


def main() -> int:
    ap = argparse.ArgumentParser(description="Verify Solstice single-page site")
    ap.add_argument("--stage", type=int, required=True, choices=range(1, 5))
    ap.add_argument("--dir", type=Path, required=True)
    args = ap.parse_args()

    errors = verify(args.dir, args.stage)
    if errors:
        print(f"verify_solstice (stage {args.stage}): FAILED ({len(errors)} error(s))", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1
    print(f"verify_solstice (stage {args.stage}): OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
