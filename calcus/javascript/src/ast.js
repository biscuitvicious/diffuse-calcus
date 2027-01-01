/**
 * @file Frozen AST node factories for calcus expressions.
 */

export const ast = Object.freeze({
  number: (value, col) => Object.freeze({ kind: "number", value, col }),
  imag: (value, col) => Object.freeze({ kind: "imag", value, col }),
  ident: (name, col) => Object.freeze({ kind: "ident", name, col }),
  unary: (op, operand, col) => Object.freeze({ kind: "unary", op, operand, col }),
  binary: (op, left, right, col) =>
    Object.freeze({ kind: "binary", op, left, right, col }),
  call: (name, args, col) =>
    Object.freeze({ kind: "call", name, args: Object.freeze(args), col }),
});
