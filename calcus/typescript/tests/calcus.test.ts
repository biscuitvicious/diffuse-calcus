import assert from "node:assert/strict";
import { test } from "node:test";

import { main, parseCliArgs } from "../src/cli.ts";
import {
  CalcError,
  Complex,
  VERSION,
  evaluate,
  formatComplex,
  formatJson,
  formatReal,
} from "../src/index.ts";
import { Lexer } from "../src/lexer.ts";

function capture(argv: readonly string[]): {
  code: number;
  out: string;
  err: string;
} {
  let out = "";
  let err = "";
  const code = main(argv, {
    stdout: (t) => {
      out += t;
    },
    stderr: (t) => {
      err += t;
    },
  });
  return { code, out, err };
}

test("formatReal and formatComplex branches", () => {
  assert.equal(formatComplex(new Complex(-0, -0)), "0");
  assert.equal(formatComplex(new Complex(5e-13, -5e-13)), "0");
  assert.equal(formatComplex(new Complex(0, 1)), "i");
  assert.equal(formatComplex(new Complex(0, -1)), "-i");
  assert.equal(formatComplex(new Complex(0, 2.5)), "2.5i");
  assert.equal(formatComplex(new Complex(0, -2.5)), "-2.5i");
  assert.equal(formatComplex(new Complex(1, 1)), "1 + i");
  assert.equal(formatComplex(new Complex(1, -1)), "1 - i");
  assert.equal(formatComplex(new Complex(3, -4)), "3 - 4i");
  assert.equal(formatReal(1e-6), "0.000001");
  assert.equal(formatReal(1e12), "1e12");
  assert.equal(formatReal(-2.5e-7), "-2.5e-7");
  assert.equal(formatReal(1.5, 0), "2");
  assert.equal(formatReal(Math.PI, 15), "3.141592653589793");
  assert.throws(() => formatReal(Number.POSITIVE_INFINITY), CalcError);
  assert.throws(() => formatComplex(new Complex(Number.NaN, 0)), CalcError);
});

test("formatJson escaping and canonical numbers", () => {
  const rawExpr = '1 + "2"\\\n\t';
  const line = formatJson(rawExpr, new Complex(-0, 3), 9);
  assert.equal(
    line,
    '{"expr":"1 + \\"2\\"\\\\\\n\\t","real":0,"imag":3,"formatted":"3i"}',
  );
  const parsed = JSON.parse(line) as {
    expr: string;
    real: number;
    imag: number;
    formatted: string;
  };
  assert.deepEqual(parsed, { expr: rawExpr, real: 0, imag: 3, formatted: "3i" });
});

test("complex elementary and branch cuts", () => {
  assert.equal(formatComplex(evaluate("(1 + 2i) / (1 - i)")), "-0.5 + 1.5i");
  assert.equal(formatComplex(evaluate("(3 + 4i) / 2i")), "2 - 1.5i");
  assert.equal(formatComplex(evaluate("sqrt(-1)")), "i");
  assert.equal(formatComplex(evaluate("sqrt(4)")), "2");
  assert.equal(formatComplex(evaluate("sqrt(-2i)")), "1 - i");
  assert.equal(formatComplex(evaluate("arg(-1)")), "3.141592654");
  assert.equal(formatComplex(evaluate("ln(-1)")), "3.141592654i");
  assert.equal(formatComplex(evaluate("log10(100)")), "2");
  assert.equal(formatComplex(evaluate("0 ^ 2")), "0");
  assert.equal(formatComplex(evaluate("(-2) ^ 3")), "-8");
  assert.equal(formatComplex(evaluate("(-2) ^ 0.5")), "1.414213562i");
  assert.equal(formatComplex(evaluate("round(-1.5)")), "-2");
  assert.equal(formatComplex(evaluate("round(1.5)")), "2");
  assert.equal(formatComplex(evaluate("ceil(2.1)")), "3");
  assert.equal(formatComplex(evaluate("floor(2.9)")), "2");
  assert.equal(formatComplex(evaluate("-7 % 3")), "-1");
  assert.equal(formatComplex(evaluate("2.5i + .5i")), "3i");
  assert.equal(formatComplex(evaluate("1e2i")), "100i");
  assert.equal(formatComplex(evaluate("\t 1.0E+2 - .5 \r\n")), "99.5");
  assert.equal(formatComplex(evaluate("--+3")), "3");
});

test("trig, hyperbolic, and degree mode", () => {
  const deg = { deg: true };
  assert.equal(formatComplex(evaluate("sin(90)", deg)), "1");
  assert.equal(formatComplex(evaluate("cos(60)", deg)), "0.5");
  assert.equal(formatComplex(evaluate("tan(45)", deg)), "1");
  assert.equal(formatComplex(evaluate("asin(1)", deg)), "90");
  assert.equal(formatComplex(evaluate("acos(0.5)", deg)), "60");
  assert.equal(formatComplex(evaluate("atan(1)", deg)), "45");
  assert.equal(formatComplex(evaluate("arg(i)", deg)), "90");
  assert.equal(formatComplex(evaluate("atan2(0, -1)", deg)), "180");
  // Complex inputs bypass degree scaling.
  assert.equal(formatComplex(evaluate("sin(i)", deg)), "1.175201194i");
  assert.equal(formatComplex(evaluate("cos(i)", deg)), "1.543080635");
  assert.equal(formatComplex(evaluate("tan(i)", deg)), "0.761594156i");
  assert.equal(
    formatComplex(evaluate("asin(2)", deg)),
    "1.570796327 - 1.316957897i",
  );
  assert.equal(formatComplex(evaluate("acos(2)", deg)), "1.316957897i");
  assert.equal(
    formatComplex(evaluate("atan(2i)", deg)),
    "1.570796327 + 0.549306144i",
  );
  assert.equal(formatComplex(evaluate("sinh(0)")), "0");
  assert.equal(formatComplex(evaluate("cosh(0)")), "1");
  assert.equal(formatComplex(evaluate("tanh(0)")), "0");
  assert.equal(formatComplex(evaluate("sinh(i)")), "0.841470985i");
  assert.equal(formatComplex(evaluate("cosh(i)")), "0.540302306");
  assert.equal(formatComplex(evaluate("tanh(i)")), "1.557407725i");
});

test("errors and lexer UTF-8 byte columns", () => {
  for (const expr of [
    "",
    "   ",
    ".",
    "1e",
    "1e+",
    "1info",
    "1 2",
    "1 + )",
    "(1 + 2",
    "1 + @",
    "1 +",
    "1e309",
    "1e309i",
    "5 / (0 + 0i)",
    "5 % 0",
    "0 ^ -1",
    "0 ^ i",
    "10 ^ 400",
    "ln(0)",
    "log10(0)",
    "exp(1000)",
    "sinh(1000)",
    "cosh(1000)",
    "atan(i)",
    "ceil(i)",
    "round(i)",
    "min(i, 1)",
    "max(1, i)",
    "atan2(1, i)",
    "sqrt()",
    "min(1)",
    "min(1, )",
    "min(1 2)",
    "unknown_const",
    "unknown_fn(1)",
  ]) {
    assert.throws(() => evaluate(expr), CalcError, expr);
  }
  assert.equal(new CalcError("boom").formatDiagnostic(), "error: boom");
  const lexer = new Lexer("éx");
  assert.equal(lexer.advanceChar(), "é");
  assert.equal(lexer.byteCol, 3);
});

test("cli flags and error exits", () => {
  const parsed = parseCliArgs(["--precision=4", "--deg", "--json", "--", "-2+5"]);
  assert.deepEqual(parsed.options, { deg: true, precision: 4, jsonOutput: true });
  assert.equal(parsed.expr, "-2+5");
  assert.equal(parsed.message, null);

  for (const flag of ["--help", "-h"]) {
    const res = capture([flag]);
    assert.equal(res.code, 0);
    assert.match(res.out, /usage: calcus/);
  }
  for (const flag of ["--version", "-V"]) {
    const res = capture([flag]);
    assert.equal(res.code, 0);
    assert.equal(res.out.trim(), `calcus ${VERSION}`);
  }
  for (const argv of [
    [],
    ["--"],
    ["--precision"],
    ["--precision", "-1", "1"],
    ["--precision", "16", "1"],
    ["--precision", "abc", "1"],
    ["--precision=99", "1"],
    ["--bogus", "1"],
  ]) {
    const res = capture(argv);
    assert.equal(res.code, 2, JSON.stringify(argv));
    assert.ok(res.err.trim().length > 0);
  }
  const errRes = capture(["1", "+", "*", "2"]);
  assert.equal(errRes.code, 1);
  assert.match(errRes.err, /^error\[col 5\]:/);

  const okRes = capture(["--precision", "0", "3.6"]);
  assert.equal(okRes.code, 0);
  assert.equal(okRes.out, "4\n");
});
