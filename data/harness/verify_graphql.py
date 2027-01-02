#!/usr/bin/env python3
"""Zero-dependency verifier for the Observatory Federation GraphQL project."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path


def scan_graphql_balance(text: str, label: str, errors: list[str]) -> None:
    """Verify balanced {}, (), [] and closed strings (including triple-quoted block strings)."""
    n = len(text)
    i = 0
    stack: list[str] = []
    matching = {"}": "{", ")": "(", "]": "["}
    while i < n:
        ch = text[i]
        # Line comment `# ...`
        if ch == "#":
            end = text.find("\n", i + 1)
            i = n if end == -1 else end + 1
            continue
        # Block string `""" ... """` (handles `\"""` escape)
        if text[i : i + 3] == '"""':
            i += 3
            while i < n:
                if text[i] == "\\" and text[i + 1 : i + 4] == '"""':
                    i += 4
                    continue
                if text[i : i + 3] == '"""':
                    i += 3
                    break
                i += 1
            else:
                errors.append(f'{label}: unclosed """ block string')
                return
            continue
        # Single-line string `"..."` (handles backslash escapes)
        if ch == '"':
            i += 1
            while i < n:
                c = text[i]
                if c == "\\":
                    i += 2
                    continue
                if c == '"':
                    i += 1
                    break
                if c == "\n":
                    errors.append(f"{label}: unclosed single-line string")
                    return
                i += 1
            else:
                errors.append(f"{label}: unclosed string")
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
    if stack:
        errors.append(f"{label}: unclosed delimiter(s): {''.join(stack)!r}")


def verify(gql_dir: Path, stage: int) -> list[str]:
    errors: list[str] = []
    required = ["Makefile", "README.md", "schema.graphql", "operations.gql"]
    if stage >= 3:
        required.append("federation.graphql")
    for rel in required:
        if not (gql_dir / rel).is_file():
            errors.append(f"missing {rel}")
    if errors:
        return errors

    texts: dict[str, str] = {}
    for ext in ("*.graphql", "*.gql"):
        for p in sorted(gql_dir.rglob(ext)):
            rel = p.relative_to(gql_dir).as_posix()
            raw = p.read_text(encoding="utf-8")
            texts[rel] = raw
            scan_graphql_balance(raw, rel, errors)

    all_gql = "\n".join(texts.values())

    # Stage 1 invariants.
    for needle in [
        '"""',
        "scalar ",
        "@specifiedBy",
        "interface Node",
        "implements Node & Timestamped",
        "enum RegionCode",
        "@deprecated",
        "input ObservationFilter",
        "schema {",
        "query StationOverview",
        "fragment StationCore on Station",
        "...StationCore",
        "mutation RecordObservation",
        "type: StationKind!",
        "input: RecordObservationInput!",
    ]:
        if needle not in all_gql:
            errors.append(f"stage >= 1 requires {needle!r}")

    if stage >= 2:
        for needle in [
            "union TelemetryEvent",
            "interface Calibrated",
            "repeatable on ",
            "@oneOf",
            "extend type Query",
            "type Subscription",
            "@defer(",
            "@stream(",
            "... on OpticalReading",
            "... on RadioBurst",
            "... on CalibrationDrift",
            "... on DomeAlert",
            "subscription LiveTelemetry",
            "-32.3801",
            "1.25e-3",
        ]:
            if needle not in all_gql:
                errors.append(f"stage >= 2 requires {needle!r}")

    if stage >= 3:
        for needle in [
            "extend schema",
            "@link(",
            "@key(",
            "@shareable",
            "@requires(",
            "@provides(",
            "@interfaceObject",
            "@composeDirective",
            "__schema",
            "__type(",
            "__typename",
            "fragment TelemetryEnvelope",
        ]:
            if needle not in all_gql:
                errors.append(f"stage 3 requires {needle!r}")

    return errors


def main() -> int:
    ap = argparse.ArgumentParser(description="Verify Observatory Federation GraphQL project")
    ap.add_argument("--stage", type=int, required=True, choices=range(1, 4))
    ap.add_argument("--dir", type=Path, required=True)
    args = ap.parse_args()

    errors = verify(args.dir, args.stage)
    if errors:
        print(
            f"verify_graphql (stage {args.stage}): FAILED ({len(errors)} error(s))",
            file=sys.stderr,
        )
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1
    print(f"verify_graphql (stage {args.stage}): OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
