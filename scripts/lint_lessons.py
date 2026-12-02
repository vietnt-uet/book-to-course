#!/usr/bin/env python3
"""Deterministic lesson checks that a JSON schema cannot express.

Usage: python scripts/lint_lessons.py <lesson.json> [...] [--curriculum <curriculum.json>]

Errors (exit 1):
  - first block is not a hook; last block is not a mastery-check; no mission/recap
  - text > 120 words, story > 200 words
  - scenario: dangling `next`, unreachable nodes, no ending, choice without feedback
  - sort-match: sort answers not in categories
  - debug-challenge: bug line outside the code
  - quiz/mastery-check: question without exactly one correct option
  - code-lab (javascript): `solution` does not print `expected_output` under Node
  - with --curriculum: module concepts never practised by any block
Warnings: section minutes don't add up to the module's minutes, correct option
is always the longest, few hands-on blocks.
"""
from __future__ import annotations

import json
import shutil
import subprocess
import sys
from pathlib import Path

HANDS_ON = {"quiz", "sort-match", "scenario", "code-lab", "debug-challenge", "flashcards", "self-assess", "reflect"}


def words(s: str) -> int:
    return len(s.split())


def run_js(code: str, env: dict) -> tuple[bool, str]:
    node = shutil.which("node")
    if not node:
        return True, "(node not installed; skipped)"
    wrapper = "const process = { env: %s, argv: [], exit(){} };\n%s" % (json.dumps(env or {}), code)
    try:
        r = subprocess.run([node, "-e", wrapper], capture_output=True, text=True, timeout=10)
    except subprocess.TimeoutExpired:
        return False, "timeout"
    return r.returncode == 0, (r.stdout if r.returncode == 0 else r.stderr)


def lint(path: Path, modules: dict) -> tuple[list[str], list[str]]:
    L = json.loads(path.read_text(encoding="utf-8"))
    err, warn = [], []
    blocks = [(si, bi, b) for si, s in enumerate(L["sections"]) for bi, b in enumerate(s["blocks"])]
    where = lambda si, bi, b: f"s{si + 1}.b{bi + 1}({b['type']})"
    types = [b["type"] for _, _, b in blocks]
    if types[0] != "hook":
        err.append("first block should be a hook")
    if types[-1] != "mastery-check":
        err.append("last block must be the mastery-check")
    for need in ("mission", "recap"):
        if need not in types:
            err.append(f"missing a {need} block")
    if sum(t in HANDS_ON for t in types) < 6:
        warn.append("fewer than 6 hands-on blocks")

    longest_correct = total_q = 0
    practised = set()
    for si, bi, b in blocks:
        w = where(si, bi, b)
        t = b["type"]
        if t in HANDS_ON or t == "mastery-check":
            practised.update(b.get("concepts", []))
        if t == "text" and words(b["text"]) > 120:
            err.append(f"{w}: {words(b['text'])} words (max 120)")
        if t == "story" and words(b["text"]) > 200:
            err.append(f"{w}: {words(b['text'])} words (max 200)")
        if t in ("quiz", "mastery-check"):
            for qi, q in enumerate(b["questions"]):
                n = sum(o["correct"] for o in q["options"])
                if n != 1:
                    err.append(f"{w} q{qi + 1}: {n} correct options (need exactly 1)")
                total_q += 1
                lens = [len(o["text"]) for o in q["options"]]
                if q["options"][lens.index(max(lens))]["correct"]:
                    longest_correct += 1
        if t == "scenario":
            nodes = b["nodes"]
            if b["start"] not in nodes:
                err.append(f"{w}: start node {b['start']!r} missing")
            seen, stack = set(), [b["start"]]
            while stack:
                n = stack.pop()
                if n in seen or n not in nodes:
                    continue
                seen.add(n)
                for c in nodes[n].get("choices", []):
                    if c["next"] not in nodes:
                        err.append(f"{w}: node {n!r} -> missing {c['next']!r}")
                    if not c.get("feedback"):
                        warn.append(f"{w}: choice in {n!r} has no feedback")
                    stack.append(c["next"])
            if set(nodes) - seen:
                err.append(f"{w}: unreachable nodes {sorted(set(nodes) - seen)}")
            if not any(not nodes[n].get("choices") for n in nodes):
                err.append(f"{w}: no ending node")
        if t == "sort-match" and b["mode"] == "sort":
            cats = set(b.get("categories", []))
            if not cats:
                err.append(f"{w}: sort mode needs categories")
            for it in b["items"]:
                if not isinstance(it, dict) or it.get("answer") not in cats:
                    err.append(f"{w}: item {it!r} answer not in categories")
        if t == "sort-match" and b["mode"] == "match":
            if not all(isinstance(it, dict) and "left" in it for it in b["items"]):
                err.append(f"{w}: match mode needs {{left,right}} items")
        if t == "debug-challenge":
            n_lines = len(b["code"].rstrip("\n").split("\n"))
            for bug in b["bugs"]:
                if bug["line"] > n_lines:
                    err.append(f"{w}: bug line {bug['line']} > {n_lines} lines")
        if t == "code-lab" and b["language"].lower() in ("js", "javascript", "node"):
            if "expected_output" in b:
                if not b.get("solution"):
                    err.append(f"{w}: has expected_output but no solution")
                else:
                    ok, out = run_js(b["solution"], b.get("env", {}))
                    if not ok:
                        err.append(f"{w}: solution crashes: {out.strip()[:200]}")
                    elif out.strip() != str(b["expected_output"]).strip() and "skipped" not in out:
                        err.append(f"{w}: solution prints {out.strip()[:120]!r}, expected {str(b['expected_output']).strip()[:120]!r}")

    if total_q >= 6 and longest_correct / total_q > 0.6:
        warn.append(f"correct option is the longest in {longest_correct}/{total_q} questions")
    if total_q >= 8 and longest_correct == 0:
        warn.append(f"correct option is never the longest ({total_q} questions): a guessable pattern too")
    mod = modules.get(L["module"])
    if mod:
        mins = sum(s["minutes"] for s in L["sections"])
        if abs(mins - mod["minutes"]) > 15:
            warn.append(f"sections sum to {mins} min, module plans {mod['minutes']}")
        missing = set(mod["concepts"]) - practised
        if missing:
            err.append(f"concepts never practised: {', '.join(sorted(missing))}")
    return err, warn


def main(argv: list[str]) -> int:
    modules = {}
    if "--curriculum" in argv:
        i = argv.index("--curriculum")
        cur = json.loads(Path(argv[i + 1]).read_text(encoding="utf-8"))
        modules = {m["id"]: m for m in cur["modules"]}
        argv = argv[:i] + argv[i + 2:]
    if not argv:
        print(__doc__)
        return 2
    bad = 0
    for f in argv:
        err, warn = lint(Path(f), modules)
        mark = "✗" if err else "✓"
        print(f"{mark} {f}: {len(err)} error(s), {len(warn)} warning(s)")
        for e in err:
            print("   error:", e)
        for w in warn:
            print("   warn: ", w)
        bad += bool(err)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
