/** Tokenizer with 1-based UTF-8 byte columns and imaginary literals. */

import { CalcError } from "./errors.ts";

export type TokenKind =
  | "number"
  | "imag"
  | "ident"
  | "plus"
  | "minus"
  | "star"
  | "slash"
  | "percent"
  | "caret"
  | "lparen"
  | "rparen"
  | "comma"
  | "eof";

export interface Token {
  readonly kind: TokenKind;
  readonly text: string;
  readonly col: number;
}

const SINGLE_CHAR_TOKENS: Readonly<Record<string, TokenKind>> = {
  "+": "plus",
  "-": "minus",
  "*": "star",
  "/": "slash",
  "%": "percent",
  "^": "caret",
  "(": "lparen",
  ")": "rparen",
  ",": "comma",
};

export function isDigit(ch: string): boolean {
  return ch >= "0" && ch <= "9";
}

function isIdentStart(ch: string): boolean {
  return (
    (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_"
  );
}

function isIdentCont(ch: string): boolean {
  return isIdentStart(ch) || isDigit(ch);
}

export class Lexer {
  readonly #text: string;
  #pos = 0;
  #byteCol = 1;

  constructor(text: string) {
    this.#text = text;
  }

  get byteCol(): number {
    return this.#byteCol;
  }

  advanceChar(): string {
    const code = this.#text.codePointAt(this.#pos);
    if (code === undefined) {
      return "";
    }
    const ch = String.fromCodePoint(code);
    this.#pos += ch.length;
    this.#byteCol += Buffer.byteLength(ch, "utf8");
    return ch;
  }

  #peek(): string {
    return this.#text[this.#pos] ?? "";
  }

  #skipWs(): void {
    while (this.#pos < this.#text.length) {
      const ch = this.#peek();
      if (ch !== " " && ch !== "\t" && ch !== "\n" && ch !== "\r") {
        break;
      }
      this.advanceChar();
    }
  }

  #scanDigits(): boolean {
    let saw = false;
    while (this.#pos < this.#text.length && isDigit(this.#peek())) {
      saw = true;
      this.advanceChar();
    }
    return saw;
  }

  #scanNumber(col: number): Token {
    const start = this.#pos;
    let sawDigits = this.#scanDigits();
    if (this.#peek() === ".") {
      this.advanceChar();
      sawDigits = this.#scanDigits() || sawDigits;
    }
    if (!sawDigits) {
      throw new CalcError("invalid number literal", col);
    }
    if (this.#peek() === "e" || this.#peek() === "E") {
      this.advanceChar();
      if (this.#peek() === "+" || this.#peek() === "-") {
        this.advanceChar();
      }
      if (!this.#scanDigits()) {
        throw new CalcError("invalid exponent in number literal", col);
      }
    }
    if (this.#peek() === "i") {
      const next = this.#text[this.#pos + 1] ?? "";
      if (next === "" || !isIdentCont(next)) {
        const numText = this.#text.slice(start, this.#pos);
        this.advanceChar();
        return { kind: "imag", text: numText, col };
      }
    }
    return { kind: "number", text: this.#text.slice(start, this.#pos), col };
  }

  #scanIdent(col: number): Token {
    const start = this.#pos;
    while (this.#pos < this.#text.length && isIdentCont(this.#peek())) {
      this.advanceChar();
    }
    return { kind: "ident", text: this.#text.slice(start, this.#pos), col };
  }

  tokenize(): Token[] {
    const tokens: Token[] = [];
    while (true) {
      this.#skipWs();
      if (this.#pos >= this.#text.length) {
        tokens.push({ kind: "eof", text: "", col: this.#byteCol });
        return tokens;
      }
      const col = this.#byteCol;
      const ch = this.#peek();
      if (isDigit(ch) || ch === ".") {
        tokens.push(this.#scanNumber(col));
      } else if (isIdentStart(ch)) {
        tokens.push(this.#scanIdent(col));
      } else {
        const kind = SINGLE_CHAR_TOKENS[ch];
        if (kind === undefined) {
          throw new CalcError(`unexpected character '${ch}'`, col);
        }
        this.advanceChar();
        tokens.push({ kind, text: ch, col });
      }
    }
  }
}
