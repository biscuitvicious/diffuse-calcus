#!/usr/bin/env python3
"""Zero-dependency verifier for the Solstice PHP project."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path


def scan_php_code(code: str, label: str, errors: list[str], stack: list[str]) -> None:
    """Verify balanced delimiters, strings, comments, and heredocs inside PHP code."""
    n = len(code)
    i = 0
    matching = {"}": "{", ")": "(", "]": "["}
    while i < n:
        ch = code[i]
        # Line comment `// ...` or `# ...` (but NOT PHP 8 attribute `#[...]`).
        if code[i : i + 2] == "//" or (ch == "#" and code[i : i + 2] != "#["):
            end = code.find("\n", i + 1)
            i = n if end == -1 else end + 1
            continue
        # Block comment `/* ... */`.
        if code[i : i + 2] == "/*":
            end = code.find("*/", i + 2)
            if end == -1:
                errors.append(f"{label}: unclosed /* block comment")
                return
            i = end + 2
            continue
        # Heredoc / nowdoc `<<<'ID'` or `<<<ID`.
        if code[i : i + 3] == "<<<":
            j = i + 3
            while j < n and code[j] in " \t":
                j += 1
            quote = None
            if j < n and code[j] in "'\"":
                quote = code[j]
                j += 1
            id_start = j
            while j < n and (code[j].isalnum() or code[j] == "_"):
                j += 1
            ident = code[id_start:j]
            if quote and j < n and code[j] == quote:
                j += 1
            nl = code.find("\n", j)
            if ident and nl != -1:
                pos = nl + 1
                while pos < n:
                    line_end = code.find("\n", pos)
                    if line_end == -1:
                        line_end = n
                    stripped = code[pos:line_end].lstrip(" \t")
                    if stripped.startswith(ident) and (
                        len(stripped) == len(ident) or not (stripped[len(ident)].isalnum() or stripped[len(ident)] == "_")
                    ):
                        i = pos + (line_end - pos)
                        break
                    pos = line_end + 1
                else:
                    errors.append(f"{label}: unclosed heredoc/nowdoc {ident!r}")
                    return
                continue
        # Single- or double-quoted strings with backslash escapes.
        if ch in "'\"":
            q = ch
            i += 1
            while i < n:
                c = code[i]
                if c == "\\":
                    i += 2
                    continue
                if c == q:
                    i += 1
                    break
                i += 1
            else:
                errors.append(f"{label}: unclosed {q} string")
                return
            continue
        if ch in "{([":
            stack.append(ch)
        elif ch in "})]":
            if not stack or stack[-1] != matching[ch]:
                errors.append(f"{label}: unmatched {ch!r}")
                return
            stack.pop()
        i += 1


def scan_php_file(text: str, label: str, errors: list[str]) -> None:
    """Split a pure PHP or hybrid .phtml file into PHP segments and verify balance."""
    n = len(text)
    i = 0
    in_php = False
    php_chunks: list[str] = []
    while i < n:
        if not in_php:
            pos_long = text.find("<?php", i)
            pos_echo = text.find("<?=", i)
            cands = [p for p in (pos_long, pos_echo) if p != -1]
            if not cands:
                break
            start = min(cands)
            in_php = True
            i = start + (5 if start == pos_long else 3)
            continue
        # Find closing `?>` outside strings/comments.
        seg_start = i
        closed = False
        while i < n:
            ch = text[i]
            if text[i : i + 2] == "//" or (ch == "#" and text[i : i + 2] != "#["):
                end = text.find("\n", i + 1)
                if end == -1:
                    i = n
                    break
                # In PHP, `?>` terminates a single-line `//` or `#` comment!
                close_rel = text.find("?>", i + 1, end)
                if close_rel != -1:
                    php_chunks.append(text[seg_start:close_rel])
                    i = close_rel + 2
                    in_php = False
                    closed = True
                    break
                i = end + 1
                continue
            if text[i : i + 2] == "/*":
                end = text.find("*/", i + 2)
                if end == -1:
                    errors.append(f"{label}: unclosed /* block comment")
                    return
                i = end + 2
                continue
            if ch in "'\"":
                q = ch
                i += 1
                while i < n:
                    if text[i] == "\\":
                        i += 2
                        continue
                    if text[i] == q:
                        i += 1
                        break
                    i += 1
                else:
                    errors.append(f"{label}: unclosed {q} string")
                    return
                continue
            if text[i : i + 2] == "?>":
                php_chunks.append(text[seg_start:i])
                i += 2
                in_php = False
                closed = True
                break
            i += 1
        if not closed:
            php_chunks.append(text[seg_start:])

    if label.endswith(".phtml") and in_php:
        errors.append(f"{label}: unclosed PHP tag in template")
        return

    stack: list[str] = []
    combined = "\n".join(php_chunks)
    scan_php_code(combined, label, errors, stack)
    if stack:
        errors.append(f"{label}: unclosed PHP delimiter(s): {''.join(stack)!r}")


def verify(php_dir: Path, stage: int) -> list[str]:
    errors: list[str] = []
    required = ["Makefile", "README.md", "src/Station.php", "templates/dashboard.phtml"]
    if stage >= 2:
        required.append("src/SolarCalculator.php")
    if stage >= 3:
        required.append("src/TelemetryExporter.php")
    for rel in required:
        if not (php_dir / rel).is_file():
            errors.append(f"missing {rel}")
    if errors:
        return errors

    texts: dict[str, str] = {}
    for ext in ("*.php", "*.phtml"):
        for p in sorted(php_dir.rglob(ext)):
            rel = p.relative_to(php_dir).as_posix()
            raw = p.read_text(encoding="utf-8")
            texts[rel] = raw
            scan_php_file(raw, rel, errors)

    all_php = "\n".join(texts.values())

    # Stage 1 invariants.
    for needle in [
        "<?php",
        "declare(strict_types=1);",
        "namespace Solstice\\Observatory;",
        "enum Region: string",
        "readonly class Station",
        "/** ",
        "@param",
        "@return",
        "match (",
        "?->",
        "??",
        "<?=",
        "endforeach;",
        "<style>",
    ]:
        if needle not in all_php:
            errors.append(f"stage >= 1 requires {needle!r}")

    if stage >= 2:
        for needle in [
            "#[Attribute",
            "#[Route(",
            "#[Override]",
            "fn(",
            "<=>",
            "??=",
            "<<<",
            "float|int|null",
            "<option value=\"<?=",
        ]:
            if needle not in all_php:
                errors.append(f"stage >= 2 requires {needle!r}")

    if stage >= 3:
        for needle in [
            "interface TelemetryFormat",
            "trait LogsTelemetry",
            "try {",
            "catch (",
            "finally {",
            "throw new",
            "yield ",
            "self::",
            "static::",
            "__DIR__",
            "0x1F",
            "0b1010",
            "1_000",
            "1.5e-3",
            "<script>",
        ]:
            if needle not in all_php:
                errors.append(f"stage 3 requires {needle!r}")

    return errors


def main() -> int:
    ap = argparse.ArgumentParser(description="Verify Solstice PHP project")
    ap.add_argument("--stage", type=int, required=True, choices=range(1, 4))
    ap.add_argument("--dir", type=Path, required=True)
    args = ap.parse_args()

    errors = verify(args.dir, args.stage)
    if errors:
        print(
            f"verify_php (stage {args.stage}): FAILED ({len(errors)} error(s))",
            file=sys.stderr,
        )
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1
    print(f"verify_php (stage {args.stage}): OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
