# diffuse-lang

Companion multi-language repository providing progressive, self-contained benchmark projects for *diffuse*. Each subproject evolves across disciplined stages so real-world diffs—refactors, additions, deletions, module splits, and syntax constructs—can be harvested into frozen golden corpora.

## Subprojects

| Directory | Domain | Stack |
| :--- | :--- | :--- |
| `calcus/` | Command-line arithmetic expression calculator | C11, C++20, Go, Python 3.12, TypeScript, JavaScript, Perl v5.40 |
| `web/meridian/` | **Meridian Observatory** static skywatching almanac | HTML5, CSS3, XML (SVG, Atom 1.0, Sitemap) |
| `web/solstice/html/` | **Solstice** single-page solar clock & daylight calculator | HTML5 with inline CSS, JS, JSON, ES module, event handlers, and SVG assets |

## Verification

- `calcus/`: see `calcus/SPEC.md` and each language's `Makefile`.
- `web/meridian/`: see `web/SPEC.md` and run `make -C web/meridian verify`.
- `web/solstice/html/`: see `web/solstice/html/README.md` and run `make -C web/solstice/html verify`.

## License

MIT — see `calcus/LICENSE`.
