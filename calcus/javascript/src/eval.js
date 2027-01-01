/**
 * @file AST evaluator and built-in symbol/function dispatch tables.
 */

import { CalcError } from "./errors.js";
import {
  cAcos,
  cArg,
  cAsin,
  cAtan,
  cAtan2,
  cCos,
  cCosh,
  cExp,
  cLn,
  cLog10,
  cPow,
  cSin,
  cSinh,
  cSqrt,
  cTan,
  cTanh,
  roundHalfAway,
} from "./math.js";
import { parse } from "./parser.js";
import { Complex, IMAG_UNIT } from "./value.js";

/** Built-in mathematical constants. */
export const CONSTANTS = new Map([
  ["pi", Complex.real(Math.PI)],
  ["e", Complex.real(Math.E)],
  ["tau", Complex.real(2 * Math.PI)],
  ["i", IMAG_UNIT],
]);

/** Built-in function dispatch table. */
export const BUILTINS = new Map([
  ["sqrt", { arity: 1, fn: ([z], _ctx, col) => cSqrt(z, col) }],
  ["abs", { arity: 1, fn: ([z], _ctx, col) => Complex.from(z.modulus, 0, col) }],
  [
    "floor",
    {
      arity: 1,
      fn: ([z], _ctx, col) =>
        Complex.from(Math.floor(z.requireReal("floor", col)), 0, col),
    },
  ],
  [
    "ceil",
    {
      arity: 1,
      fn: ([z], _ctx, col) =>
        Complex.from(Math.ceil(z.requireReal("ceil", col)), 0, col),
    },
  ],
  [
    "round",
    {
      arity: 1,
      fn: ([z], _ctx, col) =>
        Complex.from(roundHalfAway(z.requireReal("round", col)), 0, col),
    },
  ],
  ["ln", { arity: 1, fn: ([z], _ctx, col) => cLn(z, col) }],
  ["log10", { arity: 1, fn: ([z], _ctx, col) => cLog10(z, col) }],
  ["exp", { arity: 1, fn: ([z], _ctx, col) => cExp(z, col) }],
  ["conj", { arity: 1, fn: ([z], _ctx, col) => z.conj(col) }],
  ["re", { arity: 1, fn: ([z], _ctx, col) => Complex.from(z.re, 0, col) }],
  ["im", { arity: 1, fn: ([z], _ctx, col) => Complex.from(z.im, 0, col) }],
  ["arg", { arity: 1, fn: ([z], ctx, col) => cArg(z, ctx.deg, col) }],
  ["sin", { arity: 1, fn: ([z], ctx, col) => cSin(z, ctx.deg, col) }],
  ["cos", { arity: 1, fn: ([z], ctx, col) => cCos(z, ctx.deg, col) }],
  ["tan", { arity: 1, fn: ([z], ctx, col) => cTan(z, ctx.deg, col) }],
  ["asin", { arity: 1, fn: ([z], ctx, col) => cAsin(z, ctx.deg, col) }],
  ["acos", { arity: 1, fn: ([z], ctx, col) => cAcos(z, ctx.deg, col) }],
  ["atan", { arity: 1, fn: ([z], ctx, col) => cAtan(z, ctx.deg, col) }],
  ["sinh", { arity: 1, fn: ([z], _ctx, col) => cSinh(z, col) }],
  ["cosh", { arity: 1, fn: ([z], _ctx, col) => cCosh(z, col) }],
  ["tanh", { arity: 1, fn: ([z], _ctx, col) => cTanh(z, col) }],
  [
    "min",
    {
      arity: 2,
      fn: ([a, b], _ctx, col) =>
        Complex.from(
          Math.min(a.requireReal("min", col), b.requireReal("min", col)),
          0,
          col,
        ),
    },
  ],
  [
    "max",
    {
      arity: 2,
      fn: ([a, b], _ctx, col) =>
        Complex.from(
          Math.max(a.requireReal("max", col), b.requireReal("max", col)),
          0,
          col,
        ),
    },
  ],
  ["pow", { arity: 2, fn: ([a, b], _ctx, col) => cPow(a, b, col) }],
  ["atan2", { arity: 2, fn: ([y, x], ctx, col) => cAtan2(y, x, ctx.deg, col) }],
]);

/**
 * Evaluates a parsed AST node under `options`.
 *
 * @param {Readonly<object>} node
 * @param {{ deg?: boolean }} [options={}]
 * @returns {Complex}
 */
export function evaluate(node, options = {}) {
  const ctx = { deg: Boolean(options.deg) };

  switch (node.kind) {
    case "number":
      return Complex.from(node.value, 0, node.col);
    case "imag":
      return Complex.from(0, node.value, node.col);
    case "ident": {
      if (!CONSTANTS.has(node.name)) {
        throw new CalcError(`unknown identifier '${node.name}'`, node.col);
      }
      return CONSTANTS.get(node.name);
    }
    case "unary": {
      const value = evaluate(node.operand, ctx);
      return node.op === "-" ? value.neg(node.col) : value;
    }
    case "binary": {
      const lhs = evaluate(node.left, ctx);
      const rhs = evaluate(node.right, ctx);
      switch (node.op) {
        case "+":
          return lhs.add(rhs, node.col);
        case "-":
          return lhs.sub(rhs, node.col);
        case "*":
          return lhs.mul(rhs, node.col);
        case "/":
          return lhs.div(rhs, node.col);
        case "%": {
          const a = lhs.requireReal("modulo", node.col);
          const b = rhs.requireReal("modulo", node.col);
          if (b === 0) {
            throw new CalcError("modulo by zero", node.col);
          }
          return Complex.from(a % b, 0, node.col);
        }
        case "^":
          return cPow(lhs, rhs, node.col);
        default:
          throw new CalcError(`unsupported operator '${node.op}'`, node.col);
      }
    }
    case "call": {
      const entry = BUILTINS.get(node.name);
      if (!entry) {
        throw new CalcError(`unknown function '${node.name}'`, node.col);
      }
      if (node.args.length !== entry.arity) {
        throw new CalcError(
          `function '${node.name}' expects ${entry.arity} argument(s), got ${node.args.length}`,
          node.col,
        );
      }
      const values = node.args.map((arg) => evaluate(arg, ctx));
      return entry.fn(values, ctx, node.col);
    }
    default:
      throw new CalcError(`invalid AST node '${node.kind}'`, node.col);
  }
}

/**
 * Parses and evaluates an expression string.
 *
 * @param {string} source
 * @param {{ deg?: boolean }} [options={}]
 * @returns {Complex}
 */
export function evalExpression(source, options = {}) {
  return evaluate(parse(source), options);
}
