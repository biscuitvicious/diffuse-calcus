/** Recursive-descent parser building an explicit calcus AST. */

import type { Expr } from "./ast.ts";
import { CalcError } from "./errors.ts";
import type { Token } from "./lexer.ts";

export class Parser {
  readonly #tokens: readonly Token[];
  #pos = 0;

  constructor(tokens: readonly Token[]) {
    this.#tokens = tokens;
  }

  #peek(): Token {
    return this.#tokens[this.#pos] ?? { kind: "eof", text: "", col: 1 };
  }

  #advance(): Token {
    const tok = this.#peek();
    this.#pos += 1;
    return tok;
  }

  parseAll(): Expr {
    if (this.#peek().kind === "eof") {
      throw new CalcError("empty expression", this.#peek().col);
    }
    const expr = this.#parseExpr();
    const tok = this.#peek();
    if (tok.kind !== "eof") {
      throw new CalcError(`unexpected token '${tok.text}'`, tok.col);
    }
    return expr;
  }

  #parseExpr(): Expr {
    let left = this.#parseTerm();
    while (this.#peek().kind === "plus" || this.#peek().kind === "minus") {
      const tok = this.#advance();
      const op = tok.kind === "plus" ? "+" : "-";
      const right = this.#parseTerm();
      left = { kind: "binary", op, left, right, col: tok.col };
    }
    return left;
  }

  #parseTerm(): Expr {
    let left = this.#parseUnary();
    while (
      this.#peek().kind === "star" ||
      this.#peek().kind === "slash" ||
      this.#peek().kind === "percent"
    ) {
      const tok = this.#advance();
      const op = tok.kind === "star" ? "*" : tok.kind === "slash" ? "/" : "%";
      const right = this.#parseUnary();
      left = { kind: "binary", op, left, right, col: tok.col };
    }
    return left;
  }

  #parseUnary(): Expr {
    const tok = this.#peek();
    if (tok.kind === "plus" || tok.kind === "minus") {
      this.#advance();
      const op = tok.kind === "plus" ? "+" : "-";
      return { kind: "unary", op, operand: this.#parseUnary(), col: tok.col };
    }
    return this.#parsePower();
  }

  #parsePower(): Expr {
    const base = this.#parsePrimary();
    if (this.#peek().kind === "caret") {
      const tok = this.#advance();
      const exponent = this.#parseUnary();
      return {
        kind: "binary",
        op: "^",
        left: base,
        right: exponent,
        col: tok.col,
      };
    }
    return base;
  }

  #parseCallArgs(): Expr[] {
    this.#advance(); // '('
    const args: Expr[] = [];
    if (this.#peek().kind === "rparen") {
      this.#advance();
      return args;
    }
    while (true) {
      args.push(this.#parseExpr());
      const tok = this.#peek();
      if (tok.kind === "comma") {
        this.#advance();
        continue;
      }
      if (tok.kind === "rparen") {
        this.#advance();
        return args;
      }
      throw new CalcError("expected ',' or ')' in function call", tok.col);
    }
  }

  #parsePrimary(): Expr {
    const tok = this.#peek();
    if (tok.kind === "number" || tok.kind === "imag") {
      this.#advance();
      const value = Number(tok.text);
      if (!Number.isFinite(value)) {
        throw new CalcError(`non-finite ${tok.kind} literal`, tok.col);
      }
      return { kind: tok.kind, value, col: tok.col };
    }
    if (tok.kind === "ident") {
      this.#advance();
      if (this.#peek().kind === "lparen") {
        return {
          kind: "call",
          name: tok.text,
          args: this.#parseCallArgs(),
          col: tok.col,
        };
      }
      return { kind: "ident", name: tok.text, col: tok.col };
    }
    if (tok.kind === "lparen") {
      this.#advance();
      const expr = this.#parseExpr();
      const closing = this.#peek();
      if (closing.kind !== "rparen") {
        throw new CalcError("unmatched '('; expected ')'", closing.col);
      }
      this.#advance();
      return expr;
    }
    if (tok.kind === "eof") {
      throw new CalcError("unexpected end of expression", tok.col);
    }
    throw new CalcError(`unexpected token '${tok.text}'`, tok.col);
  }
}
