# Meridian Observatory — Web Specification

This specification defines **Meridian Observatory** (`web/meridian/`), a small static skywatching almanac built in semantic HTML5, modern CSS3, and standards-compliant XML artifacts (`assets/emblem.svg`, `feed.xml`, `sitemap.xml`). Like `calcus/`, the site progresses through five self-contained, verified stages.

## Objectives

- Exercise realistic HTML5, CSS3, and XML syntax highlighting, diff pairing, and module-split relocation in *diffuse*.
- Require zero external build tooling, package managers, or JavaScript frameworks.
- Remain inspectable offline or locally via `make -C web/meridian serve`.

## Artifacts & Languages

| File(s) | Format | Role |
| :--- | :--- | :--- |
| `index.html`, `archive.html`, `report.html` | HTML5 | Semantic editorial pages, observation tables, disclosure logs, report form |
| `styles.css`, `css/{reset,tokens,layout,components,print}.css` | CSS3 | Design tokens, Grid/Flex layout, theming, motion, `@layer` + `@import` split |
| `assets/emblem.svg` | XML (SVG) | Hand-authored meridian observatory emblem (`currentColor` adaptive by Stage 4) |
| `feed.xml` | XML (Atom 1.0) | Syndication feed with `<![CDATA[...]]>` summaries and namespaces |
| `sitemap.xml` | XML (Sitemap 0.9) | Crawlable page index with `<lastmod>` and `<priority>` |
| `assets/{hero-dome,lunar-transit,comet-plate}.*` | Raster images | Editorial astronomy plates accompanying hero and observation entries |

## Progressive Stages

1. **Stage 1 — Semantic HTML5 skeleton & baseline CSS**:
   Single `index.html` with `<!DOCTYPE html>`, `lang="en"`, semantic landmarks (`<header>`, `<nav>`, `<main>`, `<section>`, `<article>`, `<footer>`), HTML comments, character entities (`&mdash;`, `&deg;`), minimal `styles.css`, and `sitemap.xml`.
2. **Stage 2 — Design tokens, CSS Grid layout, SVG emblem & editorial artwork**:
   Introduce `:root` custom properties, fluid `clamp()` typography, CSS Grid observation cards, hand-authored `assets/emblem.svg`, and the three raster astronomy plates framed with `<figure>`/`<figcaption>`.
3. **Stage 3 — Archive page, responsive layout & Atom feed**:
   Add `archive.html` (ephemeris `<table>` with `<thead>`/`<tbody>`/`<th scope="col">` and `<details>`/`<summary>` instrument notes), responsive `@media` breakpoints, Atom 1.0 `feed.xml` with `<![CDATA[...]]>`, and updated `sitemap.xml` and navigation.
4. **Stage 4 — Dark/light theme, motion, accessibility & third log entry**:
   Refactor palette into semantic surface/ink tokens, add `@media (prefers-color-scheme: dark)` plus `[data-theme]` overrides, `@supports (color: oklch(0% 0 0))`, `@keyframes` with `prefers-reduced-motion`, `:focus-visible`, `:has()`, `currentColor`-adaptive `assets/emblem.svg`, skip-link, `aria-current="page"`, `<time datetime="...">`, and a third featured observation entry.
5. **Stage 5 — Modular CSS layers, print stylesheet & observation report form**:
   Split monolithic `styles.css` into `@layer reset, tokens, layout, components, print;` with `@import` stylesheets under `css/` (`reset.css`, `tokens.css`, `layout.css`, `components.css`, `print.css`), add `report.html` with a validated semantic HTML5 `<form>`, and update cross-page navigation, `sitemap.xml`, and `feed.xml`.

## Verification

Run the zero-dependency verifier from `web/meridian/`:

```sh
make verify
```

Or invoke directly:

```sh
python3 web/harness/verify_site.py --stage <1..5> --dir web/meridian
```
