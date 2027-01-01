#!/usr/bin/env node
/**
 * @file calcus — command-line arithmetic expression calculator (Stage 1).
 *
 * Uses modern ES module features: frozen token enums, a generator lexer driven
 * by sticky regular expressions, and canonical IEEE-754 formatting.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";

export const ZERO_SNAP = 1e-12;
export const DEFAULT_PRECISION = 9;

/** Frozen token-kind enumeration for lexical analysis. */
export const TokenKind = Object.freeze({
  NUMBER: "number",
  PLUS: "plus",
  MINUS: "minus",
  EOF: "eof",
});

/**
 * Error raised for lexical, syntax, or arithmetic failures.
 *
 * @extends Error
 */
export class CalcError extends Error {
  /**
   * @param {string} message Human-readable diagnostic message.
   * @param {number | null} [col=null] Optional 1-based UTF-8 byte column.
   */
  constructor(message, col = null) {
    super(message);
    this.name = "CalcError";
    this.col = col;
  }

  /**
   * Formats this error according to the calcus CLI diagnostic contract.
   *
   * @returns {string}
   */
  format() {
    return this.col !== null
      ? `error[col ${this.col}]: ${this.message}`
      : `error: ${this.message}`;
  }
}

const WS_RE = /[ \t\n\r]+/y;
const NUMBER_RE = /(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/y;

/**
 * Computes the 1-based UTF-8 byte column for a JS string code-unit index.
 *
 * @param {string} source Input expression string.
 * @param {number} index Code-unit index within `source`.
 * @returns {number}
 */
export function byteColumn(source, index) {
  return Buffer.byteLength(source.slice(0, index), "utf8") + 1;
}

/**
 * Lazily yields lexical tokens from `source` using sticky regexes.
 *
 * @param {string} source Input expression string.
 * @yields {{ kind: string, text: string, value: number, col: number }}
 */
export function* tokenize(source) {
  let index = 0;

  while (index < source.length) {
    WS_RE.lastIndex = index;
    const wsMatch = WS_RE.exec(source);
    if (wsMatch) {
      index = WS_RE.lastIndex;
      continue;
    }

    const col = byteColumn(source, index);

    NUMBER_RE.lastIndex = index;
    const numMatch = NUMBER_RE.exec(source);
    if (numMatch) {
      const text = numMatch[0];
      const value = Number(text);
      if (!Number.isFinite(value)) {
        throw new CalcError("number literal out of range", col);
      }
      index = NUMBER_RE.lastIndex;
      yield Object.freeze({ kind: TokenKind.NUMBER, text, value, col });
      continue;
    }

    const ch = source[index];
    if (ch === "+") {
      index += 1;
      yield Object.freeze({ kind: TokenKind.PLUS, text: ch, value: 0, col });
      continue;
    }
    if (ch === "-") {
      index += 1;
      yield Object.freeze({ kind: TokenKind.MINUS, text: ch, value: 0, col });
      continue;
    }

    throw new CalcError(`unexpected character '${ch}'`, col);
  }

  yield Object.freeze({
    kind: TokenKind.EOF,
    text: "",
    value: 0,
    col: byteColumn(source, source.length),
  });
}

/**
 * Eliminates `-0` and residual floating-point noise below `ZERO_SNAP`.
 *
 * @param {number} x
 * @returns {number}
 */
export function snapZero(x) {
  return Math.abs(x) < ZERO_SNAP ? 0 : x;
}

/**
 * Ensures `value` is finite, otherwise throws a `CalcError`.
 *
 * @param {number} value
 * @param {number | null} [col=null]
 * @returns {number}
 */
export function requireFinite(value, col = null) {
  if (!Number.isFinite(value)) {
    throw new CalcError("non-finite result", col);
  }
  return value;
}

/**
 * Strips trailing zeros and an optional trailing decimal point from a
 * fixed-point decimal string.
 *
 * @param {string} s
 * @returns {string}
 */
function stripTrailingZeros(s) {
  if (!s.includes(".")) {
    return s;
  }
  return s.replace(/\.?0+$/, "");
}

/**
 * Formats a real number using calcus canonical fixed/scientific rules.
 *
 * @param {number} raw
 * @param {number} [precision=DEFAULT_PRECISION]
 * @returns {string}
 */
export function formatReal(raw, precision = DEFAULT_PRECISION) {
  requireFinite(raw);
  const x = snapZero(raw);
  if (x === 0) {
    return "0";
  }

  const abs = Math.abs(x);
  if (abs >= 1e-6 && abs < 1e12) {
    const out = stripTrailingZeros(x.toFixed(precision));
    return out === "-0" ? "0" : out;
  }

  const expStr = x.toExponential(precision);
  const eIdx = expStr.indexOf("e");
  const mantissa = stripTrailingZeros(expStr.slice(0, eIdx));
  const sign = expStr[eIdx + 1] === "-" ? "-" : "";
  const digits = expStr.slice(eIdx + 2).replace(/^0+/, "") || "0";
  return `${mantissa}e${sign}${digits}`;
}

/**
 * Evaluates a Stage 1 additive expression with prefix `+`/`-`.
 *
 * @param {string} source Input expression string.
 * @returns {number}
 */
export function evalExpression(source) {
  const tokens = [...tokenize(source)];
  let pos = 0;

  const peek = () => tokens[pos] ?? tokens[tokens.length - 1];
  const advance = () => {
    const tok = peek();
    if (pos < tokens.length - 1) {
      pos += 1;
    }
    return tok;
  };

  const parsePrimary = () => {
    let sign = 1;
    while (peek().kind === TokenKind.PLUS || peek().kind === TokenKind.MINUS) {
      if (advance().kind === TokenKind.MINUS) {
        sign = -sign;
      }
    }
    const tok = peek();
    if (tok.kind !== TokenKind.NUMBER) {
      throw new CalcError("expected number", tok.col);
    }
    advance();
    return requireFinite(sign * tok.value, tok.col);
  };

  let acc = parsePrimary();
  while (peek().kind === TokenKind.PLUS || peek().kind === TokenKind.MINUS) {
    const op = advance();
    const rhs = parsePrimary();
    acc = requireFinite(op.kind === TokenKind.PLUS ? acc + rhs : acc - rhs, op.col);
  }

  const trailing = peek();
  if (trailing.kind !== TokenKind.EOF) {
    throw new CalcError(`unexpected token '${trailing.text}'`, trailing.col);
  }
  return acc;
}

/**
 * Parses CLI arguments into an expression string (Stage 1).
 *
 * @param {string[]} argv
 * @returns {{ expr: string } | { usageError: string }}
 */
export function parseArgs(argv) {
  const parts = [];
  let afterDoubleDash = false;

  for (const arg of argv) {
    if (!afterDoubleDash && arg === "--") {
      afterDoubleDash = true;
      continue;
    }
    if (!afterDoubleDash && arg.startsWith("-") && !/^-(?:\d|\.)/.test(arg)) {
      return { usageError: `unknown option '${arg}'` };
    }
    parts.push(arg);
  }

  if (parts.length === 0) {
    return { usageError: "missing expression" };
  }
  return { expr: parts.join(" ") };
}

/**
 * CLI entry point.
 *
 * @param {string[]} [argv=process.argv.slice(2)]
 * @param {{ stdout?: NodeJS.WritableStream, stderr?: NodeJS.WritableStream }} [io={}]
 * @returns {number} Exit status code (`0`, `1`, or `2`).
 */
export function main(argv = process.argv.slice(2), io = {}) {
  const stdout = io.stdout ?? process.stdout;
  const stderr = io.stderr ?? process.stderr;
  const parsed = parseArgs(argv);

  if ("usageError" in parsed) {
    stderr.write(`usage: calcus [--] <EXPR>...\nerror: ${parsed.usageError}\n`);
    return 2;
  }

  try {
    const value = evalExpression(parsed.expr);
    stdout.write(`${formatReal(value)}\n`);
    return 0;
  } catch (err) {
    if (err instanceof CalcError) {
      stderr.write(`${err.format()}\n`);
      return 1;
    }
    throw err;
  }
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  process.exitCode = main();
}
