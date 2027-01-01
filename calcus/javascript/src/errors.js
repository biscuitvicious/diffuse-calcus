/**
 * @file Shared numeric constants and error type for calcus.
 */

export const ZERO_SNAP = 1e-12;
export const DEFAULT_PRECISION = 9;
export const VERSION = "0.5.0";

/**
 * Error raised for lexical, syntax, arity, domain, or arithmetic failures.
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
