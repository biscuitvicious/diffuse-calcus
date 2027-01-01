import assert from "node:assert/strict";
import { test } from "node:test";

import { evaluate, formatReal, main } from "./calcus.ts";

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

test("formatReal boundaries", () => {
  assert.equal(formatReal(-0), "0");
  assert.equal(formatReal(5e-13), "0");
  assert.equal(formatReal(-5e-13), "0");
  assert.equal(formatReal(1e-6), "0.000001");
  assert.equal(formatReal(9.999999999e11), "999999999900");
  assert.equal(formatReal(1e12), "1e12");
  assert.equal(formatReal(-2.5e-7), "-2.5e-7");
  assert.equal(formatReal(1.5, 0), "2");
  assert.throws(() => formatReal(Number.POSITIVE_INFINITY));
  assert.throws(() => formatReal(Number.NaN));
});

test("evaluate edge cases", () => {
  assert.equal(evaluate("\t 1.0E+2 - .5 \r\n"), 99.5);
  assert.equal(evaluate("--+3"), 3);
  assert.equal(evaluate("1e-3 - 1e-3"), 0);
  for (const bad of ["", ".", "1e", "1e+", "1 2", "1e309"]) {
    assert.throws(() => evaluate(bad), bad);
  }
});

test("cli edge cases", () => {
  assert.deepEqual(capture(["-2.5", "+", "5"]), {
    code: 0,
    out: "2.5\n",
    err: "",
  });
  assert.equal(capture(["--foo", "--", "1"]).code, 2);
  assert.equal(capture(["--bogus"]).code, 2);
  assert.equal(capture(["--"]).code, 2);
  const errRes = capture(["1", "+"]);
  assert.equal(errRes.code, 1);
  assert.match(errRes.err, /^error:/);
});
