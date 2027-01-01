/**
 * @file Generator-based sticky-regex lexer for calcus.
 */

import { CalcError } from "./errors.js";

/** Frozen token-kind enumeration. */
export const TokenKind = Object.freeze({
  NUMBER: "number",
  IMAG: "imag",
  IDENT: "ident",
  PLUS: "plus",
  MINUS: "minus",
  STAR: "star",
  SLASH: "slash",
  PERCENT: "percent",
  CARET: "caret",
  LPAREN: "lparen",
  RPAREN: "rparen",
  COMMA: "comma",
  EOF: "eof",
});

const SINGLE_CHAR_TOKENS = Object.freeze({
  "+": TokenKind.PLUS,
  "-": TokenKind.MINUS,
  "*": TokenKind.STAR,
  "/": TokenKind.SLASH,
  "%": TokenKind.PERCENT,
  "^": TokenKind.CARET,
  "(": TokenKind.LPAREN,
  ")": TokenKind.RPAREN,
  ",": TokenKind.COMMA,
});

const WS_RE = /[ \t\n\r]+/y;
const NUMBER_RE = /(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/y;
const IDENT_RE = /[A-Za-z_][A-Za-z0-9_]*/y;

/**
 * Computes the 1-based UTF-8 byte column for a JS string code-unit index.
 *
 * @param {string} source
 * @param {number} index
 * @returns {number}
 */
export function byteColumn(source, index) {
  return Buffer.byteLength(source.slice(0, index), "utf8") + 1;
}

/**
 * Lazily yields lexical tokens from `source` using sticky regexes.
 *
 * @param {string} source
 * @yields {{ kind: string, text: string, value: number, col: number }}
 */
export function* tokenize(source) {
  let index = 0;

  while (index < source.length) {
    WS_RE.lastIndex = index;
    if (WS_RE.exec(source)) {
      index = WS_RE.lastIndex;
      continue;
    }

    const col = byteColumn(source, index);

    NUMBER_RE.lastIndex = index;
    const numMatch = NUMBER_RE.exec(source);
    if (numMatch) {
      let text = numMatch[0];
      const value = Number(text);
      if (!Number.isFinite(value)) {
        throw new CalcError("number literal out of range", col);
      }
      index = NUMBER_RE.lastIndex;
      if (source[index] === "i") {
        const next = source[index + 1];
        if (next === undefined || !/[A-Za-z0-9_]/.test(next)) {
          text += "i";
          index += 1;
          yield Object.freeze({ kind: TokenKind.IMAG, text, value, col });
          continue;
        }
      }
      yield Object.freeze({ kind: TokenKind.NUMBER, text, value, col });
      continue;
    }

    IDENT_RE.lastIndex = index;
    const idMatch = IDENT_RE.exec(source);
    if (idMatch) {
      const text = idMatch[0];
      index = IDENT_RE.lastIndex;
      yield Object.freeze({ kind: TokenKind.IDENT, text, value: 0, col });
      continue;
    }

    const ch = source[index];
    if (Object.hasOwn(SINGLE_CHAR_TOKENS, ch)) {
      index += 1;
      yield Object.freeze({
        kind: SINGLE_CHAR_TOKENS[ch],
        text: ch,
        value: 0,
        col,
      });
      continue;
    }

    throw new CalcError(`unexpected character '${ch}'`, col);
  }

  yield Object.freeze({
    kind: TokenKind.EOF,
    text: "",
    value: 0,
    col: byteColumn(source, source.length),
  });
}
