#!/usr/bin/env node
/** calcus - command-line arithmetic calculator (Stage 1). */

import { pathToFileURL } from "node:url";

const ZERO_SNAP = 1e-12;
const DEFAULT_PRECISION = 9;

export function snapZero(x: number): number {
  return Math.abs(x) < ZERO_SNAP ? 0 : x;
}

export function formatReal(
  value: number,
  precision: number = DEFAULT_PRECISION,
): string {
  if (!Number.isFinite(value)) {
    throw new Error("non-finite result");
  }
  const x = snapZero(value);
  if (x === 0) {
    return "0";
  }
  const ax = Math.abs(x);
  if (ax >= 1e-6 && ax < 1e12) {
    let text = x.toFixed(precision);
    if (text.includes(".")) {
      text = text.replace(/\.?0+$/, "");
    }
    return text === "-0" ? "0" : text;
  }
  const [rawMantissa = "0", rawExp = "+0"] = x.toExponential(precision).split("e");
  const mantissa = rawMantissa.includes(".")
    ? rawMantissa.replace(/\.?0+$/, "")
    : rawMantissa;
  const sign = rawExp.startsWith("-") ? "-" : "";
  const digits = rawExp.slice(1).replace(/^0+/, "") || "0";
  return `${mantissa}e${sign}${digits}`;
}

function isDigit(ch: string): boolean {
  return ch >= "0" && ch <= "9";
}

function skipWs(expr: string, start: number): number {
  let pos = start;
  while (pos < expr.length) {
    const ch = expr[pos];
    if (ch !== " " && ch !== "\t" && ch !== "\n" && ch !== "\r") {
      break;
    }
    pos += 1;
  }
  return pos;
}

function scanNumber(expr: string, start: number): [number, number] {
  let pos = start;
  let sawDigits = false;
  while (pos < expr.length && isDigit(expr[pos] ?? "")) {
    sawDigits = true;
    pos += 1;
  }
  if (pos < expr.length && expr[pos] === ".") {
    pos += 1;
    while (pos < expr.length && isDigit(expr[pos] ?? "")) {
      sawDigits = true;
      pos += 1;
    }
  }
  if (!sawDigits) {
    throw new Error(`expected number at column ${start + 1}`);
  }
  if (pos < expr.length && (expr[pos] === "e" || expr[pos] === "E")) {
    pos += 1;
    if (pos < expr.length && (expr[pos] === "+" || expr[pos] === "-")) {
      pos += 1;
    }
    const expStart = pos;
    while (pos < expr.length && isDigit(expr[pos] ?? "")) {
      pos += 1;
    }
    if (pos === expStart) {
      throw new Error(`invalid exponent at column ${start + 1}`);
    }
  }
  return [Number(expr.slice(start, pos)), pos];
}

function parseUnary(expr: string, start: number): [number, number] {
  const pos = skipWs(expr, start);
  if (pos >= expr.length) {
    throw new Error("unexpected end of expression");
  }
  const ch = expr[pos] ?? "";
  if (ch === "+") {
    return parseUnary(expr, pos + 1);
  }
  if (ch === "-") {
    const [val, next] = parseUnary(expr, pos + 1);
    return [-val, next];
  }
  if (isDigit(ch) || ch === ".") {
    return scanNumber(expr, pos);
  }
  throw new Error(`unexpected character '${ch}' at column ${pos + 1}`);
}

export function evaluate(expr: string): number {
  let [val, pos] = parseUnary(expr, 0);
  while (true) {
    pos = skipWs(expr, pos);
    if (pos >= expr.length) {
      break;
    }
    const op = expr[pos] ?? "";
    if (op !== "+" && op !== "-") {
      throw new Error(`unexpected character '${op}' at column ${pos + 1}`);
    }
    const [rhs, next] = parseUnary(expr, pos + 1);
    val = op === "+" ? val + rhs : val - rhs;
    pos = next;
  }
  if (!Number.isFinite(val)) {
    throw new Error("non-finite result");
  }
  return val;
}

class UsageError extends Error {}

function extractExpr(argv: readonly string[]): string | null {
  const sep = argv.indexOf("--");
  let parts: readonly string[];
  if (sep !== -1) {
    if (sep > 0) {
      throw new UsageError(`unknown option '${argv[0]}'`);
    }
    parts = argv.slice(sep + 1);
  } else {
    for (const arg of argv) {
      if (arg.startsWith("-") && arg.length > 1) {
        const second = arg[1] ?? "";
        if (!isDigit(second) && second !== ".") {
          throw new UsageError(`unknown option '${arg}'`);
        }
      }
    }
    parts = argv;
  }
  return parts.length === 0 ? null : parts.join(" ");
}

export interface Streams {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
}

const defaultStreams: Streams = {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
};

export function main(
  argv: readonly string[] = process.argv.slice(2),
  streams: Streams = defaultStreams,
): number {
  let expr: string | null;
  try {
    expr = extractExpr(argv);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    streams.stderr(`error: ${msg}\n`);
    return 2;
  }
  if (expr === null) {
    streams.stderr("usage: calcus [--] <expr>...\n");
    return 2;
  }
  try {
    streams.stdout(`${formatReal(evaluate(expr))}\n`);
    return 0;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    streams.stderr(`error: ${msg}\n`);
    return 1;
  }
}

if (
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.exitCode = main();
}
