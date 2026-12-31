# calcus — Specification

`calcus` is a command-line arithmetic and scientific expression calculator
designed to be implemented identically across multiple programming languages
using only each language's standard library. Every stage produces a standalone,
fully functional executable that passes all shared acceptance vectors for
stages `1..=stage`, achieves 100% branch coverage via complementary unit tests,
and undergoes a code review and refactoring pass before committing.

## 1. Command-line interface

```text
calcus [OPTIONS] <EXPR>...
```

- Multiple positional arguments are joined with a single ASCII space (`' '`)
  before parsing.
- **Exit code `0`**: Evaluation succeeded. Writes the formatted result followed
  by a single newline (`\n`) to `stdout`.
- **Exit code `1`**: Lexical, syntax, arity, domain, or arithmetic error.
  Writes a diagnostic message to `stderr` (never `stdout`). Syntax and lexical
  errors include the 1-based byte column of the offending character:
  ```text
  error[col N]: <message>
  ```
  Runtime/domain errors use either `error: <message>` or
  `error[col N]: <message>`.
- **Exit code `2`**: Invalid CLI option, out-of-range flag value, or missing
  expression. Writes usage/diagnostic text to `stderr`.
- Use `--` to terminate option parsing so expressions starting with a leading
  minus sign (for example, `calcus -- -2+5` or `calcus "-2+5"`) are accepted.
  Implementations should also treat an unrecognized `-<digit>` or `-.` token as
  part of the expression when unambiguous, or rely on `--` as shown in the
  acceptance vectors.

### Options (introduced in Stage 5)

| Flag | Description |
| :--- | :--- |
| `--deg` | Interpret real inputs to `sin`/`cos`/`tan` as degrees and emit real outputs of `asin`/`acos`/`atan`/`atan2`/`arg` in degrees. |
| `--precision <N>` | Decimal precision (`0..=15`, default `9`). Invalid values exit with code `2`. |
| `--json` | Emit a single-line JSON object on `stdout` instead of plain text. |
| `--help`, `-h` | Print usage text to `stdout` and exit `0`. |
| `--version`, `-V` | Print `calcus <version>` to `stdout` and exit `0`. |

## 2. Numeric model and canonical formatting

All arithmetic uses IEEE-754 binary64 (`double` / `f64`).

### Zero snap

To eliminate `-0` and residual floating-point noise (such as `sin(pi)`), any
component `x` with `|x| < 1e-12` is snapped to exact `+0.0` before formatting
and before deciding whether a complex value is purely real or purely imaginary.

### Real formatting

Let `precision` be an integer in `0..=15` (default `9`), and let `x` be snapped:

1. If `x == 0.0`, format as `"0"`.
2. If `1e-6 <= |x| < 1e12`, format in fixed-point notation with `precision`
   fractional digits using standard IEEE-754 rounding, then strip trailing
   `'0'` characters after `'.'` and strip a trailing `'.'`. If the stripped
   result is `"-0"`, emit `"0"`.
3. Otherwise (`0 < |x| < 1e-6` or `|x| >= 1e12`), format in scientific notation
   using standard `%.<precision>e` rounding, strip trailing `'0'`s and `'.'`
   from the mantissa, use lowercase `'e'`, omit `'+'` on positive exponents,
   and strip leading `'0'`s from the exponent (for example, `1e12`, `2.5e-7`).

Non-finite results (`NaN`, `Infinity`, `-Infinity`) are treated as runtime
errors (exit `1`).

### Complex formatting (Stage 4+)

Given complex value `z = re + im·i`, snap `re` and `im` independently at
`1e-12`:

1. If `im == 0.0`: emit `<fmt(re)>`.
2. If `re == 0.0`:
   - If `|im - 1.0| < 1e-12`: emit `"i"`.
   - If `|im + 1.0| < 1e-12`: emit `"-i"`.
   - Otherwise: emit `<fmt(im)>i`.
3. If both `re` and `im` are non-zero:
   - Let `sign` be `"+"` if `im > 0.0` else `"-"`.
   - Let `mag` be `"i"` if `||im| - 1.0| < 1e-12` else `<fmt(|im|)>i`.
   - Emit `<fmt(re)> <sign> <mag>` (for example, `3 + 4i`, `1 - i`).

### JSON formatting (Stage 5)

With `--json`, emit exactly one line:

```json
{"expr":"<escaped>","real":<real_num>,"imag":<imag_num>,"formatted":"<escaped>"}
```

where `<real_num>` and `<imag_num>` use canonical real formatting on the
snapped components (valid JSON numbers without quotes), and strings escape `\`,
`"`, and ASCII control characters per RFC 8259.

## 3. Grammar and operator precedence

Listed from lowest to highest precedence:

| Level | Operators | Associativity | Stage |
| :--- | :--- | :--- | :--- |
| Expression | `expr + expr`, `expr - expr` | Left | 1 |
| Term | `expr * expr`, `expr / expr`, `expr % expr` | Left | 2 |
| Unary | `+expr`, `-expr` | Right (prefix) | 1 |
| Power | `expr ^ expr` | Right | 3 |
| Primary | number, imaginary literal (`3i`), constant, function call, `(expr)` | — | 1–4 |

Because unary `-` has lower precedence than `^`, `-2^2` evaluates to `-4` and
`(-2)^2` evaluates to `4`. Because `^` is right-associative, `2^3^2` evaluates
to `512`.

Number literals support optional fractional and exponent parts:
`digits[.digits][(e|E)[+|-]digits]` or `.digits[(e|E)[+|-]digits]`.
ASCII whitespace (`' '`, `'\t'`, `'\n'`, `'\r'`) is ignored between tokens.
Identifiers are ASCII `[A-Za-z_][A-Za-z0-9_]*` and are case-sensitive.

In Stage 4+, a numeric literal immediately followed by `i` (with no intervening
whitespace, such as `3i` or `2.5i`) forms an imaginary literal `0 + val·i`.
Standalone `i` denotes the imaginary unit `0 + 1i`.

## 4. Incremental stages

Each stage is designed to force realistic structural changes—not merely
additive lookup-table entries—so the resulting git history exercises pairing,
refactoring, move detection, and sub-line token alignment in `diffuse`.

### Stage 1 — Baseline addition and subtraction
- Single source file implementing tokenization, parsing, evaluation, and CLI.
- Supports floating-point literals, binary `+`/`-`, unary `+`/`-`, whitespace,
  and basic error reporting.
- Deliverable: working executable passing Stage 1 acceptance vectors plus unit
  tests for uncovered branches.

### Stage 2 — Precedence, grouping, and span-bearing errors
- Adds `*`, `/`, `%`, parentheses `(...)`, and division/modulo-by-zero errors.
- Refactors flat evaluation into explicit recursive-descent precedence layers
  with 1-based byte-column span diagnostics (`error[col N]: <message>`).
- `%` computes floating-point remainder (`fmod`).

### Stage 3 — Exponentiation, constants, and functions
- Adds right-associative `^` (with unary below `^`).
- Adds constants: `pi`, `e`, `tau` (`2 * pi`).
- Adds functions with arity and domain validation:
  - 1-arg: `sqrt`, `abs`, `floor`, `ceil`, `round` (half away from zero),
    `ln`, `log10`, `exp`.
  - 2-arg: `min`, `max`, `pow`.
- Domain errors in Stage 3 (real-only): `sqrt(x)` for `x < 0`, `ln(x)` and
  `log10(x)` for `x <= 0`, `x^y` for `x < 0` with non-integer `y`, `0^y` for
  `y < 0`. (`0^0 = 1`.)
- Refactors evaluator to introduce an explicit AST and/or evaluation
  environment and symbol table.

### Stage 4 — Complex numbers
- Replaces the core scalar `double`/`f64` value type with a `Complex { re, im }`
  representation across the evaluator, arithmetic helpers, formatting, and
  tests.
- Adds imaginary unit `i` and implicit-coefficient imaginary literals (`3i`).
- Adds 1-arg complex functions: `conj`, `re`, `im`, `arg` (`atan2(im, re)`).
- Extends `sqrt`, `abs` (modulus), `exp`, `ln` (principal branch), `log10`
  (`ln(z)/ln(10)`), and `^` to complex values.
- `ln(0)` and `log10(0)` remain domain errors; `0^z` errors if `re(z) < 0` or
  (`re(z) == 0` and `im(z) != 0`); `0^0 = 1`.
- Real-only functions (`%`, `floor`, `ceil`, `round`, `min`, `max`) return a
  domain error when given a value with non-zero imaginary part (`|im| >= 1e-12`).

### Stage 5 — Trigonometry, CLI flags, and module refactor
- Adds trigonometric and hyperbolic functions (extended to complex via standard
  principal definitions): `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `sinh`,
  `cosh`, `tanh`.
- Adds real-only 2-arg `atan2(y, x)` (errors if either argument has non-zero
  imaginary part).
- Implements `--deg`, `--precision <0..=15>`, `--json`, `--help`, and
  `--version`.
  - When `--deg` is active: `sin`/`cos`/`tan` scale purely real inputs by
    `pi / 180`; `asin`/`acos`/`atan` scale purely real outputs by `180 / pi`;
    `atan2` and `arg` scale real outputs by `180 / pi`.
- Splits monolithic implementation files into cohesive modules (for example,
  lexer, parser/AST, evaluator/builtins, formatter, CLI) and organizes
  built-in functions into a dispatch table.

## 5. Quality and testing contract

- Standard library only; no third-party dependencies.
- Idiomatic code matching each language's conventions (formatting, error
  handling, type system, docstrings/comments).
- Every stage commit must:
  1. Build cleanly with zero warnings under strict compiler/linter flags.
  2. Pass `python3 harness/run_acceptance.py --stage <N> -- <cmd...>`.
  3. Include complementary unit tests covering remaining internal branches not
     exercised by the black-box acceptance vectors.
  4. Include a code review and cleanup/refactoring pass before committing.
