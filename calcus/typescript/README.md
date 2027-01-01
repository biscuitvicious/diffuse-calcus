# calcus (TypeScript)

Zero-dependency modular erasable TypeScript implementation of `calcus` running
directly on Node.js 22+ following `../SPEC.md`.

## Layout

- `calcus.ts` — Thin executable entry point delegating to `src/cli.ts`.
- `src/index.ts` — Public facade and `VERSION`.
- `src/cli.ts` — CLI flag parser (`--deg`, `--precision`, `--json`, `--help`, `--version`) and exit-code routing.
- `src/errors.ts` — `CalcError` diagnostic formatter with optional 1-based UTF-8 byte columns.
- `src/value.ts` — Immutable `Complex` value class with Smith's scaled division and negative-zero normalization.
- `src/lexer.ts` — Tokenizer with 1-based UTF-8 byte-column spans and imaginary literals.
- `src/ast.ts` — Discriminated-union AST node interfaces.
- `src/parser.ts` — Recursive-descent AST builder.
- `src/math.ts` — Complex arithmetic, elementary, trigonometric, and hyperbolic math.
- `src/eval.ts` — Built-in function dispatch table and AST evaluator.
- `src/format.ts` — Canonical real, complex, and RFC-8259 JSON formatting.
- `tests/calcus.test.ts` — Complementary `node:test` suite.

## Test

```sh
make test
```

Stage: **5** — Complete specification with modular `src/` architecture.
