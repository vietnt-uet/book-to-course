#!/usr/bin/env python3
"""Stage 7 (build): assemble a static course website from pipeline JSON.

Usage: python scripts/build_site.py <workdir> <outdir> [--allow-missing]

Reads <workdir>/curriculum.json, concept-graph.json (optional) and
lessons/mNN.json, validates them, and writes:
  <outdir>/index.html
  <outdir>/course-data.js      window.COURSE = {...}  (a script, so file:// works)
  <outdir>/assets/             runtime JS/CSS and vendored libraries
Open <outdir>/index.html directly in a browser; no server needed.
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RUNTIME = ROOT / "runtime"


def load(p: Path):
    return json.loads(p.read_text(encoding="utf-8"))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("workdir", type=Path)
    ap.add_argument("outdir", type=Path)
    ap.add_argument("--allow-missing", action="store_true", help="build even if some modules have no lesson yet")
    args = ap.parse_args()
    wd: Path = args.workdir

    cur = load(wd / "curriculum.json")
    graph = load(wd / "concept-graph.json") if (wd / "concept-graph.json").exists() else None
    lesson_files = sorted((wd / "lessons").glob("m*.json"))
    check = [str(wd / "curriculum.json")] + [str(p) for p in lesson_files]
    if subprocess.run([sys.executable, str(ROOT / "scripts" / "validate.py"), *check]).returncode:
        print("Validation failed; fix the files above before building.", file=sys.stderr)
        return 1

    lessons = {p.stem: load(p) for p in lesson_files}
    missing = [m["id"] for m in cur["modules"] if m["id"] not in lessons]
    if missing and not args.allow_missing:
        print(f"Missing lessons for: {', '.join(missing)} (use --allow-missing to build anyway)", file=sys.stderr)
        return 1

    # Course-wide glossary: glossary blocks first, then graph concepts not already covered.
    module_of = {c: m["id"] for m in cur["modules"] for c in m["concepts"]}
    glossary, seen = [], set()
    for mid, L in lessons.items():
        for s in L["sections"]:
            for b in s["blocks"]:
                if b["type"] == "glossary":
                    for t in b["terms"]:
                        if t["en"].lower() not in seen:
                            seen.add(t["en"].lower())
                            glossary.append({**t, "module": mid})
    for n in (graph or {}).get("nodes", []):
        if n["name"]["en"].lower() not in seen:
            seen.add(n["name"]["en"].lower())
            glossary.append({"en": n["name"]["en"], "vi": n["name"]["vi"], "definition": n["definition"], "module": module_of.get(n["id"])})
    glossary.sort(key=lambda t: t["en"].lower())

    slug = args.outdir.resolve().name
    pass_score = next((b.get("pass_score") for L in lessons.values() for s in L["sections"] for b in s["blocks"] if b["type"] == "mastery-check"), 0.8)
    data = {"slug": slug, "passScore": pass_score, "curriculum": cur, "lessons": lessons, "graph": graph, "glossary": glossary}

    out: Path = args.outdir
    assets = out / "assets"
    if assets.exists():
        shutil.rmtree(assets)
    (assets / "vendor").mkdir(parents=True)
    for f in ("app.js", "style.css"):
        shutil.copy2(RUNTIME / f, assets / f)
    for f in (RUNTIME / "vendor").iterdir():
        shutil.copy2(f, assets / "vendor" / f.name)
    shutil.copy2(RUNTIME / "index.html", out / "index.html")
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    (out / "course-data.js").write_text(f"window.COURSE = {payload};\n", encoding="utf-8")

    n_blocks = sum(len(s["blocks"]) for L in lessons.values() for s in L["sections"])
    print(f"Built {out}/index.html: {len(lessons)}/{len(cur['modules'])} modules, {n_blocks} blocks, {len(glossary)} glossary terms")
    return 0


if __name__ == "__main__":
    sys.exit(main())
