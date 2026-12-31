"""Unit tests for Stage 2 calcus."""

from __future__ import annotations

import io
import math
import unittest
from contextlib import redirect_stderr, redirect_stdout

import calcus


class Stage2Tests(unittest.TestCase):
    def test_format_real_boundaries(self) -> None:
        self.assertEqual(calcus.format_real(-0.0), "0")
        self.assertEqual(calcus.format_real(5e-13), "0")
        self.assertEqual(calcus.format_real(1e-6), "0.000001")
        self.assertEqual(calcus.format_real(1e12), "1e12")
        self.assertEqual(calcus.format_real(-2.5e-7), "-2.5e-7")
        self.assertEqual(calcus.format_real(1.5, precision=0), "2")
        with self.assertRaises(calcus.CalcError):
            calcus.format_real(math.inf)
        with self.assertRaises(calcus.CalcError):
            calcus.format_real(math.nan)

    def test_precedence_and_fmod(self) -> None:
        self.assertEqual(calcus.evaluate("\t 1.0E+2 - .5 \r\n"), 99.5)
        self.assertEqual(calcus.evaluate("--+3"), 3.0)
        self.assertEqual(calcus.evaluate("-7 % 3"), -1.0)
        self.assertEqual(calcus.evaluate("7 % -3"), 1.0)
        self.assertEqual(calcus.evaluate("(((42)))"), 42.0)
        self.assertEqual(calcus.evaluate("10 / 2 * 3"), 15.0)

    def test_span_diagnostics_and_utf8_cols(self) -> None:
        cases = [
            ("", 1),
            ("   ", 4),
            (".", 1),
            ("1e", 1),
            ("1e+", 1),
            ("1 2", 3),
            ("1 + )", 5),
            ("(1 + 2", 7),
            ("1 + @", 5),
            ("1 +", 4),
            ("1 + é", 5),
        ]
        for expr, expected_col in cases:
            with self.subTest(expr=expr):
                with self.assertRaises(calcus.CalcError) as ctx:
                    calcus.evaluate(expr)
                self.assertEqual(ctx.exception.col, expected_col)
                self.assertIn(f"col {expected_col}", ctx.exception.format_diagnostic())

        lexer = calcus.Lexer("éx")
        self.assertEqual(lexer._advance(), "é")
        self.assertEqual(lexer._byte_col, 3)

        err = calcus.CalcError("boom")
        self.assertEqual(err.format_diagnostic(), "error: boom")

        with self.assertRaises(calcus.CalcError):
            calcus.evaluate("1e309")
        with self.assertRaises(calcus.CalcError):
            calcus.evaluate("5 / 0")
        with self.assertRaises(calcus.CalcError):
            calcus.evaluate("5 % 0")

    def test_cli_edge_cases(self) -> None:
        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            code = calcus.main(["-2.5", "+", "5"])
        self.assertEqual(code, 0)
        self.assertEqual(out.getvalue(), "2.5\n")

        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            code = calcus.main(["--foo", "--", "1"])
        self.assertEqual(code, 2)

        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            code = calcus.main(["--bogus"])
        self.assertEqual(code, 2)

        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            code = calcus.main(["--"])
        self.assertEqual(code, 2)

        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            code = calcus.main(["1", "+", "*", "2"])
        self.assertEqual(code, 1)
        self.assertIn("error[col 5]:", err.getvalue())


if __name__ == "__main__":
    unittest.main()
