/**
 * @file Canonical real, complex, and JSON formatters for calcus output.
 */

import { DEFAULT_PRECISION, ZERO_SNAP, requireFinite, snapZero } from "./errors.js";

/**
 * Strips trailing zeros and an optional trailing decimal point.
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
 * Formats a complex value according to calcus canonical rules.
 *
 * @param {import("./value.js").Complex} value
 * @param {number} [precision=DEFAULT_PRECISION]
 * @returns {string}
 */
export function formatComplex(value, precision = DEFAULT_PRECISION) {
  const re = snapZero(requireFinite(value.re));
  const im = snapZero(requireFinite(value.im));

  if (im === 0) {
    return formatReal(re, precision);
  }
  if (re === 0) {
    if (Math.abs(im - 1) < ZERO_SNAP) {
      return "i";
    }
    if (Math.abs(im + 1) < ZERO_SNAP) {
      return "-i";
    }
    return `${formatReal(im, precision)}i`;
  }

  const sign = im > 0 ? "+" : "-";
  const absIm = Math.abs(im);
  const mag =
    Math.abs(absIm - 1) < ZERO_SNAP ? "i" : `${formatReal(absIm, precision)}i`;
  return `${formatReal(re, precision)} ${sign} ${mag}`;
}

/**
 * Formats a result as a single-line RFC 8259 JSON object.
 *
 * @param {string} expr
 * @param {import("./value.js").Complex} value
 * @param {number} [precision=DEFAULT_PRECISION]
 * @returns {string}
 */
export function formatJson(expr, value, precision = DEFAULT_PRECISION) {
  const realNum = formatReal(value.re, precision);
  const imagNum = formatReal(value.im, precision);
  const formatted = formatComplex(value, precision);
  return `{"expr":${JSON.stringify(expr)},"real":${realNum},"imag":${imagNum},"formatted":${JSON.stringify(formatted)}}`;
}
