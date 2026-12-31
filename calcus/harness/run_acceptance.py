#!/usr/bin/env python3
"""Black-box acceptance test runner for calcus implementations."""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

DEFAULT_VECTORS = Path(__file__).resolve().parent.parent / "spec" / "vectors.json"


def load_vectors(path: Path, stage: int) -> list[dict]:
    data = json.loads(path.read_text(encoding="utf-8"))
    vectors = data["vectors"]
    return [
        v
        for v in vectors
        if v["stage"] <= stage and v.get("max_stage", 99) >= stage
    ]


def check_vector(cmd: list[str], vec: dict, timeout: float) -> str | None:
    full_cmd = [*cmd, *vec["args"]]
    try:
        proc = subprocess.run(
            full_cmd,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
    except subprocess.TimeoutExpired:
        return f"timed out after {timeout:.1f}s: {full_cmd}"
    except OSError as exc:
        return f"failed to execute {full_cmd}: {exc}"

    exp_exit = vec["expected_exit"]
    if proc.returncode != exp_exit:
        return (
            f"exit code {proc.returncode} != expected {exp_exit}\n"
            f"  stdout: {proc.stdout!r}\n"
            f"  stderr: {proc.stderr!r}"
        )

    if "expected_stdout" in vec:
        actual = proc.stdout.rstrip("\r\n")
        expected = vec["expected_stdout"]
        if actual != expected:
            return f"stdout {actual!r} != expected {expected!r}"

    if exp_exit != 0 and not proc.stderr.strip():
        return "expected non-empty stderr on error exit"

    if "expected_stderr_contains" in vec:
        needle = vec["expected_stderr_contains"].lower()
        if needle not in proc.stderr.lower():
            return (
                f"stderr {proc.stderr!r} missing expected substring "
                f"{vec['expected_stderr_contains']!r}"
            )

    if exp_exit == 0 and vec["args"] in (["--help"], ["--version"]):
        if not proc.stdout.strip():
            return f"expected non-empty stdout for {vec['args'][0]}"

    return None


def parse_args(argv: list[str]) -> argparse.Namespace:
    if "--" in argv:
        sep = argv.index("--")
        runner_argv, cmd = argv[:sep], argv[sep + 1 :]
    else:
        runner_argv, cmd = argv, []

    parser = argparse.ArgumentParser(
        description="Run calcus acceptance vectors against a candidate command."
    )
    parser.add_argument(
        "--stage",
        type=int,
        choices=range(1, 6),
        required=True,
        help="Target calcus specification stage (1..5).",
    )
    parser.add_argument(
        "--vectors",
        type=Path,
        default=DEFAULT_VECTORS,
        help="Path to vectors JSON file.",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=5.0,
        help="Per-vector subprocess timeout in seconds.",
    )
    parser.add_argument(
        "--list",
        action="store_true",
        help="List selected vectors for the given stage and exit.",
    )
    args = parser.parse_args(runner_argv)
    args.cmd = cmd
    if not args.list and not args.cmd:
        parser.error("missing command after '--'")
    return args


def main(argv: list[str]) -> int:
    args = parse_args(argv)
    vectors = load_vectors(args.vectors, args.stage)
    if args.list:
        for v in vectors:
            max_s = f" (max_stage={v['max_stage']})" if "max_stage" in v else ""
            print(f"[stage {v['stage']}]{max_s} {v['id']}: {v['args']!r}")
        print(f"Total: {len(vectors)} vector(s) for stage {args.stage}")
        return 0

    failures: list[tuple[dict, str]] = []
    for vec in vectors:
        err = check_vector(args.cmd, vec, args.timeout)
        if err is not None:
            failures.append((vec, err))

    passed = len(vectors) - len(failures)
    for vec, err in failures:
        print(f"FAIL [{vec['id']}] args={vec['args']!r}\n  {err}", file=sys.stderr)

    print(
        f"calcus acceptance (stage {args.stage}): "
        f"{passed}/{len(vectors)} passed, {len(failures)} failed"
    )
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
