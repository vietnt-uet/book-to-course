#!/usr/bin/env python3
"""Validate pipeline JSON files against schemas/.

Usage: python scripts/validate.py <file.json> [...]

The schema is chosen from the file name:
  analysis/*.json -> analysis   concept-graph.json -> concept-graph
  curriculum.json -> curriculum lessons/*.json     -> lesson
Exit code 1 if any file is invalid; each error is printed with its JSON path.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from jsonschema import Draft202012Validator
from referencing import Registry, Resource

SCHEMAS = Path(__file__).resolve().parent.parent / "schemas"


def registry() -> Registry:
    reg = Registry()
    for f in SCHEMAS.glob("*.schema.json"):
        reg = reg.with_resource(f.name, Resource.from_contents(json.loads(f.read_text())))
    return reg


def schema_for(path: Path) -> str | None:
    if path.parent.name == "analysis":
        return "analysis"
    if path.parent.name == "lessons":
        return "lesson"
    if path.name in ("concept-graph.json", "curriculum.json"):
        return path.stem
    return None


def main(files: list[str]) -> int:
    if not files:
        print(__doc__)
        return 2
    reg = registry()
    bad = 0
    for name in files:
        path = Path(name)
        kind = schema_for(path)
        if not kind:
            print(f"? {path}: unknown file kind, skipped")
            continue
        schema = json.loads((SCHEMAS / f"{kind}.schema.json").read_text())
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            print(f"✗ {path}: invalid JSON: {e}")
            bad += 1
            continue
        errors = sorted(Draft202012Validator(schema, registry=reg).iter_errors(data), key=lambda e: list(e.absolute_path))
        if errors:
            bad += 1
            print(f"✗ {path} ({kind}): {len(errors)} error(s)")
            for e in errors[:20]:
                loc = "/".join(str(p) for p in e.absolute_path) or "<root>"
                print(f"   {loc}: {e.message[:200]}")
        else:
            print(f"✓ {path} ({kind})")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
