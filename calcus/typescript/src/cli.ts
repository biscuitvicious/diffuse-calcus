/** Command-line interface and exit-code routing for calcus. */

import { CalcError } from "./errors.ts";
import { evaluate } from "./eval.ts";
import type { Options } from "./eval.ts";
import { DEFAULT_PRECISION, formatComplex, formatJson } from "./format.ts";
import { VERSION } from "./index.ts";
import { isDigit } from "./lexer.ts";

export const USAGE = `usage: calcus [OPTIONS] [--] <EXPR>...

options:
  --deg              Use degrees for real trig inputs and inverse/arg outputs
  --precision <N>    Decimal precision in 0..=15 (default 9)
  --json             Emit a single-line JSON object
  --help, -h         Print this help text and exit
  --version, -V      Print version information and exit`;

export interface Streams {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
}

const defaultStreams: Streams = {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
};

export interface ParsedCli {
  readonly options: Required<Options>;
  readonly expr: string | null;
  readonly message: string | null;
}

function parsePrecision(raw: string): number {
  if (!/^-?\d+$/.test(raw)) {
    throw new Error(`invalid precision '${raw}': expected integer 0..=15`);
  }
  const value = Number.parseInt(raw, 10);
  if (value < 0 || value > 15) {
    throw new Error(`precision ${value} out of range: expected 0..=15`);
  }
  return value;
}

export function parseCliArgs(argv: readonly string[]): ParsedCli {
  let deg = false;
  let precision = DEFAULT_PRECISION;
  let jsonOutput = false;
  const parts: string[] = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? "";
    if (arg === "--") {
      parts.push(...argv.slice(i + 1));
      break;
    }
    if (arg === "--help" || arg === "-h") {
      return {
        options: { deg, precision, jsonOutput },
        expr: null,
        message: USAGE,
      };
    }
    if (arg === "--version" || arg === "-V") {
      return {
        options: { deg, precision, jsonOutput },
        expr: null,
        message: `calcus ${VERSION}`,
      };
    }
    if (arg === "--deg") {
      deg = true;
    } else if (arg === "--json") {
      jsonOutput = true;
    } else if (arg === "--precision") {
      const next = argv[i + 1];
      if (next === undefined) {
        throw new Error("missing value for --precision");
      }
      i += 1;
      precision = parsePrecision(next);
    } else if (arg.startsWith("--precision=")) {
      precision = parsePrecision(arg.slice("--precision=".length));
    } else if (arg.startsWith("-") && arg.length > 1) {
      const second = arg[1] ?? "";
      if (!isDigit(second) && second !== ".") {
        throw new Error(`unknown option '${arg}'`);
      }
      parts.push(arg);
    } else {
      parts.push(arg);
    }
  }

  return {
    options: { deg, precision, jsonOutput },
    expr: parts.length === 0 ? null : parts.join(" "),
    message: null,
  };
}

export function run(
  argv: readonly string[],
  streams: Streams = defaultStreams,
): number {
  let parsed: ParsedCli;
  try {
    parsed = parseCliArgs(argv);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    streams.stderr(`error: ${msg}\n`);
    return 2;
  }
  if (parsed.message !== null) {
    streams.stdout(`${parsed.message}\n`);
    return 0;
  }
  if (parsed.expr === null) {
    streams.stderr(`${USAGE}\n`);
    return 2;
  }
  try {
    const result = evaluate(parsed.expr, parsed.options);
    const line = parsed.options.jsonOutput
      ? formatJson(parsed.expr, result, parsed.options.precision)
      : formatComplex(result, parsed.options.precision);
    streams.stdout(`${line}\n`);
    return 0;
  } catch (err) {
    if (err instanceof CalcError) {
      streams.stderr(`${err.formatDiagnostic()}\n`);
    } else {
      const msg = err instanceof Error ? err.message : String(err);
      streams.stderr(`error: ${msg}\n`);
    }
    return 1;
  }
}

export function main(
  argv: readonly string[] = process.argv.slice(2),
  streams: Streams = defaultStreams,
): number {
  return run(argv, streams);
}
