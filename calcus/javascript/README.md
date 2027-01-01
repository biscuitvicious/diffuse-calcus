# calcus (JavaScript)

Idiomatic modern ES module implementation of `calcus` using only the Node.js
standard library (no TypeScript build step, no third-party dependencies).

## Current stage

Stage 5 — full trigonometric and hyperbolic functions (real and complex),
2-argument `atan2`, CLI flags (`--deg`, `--precision`, `--json`, `--help`,
`--version`), and cohesive ESM module layout under `src/`.

## Layout

- `calcus.js` — thin executable entry point
- `src/` — `errors.js`, `value.js`, `ast.js`, `lexer.js`, `parser.js`,
  `math.js`, `eval.js`, `format.js`, `cli.js`, `index.js`
- `tests/calcus.test.js` — complementary unit tests (`node --test`)

## Usage

```sh
./calcus.js --deg "sin(30)"
./calcus.js --json "3 + 4i"
./calcus.js --precision 4 "pi"
make test
```
