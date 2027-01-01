/**
 * Complementary unit tests for calcus Stage 5 (uncovered internal branches).
 */

import assert from "node:assert/strict";
import { Writable } from "node:stream";
import { describe, it } from "node:test";

import {
  CalcError,
  Complex,
  byteColumn,
  evalExpression,
  evaluate,
  formatComplex,
  formatJson,
  formatReal,
  main,
  requireFinite,
  snapZero,
  tokenize,
} from "../src/index.js";

function captureIo() {
  let out = "";
  let err = "";
  const stdout = new Writable({
    write(chunk, _enc, cb) {
      out += chunk.toString();
      cb();
    },
  });
  const stderr = new Writable({
    write(chunk, _enc, cb) {
      err += chunk.toString();
      cb();
    },
  });
  return {
    stdout,
    stderr,
    get out() {
      return out;
    },
    get err() {
      return err;
    },
  };
}

describe("stage 5 modules, trigonometry, and CLI flags", () => {
  it("handles complex trig/hyperbolic branch cuts and singularities", () => {
    assert.equal(formatComplex(evalExpression("asin(2)")), "1.570796327 - 1.316957897i");
    assert.equal(formatComplex(evalExpression("acos(2)")), "1.316957897i");
    assert.equal(formatComplex(evalExpression("sin(1 + i)")), "1.298457581 + 0.634963915i");
    assert.equal(formatComplex(evalExpression("cos(1 + i)")), "0.833730025 - 0.988897706i");
    assert.equal(formatComplex(evalExpression("sinh(1 + i)")), "0.634963915 + 1.298457581i");
    assert.equal(formatComplex(evalExpression("cosh(1 + i)")), "0.833730025 + 0.988897706i");
    assert.equal(formatComplex(evalExpression("tanh(1)")), "0.761594156");
    assert.equal(formatComplex(evalExpression("arg(-1)", { deg: true })), "180");
    assert.equal(formatComplex(evalExpression("atan2(1, 1)", { deg: true })), "45");
    assert.equal(formatComplex(evalExpression("asin(0.5)", { deg: true })), "30");
    assert.equal(formatComplex(evalExpression("acos(0.5)", { deg: true })), "60");
    assert.equal(formatComplex(evalExpression("atan(1)", { deg: true })), "45");
    assert.throws(() => evalExpression("atan(i)"), /singularity/);
    assert.throws(() => evalExpression("atan2(i, 1)"), /requires a real value/);
    assert.throws(() => evalExpression("atan2(1, i)"), /requires a real value/);
  });

  it("handles complex formatting, real helpers, and domain errors", () => {
    assert.equal(byteColumn("1 + é", 4), 5);
    assert.equal(Object.is(snapZero(-0), 0), true);
    assert.equal(formatReal(1e12), "1e12");
    assert.equal(formatReal(2.5e-7), "2.5e-7");
    assert.equal(formatReal(-0.000001, 2), "0");
    assert.equal(formatComplex(Complex.imag(1)), "i");
    assert.equal(formatComplex(Complex.imag(-1)), "-i");
    assert.equal(formatComplex(new Complex(1, -1)), "1 - i");
    assert.equal(formatComplex(new Complex(0, 2.5)), "2.5i");
    assert.equal(
      formatJson('1+"a"', new Complex(3, 4), 9),
      '{"expr":"1+\\"a\\"","real":3,"imag":4,"formatted":"3 + 4i"}',
    );
    assert.throws(() => requireFinite(Infinity), CalcError);
    assert.throws(() => evalExpression("i % 2"), /requires a real value/);
    assert.throws(() => evalExpression("5 % 0"), /modulo by zero/);
    assert.throws(() => evalExpression("1 / 0"), /division by zero/);
    assert.throws(() => evalExpression("0^-1"), /raised to this exponent/);
    assert.throws(() => evalExpression("0^i"), /raised to this exponent/);
    assert.throws(() => evalExpression("ln(0)"), /ln domain error/);
    assert.throws(() => evalExpression("log10(0)"), /log10 domain error/);
    assert.throws(() => evalExpression("foo"), /unknown identifier/);
    assert.throws(() => evalExpression("bar(1)"), /unknown function/);
    assert.throws(() => evalExpression("sin()"), /expects 1 argument/);
    assert.throws(() => evalExpression("()"), /empty parentheses/);
    assert.throws(() => evalExpression("min(1, 2"), /expected '\)'/);
    assert.throws(() => evalExpression("1 2"), /unexpected token/);
    assert.throws(() => evalExpression("+"), /expected expression/);
    assert.throws(() => evalExpression("1 + é"), /unexpected character/);
    assert.throws(() => [...tokenize("1e999")], /out of range/);
    assert.throws(() => evaluate({ kind: "bogus", col: 1 }), /invalid AST/);
    assert.throws(
      () =>
        evaluate({
          kind: "binary",
          op: "?",
          left: { kind: "number", value: 1, col: 1 },
          right: { kind: "number", value: 2, col: 3 },
          col: 2,
        }),
      /unsupported operator/,
    );
  });

  it("handles CLI flags, help/version, and exit code 2 paths", () => {
    const help = captureIo();
    assert.equal(main(["--help"], help), 0);
    assert.match(help.out, /usage: calcus/);

    const ver = captureIo();
    assert.equal(main(["--version"], ver), 0);
    assert.match(ver.out, /^calcus \d+\.\d+\.\d+\n$/);

    const eqPrec = captureIo();
    assert.equal(main(["--precision=2", "pi"], eqPrec), 0);
    assert.equal(eqPrec.out, "3.14\n");

    const badPrec1 = captureIo();
    assert.equal(main(["--precision"], badPrec1), 2);
    const badPrec2 = captureIo();
    assert.equal(main(["--precision", "99", "1"], badPrec2), 2);
    const badPrec3 = captureIo();
    assert.equal(main(["--precision=abc", "1"], badPrec3), 2);
    const missing = captureIo();
    assert.equal(main([], missing), 2);
    const unknown = captureIo();
    assert.equal(main(["--bogus"], unknown), 2);

    const json = captureIo();
    assert.equal(main(["--json", "3+4i"], json), 0);
    assert.equal(
      json.out,
      '{"expr":"3+4i","real":3,"imag":4,"formatted":"3 + 4i"}\n',
    );

    const bad = captureIo();
    assert.equal(main(["atan(i)"], bad), 1);
    assert.match(bad.err, /error\[col 1\]/);
  });
});
