# calcus (JavaScript)

Idiomatic modern ES module implementation of `calcus` using only the Node.js
standard library (no TypeScript build step, no third-party dependencies).

## Current stage

Stage 1 — baseline addition, subtraction, unary `+`/`-`, floating-point
literals, canonical formatting, and CLI error reporting.

## Usage

```sh
./calcus.js "2 + 3"
./calcus.js -- -2+5
make test
```
