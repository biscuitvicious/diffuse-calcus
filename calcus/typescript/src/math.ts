/** Real and complex elementary, trigonometric, and hyperbolic operations. */

import { CalcError } from "./errors.ts";
import { Complex, requireFinite, requireReal } from "./value.ts";

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const ONE = Complex.real(1);
const I = Complex.imag(1);
const NEG_I = Complex.imag(-1);

export function roundHalfAway(x: number): number {
  return x >= 0 ? Math.floor(x + 0.5) : Math.ceil(x - 0.5);
}

export function sqrtComplex(z: Complex, col: number): Complex {
  if (z.isReal && z.re >= 0) {
    return Complex.real(Math.sqrt(z.re));
  }
  const r = Math.hypot(z.re, z.im);
  const re = Math.sqrt(Math.max(0, (r + z.re) / 2));
  const imMag = Math.sqrt(Math.max(0, (r - z.re) / 2));
  const im = z.im < 0 ? -imMag : imMag;
  return requireFinite(new Complex(re, im), col);
}

export function expComplex(z: Complex, col: number): Complex {
  const mag = Math.exp(z.re);
  return requireFinite(
    new Complex(mag * Math.cos(z.im), mag * Math.sin(z.im)),
    col,
  );
}

export function lnComplex(z: Complex, col: number): Complex {
  if (z.re === 0 && z.im === 0) {
    throw new CalcError("ln domain error: input cannot be zero", col);
  }
  return requireFinite(
    new Complex(Math.log(Math.hypot(z.re, z.im)), Math.atan2(z.im, z.re)),
    col,
  );
}

export function log10Complex(z: Complex, col: number): Complex {
  if (z.re === 0 && z.im === 0) {
    throw new CalcError("log10 domain error: input cannot be zero", col);
  }
  return requireFinite(lnComplex(z, col).div(Complex.real(Math.LN10)), col);
}

export function powComplex(base: Complex, exp: Complex, col: number): Complex {
  if (base.re === 0 && base.im === 0) {
    if (exp.re === 0 && exp.im === 0) {
      return ONE;
    }
    if (exp.re < 0 || (exp.re === 0 && exp.im !== 0)) {
      throw new CalcError(
        "0 cannot be raised to a negative or imaginary power",
        col,
      );
    }
    return Complex.real(0);
  }
  if (base.isReal && exp.isReal && (base.re > 0 || Number.isInteger(exp.re))) {
    return requireFinite(Complex.real(Math.pow(base.re, exp.re)), col);
  }
  return expComplex(exp.mul(lnComplex(base, col)), col);
}

export function argComplex(z: Complex, deg: boolean): Complex {
  const angle = Math.atan2(z.im, z.re);
  return Complex.real(deg ? angle * RAD_TO_DEG : angle);
}

export function sinComplex(z: Complex, deg: boolean, col: number): Complex {
  if (z.isReal) {
    return requireFinite(
      Complex.real(Math.sin(deg ? z.re * DEG_TO_RAD : z.re)),
      col,
    );
  }
  return requireFinite(
    new Complex(
      Math.sin(z.re) * Math.cosh(z.im),
      Math.cos(z.re) * Math.sinh(z.im),
    ),
    col,
  );
}

export function cosComplex(z: Complex, deg: boolean, col: number): Complex {
  if (z.isReal) {
    return requireFinite(
      Complex.real(Math.cos(deg ? z.re * DEG_TO_RAD : z.re)),
      col,
    );
  }
  return requireFinite(
    new Complex(
      Math.cos(z.re) * Math.cosh(z.im),
      -Math.sin(z.re) * Math.sinh(z.im),
    ),
    col,
  );
}

export function tanComplex(z: Complex, deg: boolean, col: number): Complex {
  if (z.isReal) {
    return requireFinite(
      Complex.real(Math.tan(deg ? z.re * DEG_TO_RAD : z.re)),
      col,
    );
  }
  const s = sinComplex(z, false, col);
  const c = cosComplex(z, false, col);
  try {
    return requireFinite(s.div(c), col);
  } catch {
    throw new CalcError("tan domain error: pole", col);
  }
}

export function asinComplex(z: Complex, deg: boolean, col: number): Complex {
  if (z.isReal && Math.abs(z.re) <= 1) {
    const angle = Math.asin(z.re);
    return Complex.real(deg ? angle * RAD_TO_DEG : angle);
  }
  const inside = ONE.sub(z.mul(z));
  const w = I.mul(z).add(sqrtComplex(inside, col));
  return requireFinite(NEG_I.mul(lnComplex(w, col)), col);
}

export function acosComplex(z: Complex, deg: boolean, col: number): Complex {
  if (z.isReal && Math.abs(z.re) <= 1) {
    const angle = Math.acos(z.re);
    return Complex.real(deg ? angle * RAD_TO_DEG : angle);
  }
  return requireFinite(
    Complex.real(Math.PI / 2).sub(asinComplex(z, false, col)),
    col,
  );
}

export function atanComplex(z: Complex, deg: boolean, col: number): Complex {
  if (z.isReal) {
    const angle = Math.atan(z.re);
    return Complex.real(deg ? angle * RAD_TO_DEG : angle);
  }
  const iz = I.mul(z);
  const num = ONE.add(iz);
  const den = ONE.sub(iz);
  if ((num.re === 0 && num.im === 0) || (den.re === 0 && den.im === 0)) {
    throw new CalcError("atan domain error: pole at +-i", col);
  }
  return requireFinite(
    Complex.imag(-0.5).mul(lnComplex(num.div(den), col)),
    col,
  );
}

export function atan2Real(
  y: Complex,
  x: Complex,
  deg: boolean,
  col: number,
): Complex {
  const ry = requireReal(y, "atan2", col);
  const rx = requireReal(x, "atan2", col);
  const angle = Math.atan2(ry, rx);
  return Complex.real(deg ? angle * RAD_TO_DEG : angle);
}

export function sinhComplex(z: Complex, col: number): Complex {
  if (z.isReal) {
    return requireFinite(Complex.real(Math.sinh(z.re)), col);
  }
  return requireFinite(
    new Complex(
      Math.sinh(z.re) * Math.cos(z.im),
      Math.cosh(z.re) * Math.sin(z.im),
    ),
    col,
  );
}

export function coshComplex(z: Complex, col: number): Complex {
  if (z.isReal) {
    return requireFinite(Complex.real(Math.cosh(z.re)), col);
  }
  return requireFinite(
    new Complex(
      Math.cosh(z.re) * Math.cos(z.im),
      Math.sinh(z.re) * Math.sin(z.im),
    ),
    col,
  );
}

export function tanhComplex(z: Complex, col: number): Complex {
  if (z.isReal) {
    return requireFinite(Complex.real(Math.tanh(z.re)), col);
  }
  const s = sinhComplex(z, col);
  const c = coshComplex(z, col);
  return requireFinite(s.div(c), col);
}
