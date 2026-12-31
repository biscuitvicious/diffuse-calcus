"""Unit tests for Stage 1 calcus."""

from __future__ import annotations

import io
import math
import unittest
from contextlib import redirect_stderr, redirect_stdout

import calcus


class Stage1Tests(unittest.TestCase):
    def test_format_real_boundaries(self) -> None:
        self.assertEqual(calcus.format_real(-0.0), "0")
        self.assertEqual(calcus.format_real(5e-13), "0")
        self.assertEqual(calcus.format_real(-5e-13), "0")
        self.assertEqual(calcus.format_real(1e-6), "0.000001")
        self.assertEqual(calcus.format_real(9.999999999e11), "999999999900")
        self.assertEqual(calcus.format_real(1e12), "1e12")
        self.assertEqual(calcus.format_real(-2.5e-7), "-2.5e-7")
        self.assertEqual(calcus.format_real(1.5, precision=0), "2")
        with self.assertRaises(ValueError):
            calcus.format_real(math.inf)
        with self.assertRaises(ValueError):
            calcus.format_real(math.nan)

    def test_eval_edge_cases(self) -> None:
        self.assertEqual(calcus.evaluate("\t 1.0E+2 - .5 \r\n"), 99.5)
        self.assertEqual(calcus.evaluate("--+3"), 3.0)
        self.assertEqual(calcus.evaluate("1e-3 - 1e-3"), 0.0)
        with self.assertRaises(ValueError):
            calcus.evaluate("")
        with self.assertRaises(ValueError):
            calcus.evaluate(".")
        with self.assertRaises(ValueError):
            calcus.evaluate("1e")
        with self.assertRaises(ValueError):
            calcus.evaluate("1e+")
        with self.assertRaises(ValueError):
            calcus.evaluate("1 2")
        with self.assertRaises(ValueError):
            calcus.evaluate("1e309")

    def test_cli_edge_cases(self) -> None:
        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            code = calcus.main(["-2.5", "+", "5"])
        self.assertEqual(code, 0)
        self.assertEqual(out.getvalue(), "2.5\n")
        self.assertEqual(err.getvalue(), "")

        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            code = calcus.main(["--foo", "--", "1"])
        self.assertEqual(code, 2)
        self.assertIn("unknown option", err.getvalue())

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
            code = calcus.main(["1", "+"])
        self.assertEqual(code, 1)
        self.assertIn("error:", err.getvalue())


if __name__ == "__main__":
    unittest.main()
