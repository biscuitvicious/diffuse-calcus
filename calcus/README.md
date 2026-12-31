# diffuse-calcus

Multi-language reference implementations of `calcus`, a small command-line
expression calculator developed incrementally across five self-contained,
refactor-oriented stages. Each language directory implements the identical
specification using only that language's standard library, providing clean,
verified commit histories from which golden diff fixtures can be harvested
for `diffuse` (`tests/golden/`).

## Repository layout

| Path | Description |
| :--- | :--- |
| `SPEC.md` | Normative CLI, parsing, numeric, formatting, and stage specification. |
| `spec/stages.yaml` | Declarative metadata for stages and planned languages. |
| `spec/vectors.json` | Shared black-box acceptance test vectors for stages 1–5. |
| `harness/run_acceptance.py` | Standard-library Python runner executing vectors against any `calcus` binary or script. |
| `<lang>/` | Standalone per-language implementation and complementary unit tests. |

## Planned language order

1. `c` — C (`.h` / `.c`)
2. `cpp` — C++ (`.hpp` / `.cpp`)
3. `java` — Java (`.java`)
4. `rust` — Rust (`.rs`)
5. `go` — Go (`.go`)
6. `python` — Python (`.py`)
7. `typescript` — TypeScript (`.ts` / `package.json` / `tsconfig.json`)
8. `shell` — POSIX/Bash shell (`.sh`)
9. `zig` — Zig (`.zig`)

Additional configuration, documentation, and SQL artifacts (`spec/*.yaml`,
`spec/*.json`, `SPEC.md`, and optional history/schema scripts) accompany the
implementations naturally.

## Running acceptance tests

Run all vectors up to a given stage against any executable command:

```sh
python3 harness/run_acceptance.py --stage 5 -- ./c/build/calcus
```

List the vectors selected for a stage without executing a binary:

```sh
python3 harness/run_acceptance.py --stage 5 --list
```

## Harvesting a golden corpus for `diffuse`

From the parent `diffuse` repository, harvest any commit from this submodule
into `tests/golden/calcus/<lang>-<stage>`:

```sh
cargo run --bin harvest -- --repo tests/calcus -o tests/golden/calcus/<lang>-<stage> <commit>^!
```
