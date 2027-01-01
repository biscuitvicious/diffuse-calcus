/** AST evaluator and built-in function dispatch table. */

import type { Expr } from "./ast.ts";
import { CalcError } from "./errors.ts";
import { Lexer } from "./lexer.ts";
import {
  acosComplex,
  argComplex,
  asinComplex,
  atan2Real,
  atanComplex,
  cosComplex,
  coshComplex,
  expComplex,
  lnComplex,
  log10Complex,
  powComplex,
  roundHalfAway,
  sinComplex,
  sinhComplex,
  sqrtComplex,
  tanComplex,
  tanhComplex,
} from "./math.ts";
import { Parser } from "./parser.ts";
import { Complex, requireFinite, requireReal } from "./value.ts";

export interface Options {
  readonly deg?: boolean;
  readonly precision?: number;
  readonly jsonOutput?: boolean;
}

type BuiltinFn = (
  args: readonly Complex[],
  deg: boolean,
  col: number,
) => Complex;

export interface BuiltinSpec {
  readonly arity: number;
  readonly func: BuiltinFn;
}

const CONSTANTS: Readonly<Record<string, Complex>> = {
  pi: Complex.real(Math.PI),
  e: Complex.real(Math.E),
  tau: Complex.real(Math.PI * 2),
  i: Complex.imag(1),
};

function argAt(args: readonly Complex[], idx: number): Complex {
  return args[idx] ?? Complex.real(0);
}

const BUILTINS = {
  sqrt: { arity: 1, func: (a, _d, c) => sqrtComplex(argAt(a, 0), c) },
  abs: {
    arity: 1,
    func: (a) => Complex.real(Math.hypot(argAt(a, 0).re, argAt(a, 0).im)),
  },
  floor: {
    arity: 1,
    func: (a, _d, c) => Complex.real(Math.floor(requireReal(argAt(a, 0), "floor", c))),
  },
  ceil: {
    arity: 1,
    func: (a, _d, c) => Complex.real(Math.ceil(requireReal(argAt(a, 0), "ceil", c))),
  },
  round: {
    arity: 1,
    func: (a, _d, c) => Complex.real(roundHalfAway(requireReal(argAt(a, 0), "round", c))),
  },
  ln: { arity: 1, func: (a, _d, c) => lnComplex(argAt(a, 0), c) },
  log10: { arity: 1, func: (a, _d, c) => log10Complex(argAt(a, 0), c) },
  exp: { arity: 1, func: (a, _d, c) => expComplex(argAt(a, 0), c) },
  conj: { arity: 1, func: (a) => argAt(a, 0).conj() },
  re: { arity: 1, func: (a) => Complex.real(argAt(a, 0).re) },
  im: { arity: 1, func: (a) => Complex.real(argAt(a, 0).im) },
  arg: { arity: 1, func: (a, d) => argComplex(argAt(a, 0), d) },
  sin: { arity: 1, func: (a, d, c) => sinComplex(argAt(a, 0), d, c) },
  cos: { arity: 1, func: (a, d, c) => cosComplex(argAt(a, 0), d, c) },
  tan: { arity: 1, func: (a, d, c) => tanComplex(argAt(a, 0), d, c) },
  asin: { arity: 1, func: (a, d, c) => asinComplex(argAt(a, 0), d, c) },
  acos: { arity: 1, func: (a, d, c) => acosComplex(argAt(a, 0), d, c) },
  atan: { arity: 1, func: (a, d, c) => atanComplex(argAt(a, 0), d, c) },
  sinh: { arity: 1, func: (a, _d, c) => sinhComplex(argAt(a, 0), c) },
  cosh: { arity: 1, func: (a, _d, c) => coshComplex(argAt(a, 0), c) },
  tanh: { arity: 1, func: (a, _d, c) => tanhComplex(argAt(a, 0), c) },
  min: {
    arity: 2,
    func: (a, _d, c) =>
      Complex.real(
        Math.min(
          requireReal(argAt(a, 0), "min", c),
          requireReal(argAt(a, 1), "min", c),
        ),
      ),
  },
  max: {
    arity: 2,
    func: (a, _d, c) =>
      Complex.real(
        Math.max(
          requireReal(argAt(a, 0), "max", c),
          requireReal(argAt(a, 1), "max", c),
        ),
      ),
  },
  pow: { arity: 2, func: (a, _d, c) => powComplex(argAt(a, 0), argAt(a, 1), c) },
  atan2: {
    arity: 2,
    func: (a, d, c) => atan2Real(argAt(a, 0), argAt(a, 1), d, c),
  },
} satisfies Record<string, BuiltinSpec>;

const BUILTIN_MAP: Readonly<Record<string, BuiltinSpec>> = BUILTINS;

export function evalExpr(expr: Expr, deg: boolean): Complex {
  switch (expr.kind) {
    case "number":
      return Complex.real(expr.value);
    case "imag":
      return Complex.imag(expr.value);
    case "ident": {
      const val = CONSTANTS[expr.name];
      if (val === undefined) {
        throw new CalcError(`unknown identifier '${expr.name}'`, expr.col);
      }
      return val;
    }
    case "unary": {
      const val = evalExpr(expr.operand, deg);
      return expr.op === "+" ? val.pos() : val.neg();
    }
    case "binary": {
      const a = evalExpr(expr.left, deg);
      const b = evalExpr(expr.right, deg);
      switch (expr.op) {
        case "+":
          return requireFinite(a.add(b), expr.col);
        case "-":
          return requireFinite(a.sub(b), expr.col);
        case "*":
          return requireFinite(a.mul(b), expr.col);
        case "/":
          try {
            return requireFinite(a.div(b), expr.col);
          } catch {
            throw new CalcError("division by zero", expr.col);
          }
        case "%": {
          const ra = requireReal(a, "%", expr.col);
          const rb = requireReal(b, "%", expr.col);
          if (rb === 0) {
            throw new CalcError("modulo by zero", expr.col);
          }
          return requireFinite(Complex.real(ra % rb), expr.col);
        }
        case "^":
          return powComplex(a, b, expr.col);
      }
    }
    case "call": {
      const spec = BUILTIN_MAP[expr.name];
      if (spec === undefined) {
        throw new CalcError(`unknown function '${expr.name}'`, expr.col);
      }
      if (expr.args.length !== spec.arity) {
        const noun = spec.arity === 1 ? "argument" : "arguments";
        throw new CalcError(
          `function '${expr.name}' expects ${spec.arity} ${noun}, got ${expr.args.length}`,
          expr.col,
        );
      }
      const args = expr.args.map((arg) => evalExpr(arg, deg));
      return spec.func(args, deg, expr.col);
    }
  }
}

export function evaluate(exprText: string, options: Options = {}): Complex {
  const ast = new Parser(new Lexer(exprText).tokenize()).parseAll();
  return requireFinite(evalExpr(ast, options.deg ?? false));
}
