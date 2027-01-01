/**
 * @file Complex elementary, trigonometric, and hyperbolic math operations.
 */

import { CalcError, requireFinite } from "./errors.js";
import { Complex, IMAG_UNIT } from "./value.js";

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/**
 * Rounds half away from zero (unlike `Math.round`, which rounds `-0.5` to `0`).
 *
 * @param {number} x
 * @returns {number}
 */
export function roundHalfAway(x) {
  return x >= 0 ? Math.floor(x + 0.5) : Math.ceil(x - 0.5);
}

/** @param {Complex} z @param {number | null} [col=null] */
export function cSqrt(z, col = null) {
  if (z.isReal && z.re >= 0) {
    return Complex.from(Math.sqrt(z.re), 0, col);
  }
  const r = z.modulus;
  const re = Math.sqrt(Math.max(0, (r + z.re) / 2));
  const imMag = Math.sqrt(Math.max(0, (r - z.re) / 2));
  return Complex.from(re, z.im < 0 ? -imMag : imMag, col);
}

/** @param {Complex} z @param {number | null} [col=null] */
export function cExp(z, col = null) {
  const mag = Math.exp(z.re);
  return Complex.from(mag * Math.cos(z.im), mag * Math.sin(z.im), col);
}

/** @param {Complex} z @param {number | null} [col=null] */
export function cLn(z, col = null) {
  const r = z.modulus;
  if (r === 0) {
    throw new CalcError("ln domain error (argument is 0)", col);
  }
  return Complex.from(Math.log(r), Math.atan2(z.im, z.re), col);
}

/** @param {Complex} z @param {number | null} [col=null] */
export function cLog10(z, col = null) {
  if (z.modulus === 0) {
    throw new CalcError("log10 domain error (argument is 0)", col);
  }
  return cLn(z, col).div(Complex.real(Math.LN10), col);
}

/**
 * Complex exponentiation with Stage 4/5 zero-base domain rules (`0^0 = 1`).
 *
 * @param {Complex} base
 * @param {Complex} exp
 * @param {number | null} [col=null]
 */
export function cPow(base, exp, col = null) {
  if (base.modulus === 0) {
    if (exp.isReal && exp.re === 0) {
      return Complex.real(1);
    }
    if (exp.re < 0 || (exp.re === 0 && !exp.isReal)) {
      throw new CalcError("0 cannot be raised to this exponent", col);
    }
    return Complex.real(0);
  }
  if (base.isReal && exp.isReal && (base.re > 0 || Number.isInteger(exp.re))) {
    return Complex.from(base.re ** exp.re, 0, col);
  }
  return cExp(cLn(base, col).mul(exp, col), col);
}

/** @param {Complex} z @param {boolean} deg @param {number | null} [col=null] */
export function cSin(z, deg, col = null) {
  if (z.isReal) {
    const angle = deg ? z.re * DEG_TO_RAD : z.re;
    return Complex.from(Math.sin(angle), 0, col);
  }
  return Complex.from(
    Math.sin(z.re) * Math.cosh(z.im),
    Math.cos(z.re) * Math.sinh(z.im),
    col,
  );
}

/** @param {Complex} z @param {boolean} deg @param {number | null} [col=null] */
export function cCos(z, deg, col = null) {
  if (z.isReal) {
    const angle = deg ? z.re * DEG_TO_RAD : z.re;
    return Complex.from(Math.cos(angle), 0, col);
  }
  return Complex.from(
    Math.cos(z.re) * Math.cosh(z.im),
    -Math.sin(z.re) * Math.sinh(z.im),
    col,
  );
}

/** @param {Complex} z @param {boolean} deg @param {number | null} [col=null] */
export function cTan(z, deg, col = null) {
  return cSin(z, deg, col).div(cCos(z, deg, col), col);
}

/** @param {Complex} z @param {number | null} [col=null] */
export function cSinh(z, col = null) {
  if (z.isReal) {
    return Complex.from(Math.sinh(z.re), 0, col);
  }
  return Complex.from(
    Math.sinh(z.re) * Math.cos(z.im),
    Math.cosh(z.re) * Math.sin(z.im),
    col,
  );
}

/** @param {Complex} z @param {number | null} [col=null] */
export function cCosh(z, col = null) {
  if (z.isReal) {
    return Complex.from(Math.cosh(z.re), 0, col);
  }
  return Complex.from(
    Math.cosh(z.re) * Math.cos(z.im),
    Math.sinh(z.re) * Math.sin(z.im),
    col,
  );
}

/** @param {Complex} z @param {number | null} [col=null] */
export function cTanh(z, col = null) {
  return cSinh(z, col).div(cCosh(z, col), col);
}

/**
 * Principal complex arcsine: `-i * ln(i*z + sqrt(1 - z^2))`.
 *
 * @param {Complex} z
 * @param {boolean} deg
 * @param {number | null} [col=null]
 */
export function cAsin(z, deg, col = null) {
  if (z.isReal && Math.abs(z.re) <= 1) {
    const raw = Math.asin(z.re);
    return Complex.from(deg ? raw * RAD_TO_DEG : raw, 0, col);
  }
  const inner = IMAG_UNIT.mul(z, col).add(
    cSqrt(Complex.real(1).sub(z.mul(z, col), col), col),
    col,
  );
  return IMAG_UNIT.neg(col).mul(cLn(inner, col), col);
}

/**
 * Principal complex arccosine: `-i * ln(z + i * sqrt(1 - z^2))`.
 *
 * @param {Complex} z
 * @param {boolean} deg
 * @param {number | null} [col=null]
 */
export function cAcos(z, deg, col = null) {
  if (z.isReal && Math.abs(z.re) <= 1) {
    const raw = Math.acos(z.re);
    return Complex.from(deg ? raw * RAD_TO_DEG : raw, 0, col);
  }
  const inner = z.add(
    IMAG_UNIT.mul(cSqrt(Complex.real(1).sub(z.mul(z, col), col), col), col),
    col,
  );
  return IMAG_UNIT.neg(col).mul(cLn(inner, col), col);
}

/**
 * Principal complex arctangent: `(i / 2) * ln((i + z) / (i - z))`.
 *
 * @param {Complex} z
 * @param {boolean} deg
 * @param {number | null} [col=null]
 */
export function cAtan(z, deg, col = null) {
  if (z.isReal) {
    const raw = Math.atan(z.re);
    return Complex.from(deg ? raw * RAD_TO_DEG : raw, 0, col);
  }
  const num = IMAG_UNIT.add(z, col);
  const den = IMAG_UNIT.sub(z, col);
  if (den.modulus === 0) {
    throw new CalcError("atan singularity at ±i", col);
  }
  return Complex.imag(0.5).mul(cLn(num.div(den, col), col), col);
}

/**
 * Real-only 2-argument arctangent `atan2(y, x)`.
 *
 * @param {Complex} y
 * @param {Complex} x
 * @param {boolean} deg
 * @param {number | null} [col=null]
 */
export function cAtan2(y, x, deg, col = null) {
  const yr = y.requireReal("atan2", col);
  const xr = x.requireReal("atan2", col);
  const raw = requireFinite(Math.atan2(yr, xr), col);
  return Complex.from(deg ? raw * RAD_TO_DEG : raw, 0, col);
}

/** @param {Complex} z @param {boolean} deg @param {number | null} [col=null] */
export function cArg(z, deg, col = null) {
  const raw = z.arg(col);
  return Complex.from(deg ? raw * RAD_TO_DEG : raw, 0, col);
}
