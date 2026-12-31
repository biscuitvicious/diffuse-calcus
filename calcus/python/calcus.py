#!/usr/bin/env python3
"""calcus - command-line arithmetic calculator (Stage 1)."""

from __future__ import annotations

import math
import sys

ZERO_SNAP = 1e-12
DEFAULT_PRECISION = 9


def snap_zero(x: float) -> float:
    """Snap residual floating-point noise and -0.0 to exact +0.0."""
    if abs(x) < ZERO_SNAP:
        return 0.0
    return x


def format_real(value: float, precision: int = DEFAULT_PRECISION) -> str:
    """Format a finite float according to the canonical calcus rules."""
    if not math.isfinite(value):
        raise ValueError("non-finite result")
    x = snap_zero(value)
    if x == 0.0:
        return "0"
    ax = abs(x)
    if 1e-6 <= ax < 1e12:
        text = f"{x:.{precision}f}"
        if "." in text:
            text = text.rstrip("0").rstrip(".")
        return "0" if text == "-0" else text
    text = f"{x:.{precision}e}"
    mantissa, exp = text.split("e")
    if "." in mantissa:
        mantissa = mantissa.rstrip("0").rstrip(".")
    sign = "-" if exp.startswith("-") else ""
    digits = exp[1:].lstrip("0") or "0"
    return f"{mantissa}e{sign}{digits}"


def _skip_ws(expr: str, pos: int) -> int:
    n = len(expr)
    while pos < n and expr[pos] in " \t\n\r":
        pos += 1
    return pos


def _scan_number(expr: str, pos: int) -> tuple[float, int]:
    n = len(expr)
    start = pos
    saw_digits = False
    while pos < n and expr[pos].isascii() and expr[pos].isdigit():
        saw_digits = True
        pos += 1
    if pos < n and expr[pos] == ".":
        pos += 1
        while pos < n and expr[pos].isascii() and expr[pos].isdigit():
            saw_digits = True
            pos += 1
    if not saw_digits:
        raise ValueError(f"expected number at column {start + 1}")
    if pos < n and expr[pos] in "eE":
        pos += 1
        if pos < n and expr[pos] in "+-":
            pos += 1
        exp_start = pos
        while pos < n and expr[pos].isascii() and expr[pos].isdigit():
            pos += 1
        if pos == exp_start:
            raise ValueError(f"invalid exponent at column {start + 1}")
    return float(expr[start:pos]), pos


def _parse_unary(expr: str, pos: int) -> tuple[float, int]:
    pos = _skip_ws(expr, pos)
    if pos >= len(expr):
        raise ValueError("unexpected end of expression")
    ch = expr[pos]
    if ch == "+":
        return _parse_unary(expr, pos + 1)
    if ch == "-":
        val, pos = _parse_unary(expr, pos + 1)
        return -val, pos
    if (ch.isascii() and ch.isdigit()) or ch == ".":
        return _scan_number(expr, pos)
    raise ValueError(f"unexpected character {ch!r} at column {pos + 1}")


def evaluate(expr: str) -> float:
    """Evaluate a Stage 1 addition/subtraction expression."""
    val, pos = _parse_unary(expr, 0)
    while True:
        pos = _skip_ws(expr, pos)
        if pos >= len(expr):
            break
        op = expr[pos]
        if op not in "+-":
            raise ValueError(f"unexpected character {op!r} at column {pos + 1}")
        rhs, pos = _parse_unary(expr, pos + 1)
        val = val + rhs if op == "+" else val - rhs
    if not math.isfinite(val):
        raise ValueError("non-finite result")
    return val


def _extract_expr(argv: list[str]) -> str | None:
    if "--" in argv:
        sep = argv.index("--")
        if sep > 0:
            raise SystemExit(f"error: unknown option {argv[0]!r}")
        parts = argv[sep + 1 :]
    else:
        for arg in argv:
            if arg.startswith("-") and len(arg) > 1 and arg[1] not in "0123456789.":
                raise SystemExit(f"error: unknown option {arg!r}")
        parts = argv
    if not parts:
        return None
    return " ".join(parts)


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    try:
        expr = _extract_expr(args)
    except SystemExit as exc:
        print(exc, file=sys.stderr)
        return 2
    if expr is None:
        print("usage: calcus [--] <expr>...", file=sys.stderr)
        return 2
    try:
        result = evaluate(expr)
        print(format_real(result))
    except ValueError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
