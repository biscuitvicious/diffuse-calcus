/**
 * @file Immutable `Complex` number value class with ES2022 private fields.
 */

import { CalcError, ZERO_SNAP, requireFinite } from "./errors.js";

/**
 * Immutable complex number backed by private `#re` and `#im` fields.
 */
export class Complex {
  /** @type {number} */
  #re;
  /** @type {number} */
  #im;

  /**
   * @param {number} re Real component.
   * @param {number} [im=0] Imaginary component.
   */
  constructor(re, im = 0) {
    this.#re = re === 0 ? 0 : re;
    this.#im = im === 0 ? 0 : im;
  }

  /** @param {number} re */
  static real(re) {
    return new Complex(re, 0);
  }

  /** @param {number} im */
  static imag(im) {
    return new Complex(0, im);
  }

  /**
   * Constructs a finite complex number, normalizing `-0` to `+0`.
   *
   * @param {number} re
   * @param {number} im
   * @param {number | null} [col=null]
   * @returns {Complex}
   */
  static from(re, im, col = null) {
    return new Complex(requireFinite(re, col), requireFinite(im, col));
  }

  /** @returns {number} */
  get re() {
    return this.#re;
  }

  /** @returns {number} */
  get im() {
    return this.#im;
  }

  /** @returns {boolean} */
  get isReal() {
    return Math.abs(this.#im) < ZERO_SNAP;
  }

  /** @returns {number} */
  get modulus() {
    return Math.hypot(this.#re, this.#im);
  }

  /**
   * Extracts the real component, throwing if the imaginary part is non-zero.
   *
   * @param {string} context
   * @param {number | null} [col=null]
   * @returns {number}
   */
  requireReal(context, col = null) {
    if (!this.isReal) {
      throw new CalcError(`${context} requires a real value`, col);
    }
    return this.#re;
  }

  /** @param {Complex} rhs @param {number | null} [col=null] */
  add(rhs, col = null) {
    return Complex.from(this.#re + rhs.#re, this.#im + rhs.#im, col);
  }

  /** @param {Complex} rhs @param {number | null} [col=null] */
  sub(rhs, col = null) {
    return Complex.from(this.#re - rhs.#re, this.#im - rhs.#im, col);
  }

  /** @param {Complex} rhs @param {number | null} [col=null] */
  mul(rhs, col = null) {
    return Complex.from(
      this.#re * rhs.#re - this.#im * rhs.#im,
      this.#re * rhs.#im + this.#im * rhs.#re,
      col,
    );
  }

  /** @param {Complex} rhs @param {number | null} [col=null] */
  div(rhs, col = null) {
    const denom = rhs.#re * rhs.#re + rhs.#im * rhs.#im;
    if (denom === 0) {
      throw new CalcError("division by zero", col);
    }
    return Complex.from(
      (this.#re * rhs.#re + this.#im * rhs.#im) / denom,
      (this.#im * rhs.#re - this.#re * rhs.#im) / denom,
      col,
    );
  }

  /** @param {number | null} [col=null] */
  neg(col = null) {
    return Complex.from(-this.#re, -this.#im, col);
  }

  /** @param {number | null} [col=null] */
  conj(col = null) {
    return Complex.from(this.#re, -this.#im, col);
  }

  /** @param {number | null} [col=null] */
  arg(col = null) {
    return requireFinite(Math.atan2(this.#im, this.#re), col);
  }
}

export const IMAG_UNIT = Object.freeze(Complex.imag(1));
