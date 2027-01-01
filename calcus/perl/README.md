# calcus — Perl implementation

Standard-library-only Perl 5.40 implementation of `calcus` following `../SPEC.md`.

## Files

- `calcus.pl` — Single-file Stage 1 implementation.
- `t/calcus.t` — Zero-dependency TAP-compliant unit tests.
- `Makefile` — Verification targets (`lint`, `unit`, `acceptance`, `test`).

## Current stage

Stage 1 — floating-point literals, unary `+`/`-`, binary `+`/`-`, ASCII
whitespace, canonical real formatting, and basic CLI error reporting.

## Running tests

```sh
make test
```
