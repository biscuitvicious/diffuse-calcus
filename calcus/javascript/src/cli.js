/**
 * @file Command-line option parsing and entry point for calcus.
 */

import { CalcError, DEFAULT_PRECISION, VERSION } from "./errors.js";
import { evalExpression } from "./eval.js";
import { formatComplex, formatJson } from "./format.js";

const USAGE = `usage: calcus [OPTIONS] [--] <EXPR>...

Options:
  --deg              Use degrees for real trig inputs and inverse/arg outputs
  --precision <N>    Decimal precision (0..=15, default ${DEFAULT_PRECISION})
  --json             Emit single-line JSON output
  -h, --help         Show this help message and exit
  -V, --version      Show version and exit
`;

/**
 * Parses a decimal precision integer in `0..=15`.
 *
 * @param {string} raw
 * @returns {number | null}
 */
function parsePrecision(raw) {
  if (!/^\d+$/.test(raw)) {
    return null;
  }
  const n = Number(raw);
  return n >= 0 && n <= 15 ? n : null;
}

/**
 * Parses CLI arguments into structured options or an early action/error.
 *
 * @param {string[]} argv
 */
export function parseArgs(argv) {
  let deg = false;
  let json = false;
  let precision = DEFAULT_PRECISION;
  let afterDoubleDash = false;
  const exprParts = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!afterDoubleDash && arg === "--") {
      afterDoubleDash = true;
      continue;
    }
    if (!afterDoubleDash) {
      if (arg === "--help" || arg === "-h") {
        return { action: "help" };
      }
      if (arg === "--version" || arg === "-V") {
        return { action: "version" };
      }
      if (arg === "--deg") {
        deg = true;
        continue;
      }
      if (arg === "--json") {
        json = true;
        continue;
      }
      if (arg === "--precision") {
        const next = argv[i + 1];
        if (next === undefined) {
          return { usageError: "--precision requires an integer in 0..=15" };
        }
        const parsed = parsePrecision(next);
        if (parsed === null) {
          return { usageError: `invalid precision '${next}' (expected 0..=15)` };
        }
        precision = parsed;
        i += 1;
        continue;
      }
      if (arg.startsWith("--precision=")) {
        const raw = arg.slice("--precision=".length);
        const parsed = parsePrecision(raw);
        if (parsed === null) {
          return { usageError: `invalid precision '${raw}' (expected 0..=15)` };
        }
        precision = parsed;
        continue;
      }
      if (arg.startsWith("-") && !/^-(?:\d|\.)/.test(arg)) {
        return { usageError: `unknown option '${arg}'` };
      }
    }
    exprParts.push(arg);
  }

  if (exprParts.length === 0) {
    return { usageError: "missing expression" };
  }
  return { expr: exprParts.join(" "), deg, json, precision };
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
    stderr.write(`error: ${parsed.usageError}\n${USAGE}`);
    return 2;
  }
  if (parsed.action === "help") {
    stdout.write(USAGE);
    return 0;
  }
  if (parsed.action === "version") {
    stdout.write(`calcus ${VERSION}\n`);
    return 0;
  }

  try {
    const value = evalExpression(parsed.expr, { deg: parsed.deg });
    const line = parsed.json
      ? formatJson(parsed.expr, value, parsed.precision)
      : formatComplex(value, parsed.precision);
    stdout.write(`${line}\n`);
    return 0;
  } catch (err) {
    if (err instanceof CalcError) {
      stderr.write(`${err.format()}\n`);
      return 1;
    }
    throw err;
  }
}
