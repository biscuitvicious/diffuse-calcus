#!/usr/bin/env python3
"""calcus - command-line arithmetic calculator (Stage 2)."""

from __future__ import annotations

import math
import sys
from dataclasses import dataclass
from enum import Enum, auto

ZERO_SNAP = 1e-12
DEFAULT_PRECISION = 9


class CalcError(Exception):
    """Lexical, syntax, or runtime evaluation error."""

    def __init__(self, message: str, col: int | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.col = col

    def format_diagnostic(self) -> str:
        if self.col is not None:
            return f"error[col {self.col}]: {self.message}"
        return f"error: {self.message}"


class TokenKind(Enum):
    NUMBER = auto()
    PLUS = auto()
    MINUS = auto()
    STAR = auto()
    SLASH = auto()
    PERCENT = auto()
    LPAREN = auto()
    RPAREN = auto()
    EOF = auto()


@dataclass(frozen=True, slots=True)
class Token:
    kind: TokenKind
    text: str
    col: int


_SINGLE_CHAR_TOKENS = {
    "+": TokenKind.PLUS,
    "-": TokenKind.MINUS,
    "*": TokenKind.STAR,
    "/": TokenKind.SLASH,
    "%": TokenKind.PERCENT,
    "(": TokenKind.LPAREN,
    ")": TokenKind.RPAREN,
}


class Lexer:
    """Tokenizer reporting 1-based UTF-8 byte columns."""

    def __init__(self, text: str) -> None:
        self._text = text
        self._pos = 0
        self._byte_col = 1

    def _advance(self) -> str:
        ch = self._text[self._pos]
        self._pos += 1
        self._byte_col += len(ch.encode("utf-8"))
        return ch

    def _skip_ws(self) -> None:
        while self._pos < len(self._text) and self._text[self._pos] in " \t\n\r":
            self._advance()

    def _scan_number(self, col: int) -> Token:
        start = self._pos
        saw_digits = False
        while (
            self._pos < len(self._text)
            and self._text[self._pos].isascii()
            and self._text[self._pos].isdigit()
        ):
            saw_digits = True
            self._advance()
        if self._pos < len(self._text) and self._text[self._pos] == ".":
            self._advance()
            while (
                self._pos < len(self._text)
                and self._text[self._pos].isascii()
                and self._text[self._pos].isdigit()
            ):
                saw_digits = True
                self._advance()
        if not saw_digits:
            raise CalcError("invalid number literal", col)
        if self._pos < len(self._text) and self._text[self._pos] in "eE":
            self._advance()
            if self._pos < len(self._text) and self._text[self._pos] in "+-":
                self._advance()
            exp_start = self._pos
            while (
                self._pos < len(self._text)
                and self._text[self._pos].isascii()
                and self._text[self._pos].isdigit()
            ):
                self._advance()
            if self._pos == exp_start:
                raise CalcError("invalid exponent in number literal", col)
        return Token(TokenKind.NUMBER, self._text[start : self._pos], col)

    def tokenize(self) -> list[Token]:
        tokens: list[Token] = []
        while True:
            self._skip_ws()
            if self._pos >= len(self._text):
                tokens.append(Token(TokenKind.EOF, "", self._byte_col))
                return tokens
            col = self._byte_col
            ch = self._text[self._pos]
            if (ch.isascii() and ch.isdigit()) or ch == ".":
                tokens.append(self._scan_number(col))
            elif (kind := _SINGLE_CHAR_TOKENS.get(ch)) is not None:
                self._advance()
                tokens.append(Token(kind, ch, col))
            else:
                raise CalcError(f"unexpected character {ch!r}", col)


def snap_zero(x: float) -> float:
    """Snap residual floating-point noise and -0.0 to exact +0.0."""
    if abs(x) < ZERO_SNAP:
        return 0.0
    return x


def require_finite(value: float, col: int | None = None) -> float:
    if not math.isfinite(value):
        raise CalcError("non-finite result", col)
    return value


def format_real(value: float, precision: int = DEFAULT_PRECISION) -> str:
    """Format a finite float according to the canonical calcus rules."""
    require_finite(value)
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


class Parser:
    """Recursive-descent parser and evaluator with precedence layers."""

    def __init__(self, tokens: list[Token]) -> None:
        self._tokens = tokens
        self._pos = 0

    def _peek(self) -> Token:
        return self._tokens[self._pos]

    def _advance(self) -> Token:
        tok = self._tokens[self._pos]
        self._pos += 1
        return tok

    def parse_all(self) -> float:
        if self._peek().kind == TokenKind.EOF:
            raise CalcError("empty expression", self._peek().col)
        value = self._parse_expr()
        tok = self._peek()
        if tok.kind != TokenKind.EOF:
            raise CalcError(f"unexpected token {tok.text!r}", tok.col)
        return require_finite(value)

    def _parse_expr(self) -> float:
        left = self._parse_term()
        while self._peek().kind in (TokenKind.PLUS, TokenKind.MINUS):
            op = self._advance()
            right = self._parse_term()
            left = left + right if op.kind == TokenKind.PLUS else left - right
        return left

    def _parse_term(self) -> float:
        left = self._parse_unary()
        while self._peek().kind in (TokenKind.STAR, TokenKind.SLASH, TokenKind.PERCENT):
            op = self._advance()
            right = self._parse_unary()
            if op.kind == TokenKind.STAR:
                left *= right
            elif op.kind == TokenKind.SLASH:
                if right == 0.0:
                    raise CalcError("division by zero", op.col)
                left /= right
            else:
                if right == 0.0:
                    raise CalcError("modulo by zero", op.col)
                left = math.fmod(left, right)
        return left

    def _parse_unary(self) -> float:
        tok = self._peek()
        if tok.kind == TokenKind.PLUS:
            self._advance()
            return self._parse_unary()
        if tok.kind == TokenKind.MINUS:
            self._advance()
            return -self._parse_unary()
        return self._parse_primary()

    def _parse_primary(self) -> float:
        tok = self._peek()
        if tok.kind == TokenKind.NUMBER:
            self._advance()
            return require_finite(float(tok.text), tok.col)
        if tok.kind == TokenKind.LPAREN:
            self._advance()
            val = self._parse_expr()
            closing = self._peek()
            if closing.kind != TokenKind.RPAREN:
                raise CalcError("unmatched '('; expected ')'", closing.col)
            self._advance()
            return val
        if tok.kind == TokenKind.EOF:
            raise CalcError("unexpected end of expression", tok.col)
        raise CalcError(f"unexpected token {tok.text!r}", tok.col)


def evaluate(expr: str) -> float:
    """Evaluate a Stage 2 arithmetic expression."""
    tokens = Lexer(expr).tokenize()
    return Parser(tokens).parse_all()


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
    except CalcError as exc:
        print(exc.format_diagnostic(), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
