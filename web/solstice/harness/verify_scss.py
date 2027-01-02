#!/usr/bin/env python3
"""Zero-dependency verifier for the Solstice SCSS and Less stylesheet project."""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path


def strip_comments(text: str) -> str:
    # Strip block comments first, then line comments not preceded by `:`.
    no_block = re.sub(r"/\*.*?\*/", "", text, flags=re.DOTALL)
    out_lines: list[str] = []
    for line in no_block.splitlines():
        in_quote: str | None = None
        i = 0
        end = len(line)
        while i < len(line):
            ch = line[i]
            if in_quote:
                if ch == "\\":
                    i += 2
                    continue
                if ch == in_quote:
                    in_quote = None
                i += 1
                continue
            if ch in {'"', "'"}:
                in_quote = ch
                i += 1
                continue
            if line[i : i + 2] == "//" and (i == 0 or line[i - 1] != ":"):
                end = i
                break
            i += 1
        out_lines.append(line[:end])
    return "\n".join(out_lines)


def check_balanced_braces(text: str, label: str, errors: list[str]) -> None:
    raw = strip_comments(text)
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


def verify(site_dir: Path, stage: int) -> list[str]:
    errors: list[str] = []
    required = ["index.html", "main.scss", "legacy-theme.less"]
    if stage >= 2:
        required.extend(["_tokens.scss", "_mixins.scss"])
    if stage >= 3:
        required.append("_themes.scss")

    for name in required:
        if not (site_dir / name).is_file():
            errors.append(f"missing {name}")
    if errors:
        return errors

    scss_texts: dict[str, str] = {}
    for p in sorted(site_dir.glob("*.scss")):
        raw = p.read_text(encoding="utf-8")
        scss_texts[p.name] = raw
        check_balanced_braces(raw, p.name, errors)

    less_path = site_dir / "legacy-theme.less"
    less_raw = less_path.read_text(encoding="utf-8")
    check_balanced_braces(less_raw, "legacy-theme.less", errors)

    scss_all = "\n".join(scss_texts.values())

    # Stage 1 invariants.
    for needle, label in [
        ("//", "SCSS // line comment"),
        ("$", "SCSS $ variable"),
        ("!default", "SCSS !default flag"),
        ("&", "SCSS & parent selector"),
    ]:
        if needle not in scss_all:
            errors.append(f"missing {label} in *.scss")

    for needle, label in [
        ("//", "Less // line comment"),
        ("@sun-gold:", "Less @sun-gold variable declaration"),
        ("&", "Less & parent selector"),
    ]:
        if needle not in less_raw:
            errors.append(f"missing {label} in legacy-theme.less")

    if stage >= 2:
        for needle in ("@use", "@forward", "@mixin", "@include", "@function", "@return", "@if"):
            if needle not in scss_all:
                errors.append(f"stage >= 2 requires {needle} in *.scss")
        for needle in ("@{", "@media"):
            if needle not in less_raw:
                errors.append(f"stage >= 2 requires {needle} in legacy-theme.less")

    if stage >= 3:
        for needle in ("@each", "@for", "#{", "!global", "@media print"):
            if needle not in scss_all:
                errors.append(f"stage 3 requires {needle} in *.scss")
        for needle in ("prefers-color-scheme: dark", "@media print"):
            if needle not in less_raw:
                errors.append(f"stage 3 requires {needle} in legacy-theme.less")

    return errors


def main() -> int:
    ap = argparse.ArgumentParser(description="Verify Solstice SCSS and Less stylesheets")
    ap.add_argument("--stage", type=int, required=True, choices=range(1, 4))
    ap.add_argument("--dir", type=Path, required=True)
    args = ap.parse_args()

    errors = verify(args.dir, args.stage)
    if errors:
        print(f"verify_scss (stage {args.stage}): FAILED ({len(errors)} error(s))", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1
    print(f"verify_scss (stage {args.stage}): OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
