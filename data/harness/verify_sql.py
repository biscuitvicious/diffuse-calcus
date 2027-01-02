#!/usr/bin/env python3
"""Zero-dependency verifier for the Observatory Telemetry SQL project."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path


def scan_sql_balance(text: str, label: str, errors: list[str]) -> None:
    """Verify balanced parentheses, block comments, quotes, and $$ blocks."""
    n = len(text)
    i = 0
    paren = 0
    while i < n:
        ch = text[i]
        if text[i : i + 2] == "--":
            end = text.find("\n", i + 2)
            i = n if end == -1 else end + 1
            continue
        if text[i : i + 2] == "/*":
            end = text.find("*/", i + 2)
            if end == -1:
                errors.append(f"{label}: unclosed /* block comment")
                return
            i = end + 2
            continue
        if ch in {"'", '"'}:
            q = ch
            i += 1
            while i < n:
                if text[i] == q:
                    if i + 1 < n and text[i + 1] == q:
                        i += 2
                    else:
                        i += 1
                        break
                else:
                    i += 1
            else:
                errors.append(f"{label}: unclosed {q} quote")
                return
            continue
        if text[i : i + 2] == "$$":
            end = text.find("$$", i + 2)
            if end == -1:
                errors.append(f"{label}: unclosed $$ dollar-quoted block")
                return
            i = end + 2
            continue
        if ch == "(":
            paren += 1
        elif ch == ")":
            paren -= 1
            if paren < 0:
                errors.append(f"{label}: unexpected ')'")
                return
        i += 1
    if paren != 0:
        errors.append(f"{label}: unbalanced parentheses (depth={paren})")


def verify(sql_dir: Path, stage: int) -> list[str]:
    errors: list[str] = []
    required = ["Makefile", "README.md", "schema.sql", "queries.sql"]
    if stage >= 3:
        required.append("migrations/002_partitioned_rollup.sql")
    for rel in required:
        if not (sql_dir / rel).is_file():
            errors.append(f"missing {rel}")
    if errors:
        return errors

    texts: dict[str, str] = {}
    for p in sorted(sql_dir.rglob("*.sql")):
        rel = p.relative_to(sql_dir).as_posix()
        raw = p.read_text(encoding="utf-8")
        texts[rel] = raw
        scan_sql_balance(raw, rel, errors)

    all_sql = "\n".join(texts.values())
    upper = all_sql.upper()

    # Stage 1 invariants.
    for needle in [
        "CREATE TABLE",
        "PRIMARY KEY",
        "FOREIGN KEY",
        "ON CONFLICT",
        "RETURNING",
        "WITH ",
        "''",
        "/*",
        "--",
        "$1",
        ":region",
    ]:
        if needle.upper() not in upper:
            errors.append(f"stage >= 1 requires {needle!r}")

    if stage >= 2:
        for needle in [
            "WITH RECURSIVE",
            "UNION ALL",
            "OVER (",
            "PARTITION BY",
            "ROWS BETWEEN",
            "FILTER (WHERE",
            "LEFT JOIN LATERAL",
            "->>",
            "@>",
            "!~*",
            "MATERIALIZED VIEW",
            "GENERATED ALWAYS AS",
        ]:
            if needle.upper() not in upper:
                errors.append(f"stage >= 2 requires {needle!r}")

    if stage >= 3:
        for needle in [
            "PARTITION BY RANGE",
            "CREATE OR REPLACE FUNCTION",
            "$$",
            "CREATE TRIGGER",
            "EXPLAIN (ANALYZE",
            "DISTINCT ON",
            "FETCH FIRST",
            "NULLS LAST",
            "SAVEPOINT",
            "EXCEPT",
        ]:
            if needle.upper() not in upper:
                errors.append(f"stage 3 requires {needle!r}")

    return errors


def main() -> int:
    ap = argparse.ArgumentParser(description="Verify Observatory Telemetry SQL project")
    ap.add_argument("--stage", type=int, required=True, choices=range(1, 4))
    ap.add_argument("--dir", type=Path, required=True)
    args = ap.parse_args()

    errors = verify(args.dir, args.stage)
    if errors:
        print(f"verify_sql (stage {args.stage}): FAILED ({len(errors)} error(s))", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1
    print(f"verify_sql (stage {args.stage}): OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
