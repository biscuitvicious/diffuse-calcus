# calcus (C++20)

Modular C++20 standard-library implementation of `calcus` following `../SPEC.md`.

## Layout

- `src/calcus.hpp` — Public API, `Options`, `Result<T>`, and `EvalOutput`.
- `src/complex_math.{hpp,cpp}` — Complex arithmetic, elementary, trig, and hyperbolic math.
- `src/lexer.{hpp,cpp}` — Tokenizer with 1-based byte-column spans and imaginary literals.
- `src/parser.{hpp,cpp}` — Recursive-descent `std::variant` AST builder.
- `src/eval.cpp` — Built-in function dispatch table and `std::visit` evaluator.
- `src/format.cpp` — Canonical real, complex, and RFC-8259 JSON formatting.
- `src/main.cpp` — CLI option parser (`--deg`, `--precision`, `--json`, `--help`, `--version`).

## Build and test

```sh
make
make test
```

Stage: **5** — Complete specification with modular architecture.
