#!/usr/bin/env python3
"""Zero-dependency verifier for the Astro + Vue + Svelte + YAML/TOML dial project."""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

REQUIRED_BASE_FILES = (
    "package.json",
    "astro.config.mjs",
    "src/data/stations.yaml",
    "src/content/almanac.md",
    "src/layouts/Layout.astro",
    "src/pages/index.astro",
    "src/components/SolarDial.vue",
    "src/components/StationPanel.svelte",
)


def strip_css_comments(text: str) -> str:
    return re.sub(r"/\*.*?\*/", "", text, flags=re.DOTALL)


def check_balanced_braces(css_text: str, label: str, errors: list[str]) -> None:
    raw = strip_css_comments(css_text)
    depth = 0
    for ch in raw:
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth < 0:
                errors.append(f"{label}: unexpected '}}'")
                depth = 0
    if depth != 0:
        errors.append(f"{label}: unbalanced braces (depth={depth})")


def check_style_blocks(text: str, label: str, errors: list[str]) -> list[str]:
    bodies: list[str] = []
    for idx, match in enumerate(re.finditer(r"<style\b[^>]*>(.*?)</style>", text, re.S | re.I), 1):
        body = match.group(1)
        bodies.append(body)
        check_balanced_braces(body, f"{label} <style #{idx}>", errors)
    return bodies


def check_frontmatter(text: str, delim: str, sep: str, label: str, errors: list[str]) -> str | None:
    lines = text.splitlines()
    if not lines or lines[0].strip() != delim:
        errors.append(f"{label}: missing opening {delim!r} frontmatter")
        return None
    for idx in range(1, len(lines)):
        if lines[idx].strip() == delim:
            body = "\n".join(lines[1:idx])
            if sep and sep not in body:
                errors.append(f"{label}: frontmatter missing {sep!r} key-value entries")
            return body
    errors.append(f"{label}: unclosed {delim!r} frontmatter")
    return None


def check_js_syntax(code: str, label: str, errors: list[str]) -> None:
    node = shutil.which("node")
    if not node or not code.strip():
        return
    with tempfile.NamedTemporaryFile("w", suffix=".mjs", encoding="utf-8", delete=False) as tf:
        tf.write(code)
        tmp_path = Path(tf.name)
    try:
        res = subprocess.run(
            [node, "--check", str(tmp_path)],
            capture_output=True,
            text=True,
            check=False,
        )
        if res.returncode != 0:
            detail = " | ".join((res.stderr or res.stdout).strip().splitlines()[:2])
            errors.append(f"{label}: JS syntax error: {detail}")
    finally:
        tmp_path.unlink(missing_ok=True)


def check_json_ld_scripts(text: str, label: str, errors: list[str]) -> int:
    count = 0
    pat = r'<script\b[^>]*type=["\']application/ld\+json["\'][^>]*>(.*?)</script>'
    for idx, m in enumerate(re.finditer(pat, text, re.S | re.I), 1):
        count += 1
        try:
            json.loads(m.group(1))
        except json.JSONDecodeError as exc:
            errors.append(f"{label} <script ld+json #{idx}>: invalid JSON: {exc}")
    return count


def check_astro(path: Path, stage: int, errors: list[str]) -> int:
    text = path.read_text(encoding="utf-8")
    check_frontmatter(text, "---", "", path.name, errors)
    styles = check_style_blocks(text, path.name, errors)
    ld_count = check_json_ld_scripts(text, path.name, errors)
    if stage >= 3 and path.name == "Layout.astro":
        if not any("@media print" in s for s in styles):
            errors.append("Layout.astro: stage 3 requires @media print inside <style>")
    return ld_count


def check_vue(path: Path, stage: int, errors: list[str]) -> None:
    text = path.read_text(encoding="utf-8")
    if not re.search(r'<script\s+setup\s+lang=["\']ts["\']', text):
        errors.append(f"{path.name}: expected <script setup lang=\"ts\">")
    if "<template>" not in text or "</template>" not in text:
        errors.append(f"{path.name}: expected <template>...</template>")
    if not check_style_blocks(text, path.name, errors):
        errors.append(f"{path.name}: expected <style> block")
    if "{{" not in text or "}}" not in text:
        errors.append(f"{path.name}: expected mustache interpolation {{{{ ... }}}}")
    if stage >= 2:
        for needle in ("@click", ":class", "v-for"):
            if needle not in text:
                errors.append(f"{path.name}: stage >= 2 requires {needle}")
    if stage >= 3:
        for needle in ("v-model", "v-show"):
            if needle not in text:
                errors.append(f"{path.name}: stage 3 requires {needle}")


def check_svelte(path: Path, stage: int, errors: list[str]) -> None:
    text = path.read_text(encoding="utf-8")
    if "<script" not in text:
        errors.append(f"{path.name}: expected <script> block")
    if not check_style_blocks(text, path.name, errors):
        errors.append(f"{path.name}: expected <style> block")

    for opener, closer in [("{#if", "{/if}"), ("{#each", "{/each}")]:
        n_open = len(re.findall(re.escape(opener) + r"\b", text))
        n_close = text.count(closer)
        if n_open != n_close:
            errors.append(f"{path.name}: unbalanced {opener} ({n_open}) vs {closer} ({n_close})")
    if stage >= 2:
        if not re.search(r'<script\s+context=["\']module["\']\s+lang=["\']ts["\']', text):
            errors.append(f"{path.name}: stage >= 2 requires <script context=\"module\" lang=\"ts\">")
        for needle in ("{:else if", "{@const", "{@html"):
            if needle not in text:
                errors.append(f"{path.name}: stage >= 2 requires {needle}")
    if stage >= 3:
        for opener, closer in [("{#await", "{/await}"), ("{#key", "{/key}")]:
            n_open = len(re.findall(re.escape(opener) + r"\b", text))
            n_close = text.count(closer)
            if n_open < 1 or n_open != n_close:
                errors.append(f"{path.name}: stage 3 requires balanced {opener}..{closer}")


def check_stations_yaml(path: Path, stage: int, errors: list[str]) -> None:
    text = path.read_text(encoding="utf-8")
    ids = re.findall(r"^\s*-\s+id:\s+\S+", text, re.M)
    min_count = {1: 3, 2: 5, 3: 6}[stage]
    if len(ids) < min_count:
        errors.append(f"stations.yaml: stage {stage} requires >= {min_count} stations, found {len(ids)}")


def verify(site_dir: Path, stage: int) -> list[str]:
    errors: list[str] = []
    for rel in REQUIRED_BASE_FILES:
        if not (site_dir / rel).is_file():
            errors.append(f"missing {rel}")
    if stage >= 3 and not (site_dir / "src/content/notes.md").is_file():
        errors.append("missing src/content/notes.md")
    if errors:
        return errors

    try:
        json.loads((site_dir / "package.json").read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        errors.append(f"package.json: invalid JSON: {exc}")

    cfg = (site_dir / "astro.config.mjs").read_text(encoding="utf-8")
    check_js_syntax(cfg, "astro.config.mjs", errors)

    check_stations_yaml(site_dir / "src/data/stations.yaml", stage, errors)

    almanac = (site_dir / "src/content/almanac.md").read_text(encoding="utf-8")
    fm = check_frontmatter(almanac, "---", ":", "almanac.md", errors)
    if fm is not None:
        for key in ("title:", "updated:", "draft:"):
            if key not in fm:
                errors.append(f"almanac.md: YAML frontmatter missing {key}")

    if stage >= 3:
        notes = (site_dir / "src/content/notes.md").read_text(encoding="utf-8")
        nfm = check_frontmatter(notes, "+++", "=", "notes.md", errors)
        if nfm is not None:
            for needle in ("title =", "stage = 3"):
                if needle not in nfm:
                    errors.append(f"notes.md: TOML frontmatter missing {needle!r}")

    ld_total = 0
    ld_total += check_astro(site_dir / "src/layouts/Layout.astro", stage, errors)
    ld_total += check_astro(site_dir / "src/pages/index.astro", stage, errors)
    if stage >= 3 and ld_total < 1:
        errors.append("stage 3 requires <script type=\"application/ld+json\"> in Layout.astro or index.astro")

    check_vue(site_dir / "src/components/SolarDial.vue", stage, errors)
    check_svelte(site_dir / "src/components/StationPanel.svelte", stage, errors)
    return errors


def main() -> int:
    ap = argparse.ArgumentParser(description="Verify Astro+Vue+Svelte dial mini-project")
    ap.add_argument("--stage", type=int, required=True, choices=range(1, 4))
    ap.add_argument("--dir", type=Path, required=True)
    args = ap.parse_args()

    errors = verify(args.dir, args.stage)
    if errors:
        print(f"verify_dial (stage {args.stage}): FAILED ({len(errors)} error(s))", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1
    print(f"verify_dial (stage {args.stage}): OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
