/** Complex value representation and floating-point normalization helpers. */

import { CalcError } from "./errors.ts";

export const ZERO_SNAP = 1e-12;

/** Normalize -0 to +0 without altering small non-zero values. */
export function clearNegZero(x: number): number {
  return x === 0 ? 0 : x;
}

/** Snap residual floating-point noise and -0 to exact +0. */
export function snapZero(x: number): number {
  return Math.abs(x) < ZERO_SNAP ? 0 : x;
}

export class Complex {
  readonly re: number;
  readonly im: number;

  constructor(re: number, im: number = 0) {
    this.re = clearNegZero(re);
    this.im = clearNegZero(im);
  }

  static real(x: number): Complex {
    return new Complex(x, 0);
  }

  static imag(y: number): Complex {
    return new Complex(0, y);
  }

  get isReal(): boolean {
    return Math.abs(this.im) < ZERO_SNAP;
  }

  snapped(): Complex {
    return new Complex(snapZero(this.re), snapZero(this.im));
  }

  pos(): Complex {
    return new Complex(this.re, this.im);
  }

  neg(): Complex {
    return new Complex(-this.re, -this.im);
  }

  conj(): Complex {
    return new Complex(this.re, -this.im);
  }

  add(other: Complex): Complex {
    return new Complex(this.re + other.re, this.im + other.im);
  }

  sub(other: Complex): Complex {
    return new Complex(this.re - other.re, this.im - other.im);
  }

  mul(other: Complex): Complex {
    return new Complex(
      this.re * other.re - this.im * other.im,
      this.re * other.im + this.im * other.re,
    );
  }

  /** Smith's scaled complex division to avoid intermediate overflow. */
  div(other: Complex): Complex {
    if (other.re === 0 && other.im === 0) {
      throw new RangeError("division by zero");
    }
    if (Math.abs(other.re) >= Math.abs(other.im)) {
      const r = other.im / other.re;
      const denom = other.re + other.im * r;
      return new Complex(
        (this.re + this.im * r) / denom,
        (this.im - this.re * r) / denom,
      );
    }
    const r = other.re / other.im;
    const denom = other.im + other.re * r;
    return new Complex(
      (this.re * r + this.im) / denom,
      (this.im * r - this.re) / denom,
    );
  }
}

export function requireFinite(value: Complex, col?: number): Complex {
  if (!Number.isFinite(value.re) || !Number.isFinite(value.im)) {
    throw new CalcError("non-finite result", col);
  }
  return value;
}

export function requireReal(
  value: Complex,
  opName: string,
  col?: number,
): number {
  requireFinite(value, col);
  if (!value.isReal) {
    throw new CalcError(`${opName} requires a real value`, col);
  }
  return clearNegZero(value.re);
}
