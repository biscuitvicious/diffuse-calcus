/**
 * Complementary unit tests for calcus Stage 1 (uncovered internal branches).
 */

import assert from "node:assert/strict";
import { Writable } from "node:stream";
import { describe, it } from "node:test";

import {
  CalcError,
  byteColumn,
  evalExpression,
  formatReal,
  main,
  requireFinite,
  snapZero,
  tokenize,
} from "./calcus.js";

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

describe("stage 1 helpers and edge branches", () => {
  it("computes UTF-8 byte columns accurately", () => {
    assert.equal(byteColumn("1 + é", 0), 1);
    assert.equal(byteColumn("1 + é", 4), 5);
    assert.equal(byteColumn("é + @", 4), 6);
  });

  it("handles exponent literals, overflow, and unexpected characters", () => {
    assert.equal(evalExpression("1.5e2 + .5E+1"), 155);
    assert.throws(() => [...tokenize("1e999")], (e) => {
      return e instanceof CalcError && e.col === 1 && /out of range/.test(e.message);
    });
    assert.throws(() => evalExpression("1 + é"), (e) => {
      return e instanceof CalcError && e.col === 5;
    });
    assert.throws(() => evalExpression("1 + "), (e) => {
      return e instanceof CalcError && e.col === 5 && /expected number/.test(e.message);
    });
  });

  it("snaps negative zero and formats fixed/scientific boundaries", () => {
    assert.equal(Object.is(snapZero(-0), 0), true);
    assert.equal(snapZero(1e-13), 0);
    assert.equal(formatReal(-1e-13), "0");
    assert.equal(formatReal(1e12), "1e12");
    assert.equal(formatReal(2.5e-7), "2.5e-7");
    assert.equal(formatReal(-1e-10, 9), "-1e-10");
    assert.equal(formatReal(-0.000001, 2), "0");
    assert.equal(formatReal(42), "42");
    assert.throws(() => requireFinite(Infinity), CalcError);
    assert.throws(() => evalExpression("1e308 + 1e308"), /non-finite/);
  });

  it("reports usage errors with exit code 2 and supports --", () => {
    const missing = captureIo();
    assert.equal(main([], missing), 2);
    assert.match(missing.err, /missing expression/);

    const unknown = captureIo();
    assert.equal(main(["--bogus"], unknown), 2);
    assert.match(unknown.err, /unknown option/);

    const dash = captureIo();
    assert.equal(main(["--", "-2+5"], dash), 0);
    assert.equal(dash.out, "3\n");

    const bad = captureIo();
    assert.equal(main(["1 +"], bad), 1);
    assert.match(bad.err, /error\[col 4\]/);
  });
});
