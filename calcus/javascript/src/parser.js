/**
 * @file Recursive-descent AST parser with ES2022 private state.
 */

import { ast } from "./ast.js";
import { CalcError } from "./errors.js";
import { TokenKind, tokenize } from "./lexer.js";

/**
 * Recursive-descent parser producing frozen AST nodes.
 */
export class Parser {
  /** @type {ReadonlyArray<{ kind: string, text: string, value: number, col: number }>} */
  #tokens;
  /** @type {number} */
  #pos = 0;

  /**
   * @param {Iterable<{ kind: string, text: string, value: number, col: number }>} tokens
   */
  constructor(tokens) {
    this.#tokens = [...tokens];
  }

  /** @returns {{ kind: string, text: string, value: number, col: number }} */
  #peek() {
    return this.#tokens[this.#pos] ?? this.#tokens[this.#tokens.length - 1];
  }

  /** @returns {{ kind: string, text: string, value: number, col: number }} */
  #advance() {
    const tok = this.#peek();
    if (this.#pos < this.#tokens.length - 1) {
      this.#pos += 1;
    }
    return tok;
  }

  /**
   * @param {string} kind
   * @param {string} message
   */
  #expect(kind, message) {
    const tok = this.#peek();
    if (tok.kind !== kind) {
      throw new CalcError(message, tok.col);
    }
    return this.#advance();
  }

  /** @returns {Readonly<object>} */
  parse() {
    const expr = this.#parseExpr();
    const trailing = this.#peek();
    if (trailing.kind !== TokenKind.EOF) {
      throw new CalcError(`unexpected token '${trailing.text}'`, trailing.col);
    }
    return expr;
  }

  /** @returns {Readonly<object>} */
  #parseExpr() {
    let left = this.#parseTerm();
    while (
      this.#peek().kind === TokenKind.PLUS ||
      this.#peek().kind === TokenKind.MINUS
    ) {
      const op = this.#advance();
      const right = this.#parseTerm();
      left = ast.binary(op.text, left, right, op.col);
    }
    return left;
  }

  /** @returns {Readonly<object>} */
  #parseTerm() {
    let left = this.#parseUnary();
    while (
      this.#peek().kind === TokenKind.STAR ||
      this.#peek().kind === TokenKind.SLASH ||
      this.#peek().kind === TokenKind.PERCENT
    ) {
      const op = this.#advance();
      const right = this.#parseUnary();
      left = ast.binary(op.text, left, right, op.col);
    }
    return left;
  }

  /** @returns {Readonly<object>} */
  #parseUnary() {
    if (
      this.#peek().kind === TokenKind.PLUS ||
      this.#peek().kind === TokenKind.MINUS
    ) {
      const op = this.#advance();
      return ast.unary(op.text, this.#parseUnary(), op.col);
    }
    return this.#parsePower();
  }

  /** @returns {Readonly<object>} */
  #parsePower() {
    const base = this.#parsePrimary();
    if (this.#peek().kind === TokenKind.CARET) {
      const op = this.#advance();
      const exponent = this.#parseUnary();
      return ast.binary("^", base, exponent, op.col);
    }
    return base;
  }

  /** @returns {Readonly<object>} */
  #parsePrimary() {
    const tok = this.#peek();
    if (tok.kind === TokenKind.NUMBER) {
      this.#advance();
      return ast.number(tok.value, tok.col);
    }
    if (tok.kind === TokenKind.IMAG) {
      this.#advance();
      return ast.imag(tok.value, tok.col);
    }
    if (tok.kind === TokenKind.IDENT) {
      this.#advance();
      if (this.#peek().kind === TokenKind.LPAREN) {
        return this.#parseCall(tok);
      }
      return ast.ident(tok.text, tok.col);
    }
    if (tok.kind === TokenKind.LPAREN) {
      this.#advance();
      if (this.#peek().kind === TokenKind.RPAREN) {
        throw new CalcError("empty parentheses", this.#peek().col);
      }
      const inner = this.#parseExpr();
      this.#expect(TokenKind.RPAREN, "expected ')'");
      return inner;
    }
    throw new CalcError("expected expression", tok.col);
  }

  /**
   * @param {{ text: string, col: number }} ident
   * @returns {Readonly<object>}
   */
  #parseCall(ident) {
    this.#advance();
    const args = [];
    if (this.#peek().kind !== TokenKind.RPAREN) {
      args.push(this.#parseExpr());
      while (this.#peek().kind === TokenKind.COMMA) {
        this.#advance();
        args.push(this.#parseExpr());
      }
    }
    this.#expect(TokenKind.RPAREN, "expected ')'");
    return ast.call(ident.text, args, ident.col);
  }
}

/**
 * Convenience helper to tokenize and parse `source` into an AST.
 *
 * @param {string} source
 * @returns {Readonly<object>}
 */
export function parse(source) {
  return new Parser(tokenize(source)).parse();
}
