#!/usr/bin/env python3
"""Pyramid checks for the concept graph and curriculum.

Usage:
  python scripts/graph.py levels <workdir>     # fill node.level in concept-graph.json, fail on cycles
  python scripts/graph.py check  <workdir>     # verify curriculum.json respects prerequisites

`levels`: level 0 = no prerequisites (foundation); otherwise 1 + max level of
its prerequisites. Edges of type "prerequisite" go from -> to, meaning
"from must be learned before to".

`check`: every module's concepts must have their prerequisites taught in the
same or an earlier module, every graph concept must be covered by some
module, and module tiers must not decrease.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path


def load(p: Path):
    return json.loads(p.read_text(encoding="utf-8"))


def prereqs(graph: dict) -> dict[str, set[str]]:
    ids = {n["id"] for n in graph["nodes"]}
    pre: dict[str, set[str]] = {i: set() for i in ids}
    for e in graph["edges"]:
        if e["type"] != "prerequisite":
            continue
        for end in (e["from"], e["to"]):
            if end not in ids:
                raise SystemExit(f"edge references unknown concept: {end}")
        pre[e["to"]].add(e["from"])
    return pre


def levels(workdir: Path) -> int:
    path = workdir / "concept-graph.json"
    graph = load(path)
    pre = prereqs(graph)
    level: dict[str, int] = {}
    state: dict[str, int] = {}  # 1 = visiting, 2 = done

    def visit(n: str, stack: list[str]) -> int:
        if state.get(n) == 2:
            return level[n]
        if state.get(n) == 1:
            cyc = stack[stack.index(n):] + [n]
            raise SystemExit("prerequisite cycle (each needs the next): " + " -> ".join(cyc))
        state[n] = 1
        level[n] = 1 + max((visit(p, stack + [n]) for p in pre[n]), default=-1)
        state[n] = 2
        return level[n]

    for n in pre:
        visit(n, [])
    for node in graph["nodes"]:
        node["level"] = level[node["id"]]
    path.write_text(json.dumps(graph, indent=2, ensure_ascii=False), encoding="utf-8")
    tiers: dict[int, list[str]] = {}
    for n, lv in level.items():
        tiers.setdefault(lv, []).append(n)
    for lv in sorted(tiers):
        print(f"tier {lv}: {', '.join(sorted(tiers[lv]))}")
    return 0


def check(workdir: Path) -> int:
    graph = load(workdir / "concept-graph.json")
    cur = load(workdir / "curriculum.json")
    pre = prereqs(graph)
    taught: set[str] = set()
    problems = []
    last_tier = -1
    for m in cur["modules"]:
        here = set(m["concepts"])
        for c in here:
            if c not in pre:
                problems.append(f"{m['id']}: unknown concept {c}")
                continue
            missing = pre[c] - taught - here
            if missing:
                problems.append(f"{m['id']}: {c} needs {', '.join(sorted(missing))} taught earlier")
        if m["tier"] < last_tier:
            problems.append(f"{m['id']}: tier {m['tier']} after tier {last_tier}")
        last_tier = max(last_tier, m["tier"])
        taught |= here
    uncovered = set(pre) - taught
    if uncovered:
        problems.append("concepts not covered by any module: " + ", ".join(sorted(uncovered)))
    for p in problems:
        print("✗", p)
    if not problems:
        print(f"✓ curriculum respects prerequisites ({len(cur['modules'])} modules, {len(taught)} concepts)")
    return 1 if problems else 0


if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[1] not in ("levels", "check"):
        print(__doc__)
        sys.exit(2)
    sys.exit({"levels": levels, "check": check}[sys.argv[1]](Path(sys.argv[2])))
