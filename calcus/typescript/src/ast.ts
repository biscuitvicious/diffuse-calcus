/** Discriminated-union AST node definitions for parsed calcus expressions. */

export interface NumberLit {
  readonly kind: "number";
  readonly value: number;
  readonly col: number;
}

export interface ImagLit {
  readonly kind: "imag";
  readonly value: number;
  readonly col: number;
}

export interface IdentRef {
  readonly kind: "ident";
  readonly name: string;
  readonly col: number;
}

export interface UnaryOp {
  readonly kind: "unary";
  readonly op: "+" | "-";
  readonly operand: Expr;
  readonly col: number;
}

export interface BinaryOp {
  readonly kind: "binary";
  readonly op: "+" | "-" | "*" | "/" | "%" | "^";
  readonly left: Expr;
  readonly right: Expr;
  readonly col: number;
}

export interface CallExpr {
  readonly kind: "call";
  readonly name: string;
  readonly args: readonly Expr[];
  readonly col: number;
}

export type Expr =
  | NumberLit
  | ImagLit
  | IdentRef
  | UnaryOp
  | BinaryOp
  | CallExpr;
