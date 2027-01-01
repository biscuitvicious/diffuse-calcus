/** Canonical real, complex, and RFC-8259 JSON formatting. */

import { CalcError } from "./errors.ts";
import { ZERO_SNAP, Complex, requireFinite, snapZero } from "./value.ts";

export const DEFAULT_PRECISION = 9;

export function formatReal(
  value: number,
  precision: number = DEFAULT_PRECISION,
): string {
  if (!Number.isFinite(value)) {
    throw new CalcError("non-finite result");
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

export function formatComplex(
  value: Complex,
  precision: number = DEFAULT_PRECISION,
): string {
  requireFinite(value);
  const z = value.snapped();
  if (z.im === 0) {
    return formatReal(z.re, precision);
  }
  if (z.re === 0) {
    if (Math.abs(z.im - 1) < ZERO_SNAP) {
      return "i";
    }
    if (Math.abs(z.im + 1) < ZERO_SNAP) {
      return "-i";
    }
    return `${formatReal(z.im, precision)}i`;
  }
  const sign = z.im > 0 ? "+" : "-";
  const aim = Math.abs(z.im);
  const mag =
    Math.abs(aim - 1) < ZERO_SNAP ? "i" : `${formatReal(aim, precision)}i`;
  return `${formatReal(z.re, precision)} ${sign} ${mag}`;
}

export function formatJson(
  expr: string,
  value: Complex,
  precision: number = DEFAULT_PRECISION,
): string {
  const z = requireFinite(value).snapped();
  const escapedExpr = JSON.stringify(expr);
  const realNum = formatReal(z.re, precision);
  const imagNum = formatReal(z.im, precision);
  const escapedFmt = JSON.stringify(formatComplex(z, precision));
  return `{"expr":${escapedExpr},"real":${realNum},"imag":${imagNum},"formatted":${escapedFmt}}`;
}
