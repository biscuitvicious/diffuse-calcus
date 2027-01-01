#!/usr/bin/env python3
"""Zero-dependency verifier for the Meridian Observatory progressive website."""

from __future__ import annotations

import argparse
import re
import sys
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


class PageChecker(HTMLParser):
    def __init__(self, path: Path) -> None:
        super().__init__(convert_charrefs=True)
        self.path = path
        self.errors: list[str] = []
        self.saw_doctype = False
        self.html_lang: str | None = None
        self.stack: list[str] = []
        self.seen_tags: set[str] = set()
        self.hrefs: list[str] = []
        self.srcs: list[str] = []
        self.aria_currents = 0
        self.skip_links = 0
        self.forms = 0
        self.fieldsets = 0
        self.labels = 0
        self.required_inputs = 0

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
            self.errors.append(f"{self.path.name}: <img> missing non-empty alt text")
        if "href" in attr_map:
            self.hrefs.append(attr_map["href"])
        if "src" in attr_map:
            self.srcs.append(attr_map["src"])
        if "aria-current" in attr_map:
            self.aria_currents += 1
        if t == "a" and "skip-link" in attr_map.get("class", "").split():
            self.skip_links += 1
        if t == "form":
            self.forms += 1
        if t == "fieldset":
            self.fieldsets += 1
        if t == "label":
            self.labels += 1
        if t in {"input", "select", "textarea"} and "required" in attr_map:
            self.required_inputs += 1

        if t not in VOID_TAGS:
            self.stack.append(t)

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.handle_starttag(tag, attrs)
        t = tag.lower()
        if t not in VOID_TAGS and self.stack and self.stack[-1] == t:
            self.stack.pop()

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in VOID_TAGS:
            return
        if not self.stack or self.stack[-1] != t:
            top = self.stack[-1] if self.stack else "<none>"
            self.errors.append(f"{self.path.name}: mismatched </{t}> (expected </{top}>)")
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


def check_image_header(path: Path) -> str | None:
    data = path.read_bytes()
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return None
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return None
    if data.startswith(b"\xff\xd8\xff"):
        return None
    return f"{path}: unrecognized raster image header (expected PNG, WebP, or JPEG)"


def strip_css_comments(text: str) -> str:
    return re.sub(r"/\*.*?\*/", "", text, flags=re.DOTALL)


def check_css(site_dir: Path, stage: int, errors: list[str]) -> None:
    styles = site_dir / "styles.css"
    if not styles.is_file():
        errors.append("missing styles.css")
        return

    css_files = [styles]
    if stage >= 5:
        for name in ("reset.css", "tokens.css", "layout.css", "components.css", "print.css"):
            p = site_dir / "css" / name
            if not p.is_file():
                errors.append(f"missing modular stylesheet css/{name}")
            else:
                css_files.append(p)

    combined = ""
    defined_vars: set[str] = set()
    used_vars: list[tuple[str, str]] = []

    for path in css_files:
        raw = strip_css_comments(path.read_text(encoding="utf-8"))
        combined += "\n" + raw
        depth = 0
        for ch in raw:
            if ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth < 0:
                    errors.append(f"{path.relative_to(site_dir)}: unexpected '}}'")
                    depth = 0
        if depth != 0:
            errors.append(f"{path.relative_to(site_dir)}: unbalanced braces (depth={depth})")

        for m in re.finditer(r"(--[a-zA-Z0-9_-]+)\s*:", raw):
            defined_vars.add(m.group(1))
        for m in re.finditer(r"var\(\s*(--[a-zA-Z0-9_-]+)", raw):
            used_vars.append((str(path.relative_to(site_dir)), m.group(1)))

    for fname, var_name in used_vars:
        if var_name not in defined_vars:
            errors.append(f"{fname}: undefined CSS custom property {var_name}")

    if stage >= 2 and not defined_vars:
        errors.append("stage >= 2 requires CSS custom properties (--*)")
    if stage >= 3 and "@media" not in combined:
        errors.append("stage >= 3 requires @media responsive rules")
    if stage >= 4:
        for needle, label in [
            ("prefers-color-scheme: dark", "prefers-color-scheme: dark"),
            ("@keyframes", "@keyframes animation"),
            ("prefers-reduced-motion", "prefers-reduced-motion"),
        ]:
            if needle not in combined:
                errors.append(f"stage >= 4 requires {label}")
    if stage >= 5:
        main_raw = strip_css_comments(styles.read_text(encoding="utf-8"))
        if "@layer" not in main_raw:
            errors.append("stage 5 styles.css requires @layer declaration")
        if "@import" not in main_raw:
            errors.append("stage 5 styles.css requires @import statements")
        if "@media print" not in combined:
            errors.append("stage 5 requires @media print rules")


def check_xml(site_dir: Path, stage: int, errors: list[str]) -> None:
    sitemap = site_dir / "sitemap.xml"
    if not sitemap.is_file():
        errors.append("missing sitemap.xml")
    else:
        try:
            tree = ET.parse(sitemap)
            root = tree.getroot()
            if not root.tag.endswith("urlset"):
                errors.append(f"sitemap.xml: expected <urlset>, got <{root.tag}>")
            locs = [el.text for el in root.iter() if el.tag.endswith("loc") and el.text]
            expected_min = 1 if stage < 3 else (2 if stage < 5 else 3)
            if len(locs) < expected_min:
                errors.append(f"sitemap.xml: expected >= {expected_min} <loc> entries, got {len(locs)}")
        except ET.ParseError as exc:
            errors.append(f"sitemap.xml: invalid XML: {exc}")

    if stage >= 2:
        svg = site_dir / "assets" / "emblem.svg"
        if not svg.is_file():
            errors.append("missing assets/emblem.svg")
        else:
            try:
                tree = ET.parse(svg)
                root = tree.getroot()
                if not root.tag.endswith("svg"):
                    errors.append(f"assets/emblem.svg: expected <svg>, got <{root.tag}>")
                if stage >= 4 and "currentColor" not in svg.read_text(encoding="utf-8"):
                    errors.append("stage >= 4 assets/emblem.svg must use currentColor")
            except ET.ParseError as exc:
                errors.append(f"assets/emblem.svg: invalid XML: {exc}")

    if stage >= 3:
        feed = site_dir / "feed.xml"
        if not feed.is_file():
            errors.append("missing feed.xml")
        else:
            try:
                tree = ET.parse(feed)
                root = tree.getroot()
                if root.tag != "{http://www.w3.org/2005/Atom}feed":
                    errors.append(f"feed.xml: expected Atom <feed>, got <{root.tag}>")
                entries = root.findall("{http://www.w3.org/2005/Atom}entry")
                expected_entries = 2 if stage == 3 else 3
                if len(entries) < expected_entries:
                    errors.append(
                        f"feed.xml: expected >= {expected_entries} Atom entries, got {len(entries)}"
                    )
            except ET.ParseError as exc:
                errors.append(f"feed.xml: invalid XML: {exc}")


def check_html(site_dir: Path, stage: int, errors: list[str]) -> None:
    expected_pages = ["index.html"]
    if stage >= 3:
        expected_pages.append("archive.html")
    if stage >= 5:
        expected_pages.append("report.html")

    for name in expected_pages:
        if not (site_dir / name).is_file():
            errors.append(f"missing page {name}")

    for page in sorted(site_dir.glob("*.html")):
        checker = PageChecker(page)
        checker.feed(page.read_text(encoding="utf-8"))
        errors.extend(checker.errors)
        if not checker.saw_doctype:
            errors.append(f"{page.name}: missing <!DOCTYPE html>")
        if checker.html_lang != "en":
            errors.append(f"{page.name}: expected <html lang=\"en\">, got {checker.html_lang!r}")
        if checker.stack:
            errors.append(f"{page.name}: unclosed tags: {checker.stack}")
        for landmark in ("header", "nav", "main", "footer"):
            if landmark not in checker.seen_tags:
                errors.append(f"{page.name}: missing landmark <{landmark}>")

        for ref in checker.hrefs + checker.srcs:
            if is_local_ref(ref):
                clean = ref.split("#", 1)[0].split("?", 1)[0]
                target = site_dir / clean
                if not target.is_file():
                    errors.append(f"{page.name}: broken local reference {ref!r}")

        if stage >= 2 and page.name == "index.html":
            if "figure" not in checker.seen_tags or "figcaption" not in checker.seen_tags:
                errors.append("index.html: stage >= 2 requires <figure>/<figcaption>")
        if stage >= 3 and page.name == "archive.html":
            for tag in ("table", "thead", "tbody", "details", "summary"):
                if tag not in checker.seen_tags:
                    errors.append(f"archive.html: stage >= 3 requires <{tag}>")
        if stage >= 4:
            if checker.skip_links < 1:
                errors.append(f"{page.name}: stage >= 4 requires .skip-link anchor")
            if checker.aria_currents < 1:
                errors.append(f"{page.name}: stage >= 4 requires aria-current attribute")
            if "time" not in checker.seen_tags:
                errors.append(f"{page.name}: stage >= 4 requires <time> element")
        if stage >= 5 and page.name == "report.html":
            if checker.forms < 1 or checker.fieldsets < 1 or checker.labels < 3 or checker.required_inputs < 2:
                errors.append(
                    "report.html: stage 5 requires <form>, <fieldset>, >=3 <label>, and >=2 required fields"
                )


def check_images(site_dir: Path, stage: int, errors: list[str]) -> None:
    if stage < 2:
        return
    assets = site_dir / "assets"
    for stem in ("hero-dome", "lunar-transit", "comet-plate"):
        matches = [p for ext in (".png", ".webp", ".jpg") if (p := assets / f"{stem}{ext}").is_file()]
        if not matches:
            errors.append(f"missing artwork asset assets/{stem}.(png|webp|jpg)")
            continue
        hdr_err = check_image_header(matches[0])
        if hdr_err:
            errors.append(hdr_err)


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify Meridian Observatory static site")
    parser.add_argument("--stage", type=int, required=True, choices=range(1, 6))
    parser.add_argument("--dir", type=Path, required=True)
    args = parser.parse_args()

    errors: list[str] = []
    check_html(args.dir, args.stage, errors)
    check_css(args.dir, args.stage, errors)
    check_xml(args.dir, args.stage, errors)
    check_images(args.dir, args.stage, errors)

    if errors:
        print(f"verify_site (stage {args.stage}): FAILED ({len(errors)} error(s))", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1
    print(f"verify_site (stage {args.stage}): OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
