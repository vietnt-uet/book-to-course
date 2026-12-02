#!/usr/bin/env python3
"""Summarise a progress.json exported from a course page (stage 8 input).

Usage: python scripts/progress_report.py <progress.json> <workdir>

Prints a Markdown report: modules passed (score, tries), weakest concepts
(miss counts mapped to names and modules), unfinished missions, reflection
notes, scenario outcomes and overdue reviews. /course-feedback reads this
report to update learner/profile.md and decide what to re-teach.
"""
from __future__ import annotations

import json
import sys
from collections import Counter
from datetime import date
from pathlib import Path


def main(progress: Path, wd: Path) -> int:
    p = json.loads(progress.read_text(encoding="utf-8"))
    S = p["state"]
    cur = json.loads((wd / "curriculum.json").read_text(encoding="utf-8"))
    graph = json.loads((wd / "concept-graph.json").read_text(encoding="utf-8")) if (wd / "concept-graph.json").exists() else {"nodes": []}
    names = {n["id"]: n["name"]["vi"] if n["name"]["en"].lower() in n["name"]["vi"].lower() else f"{n['name']['vi']} ({n['name']['en']})" for n in graph["nodes"]}
    mod_of = {c: m for m in cur["modules"] for c in m["concepts"]}
    titles = {m["id"]: m["title"] for m in cur["modules"]}

    out = [f"# Báo cáo tiến độ: {p.get('title', cur['title'])}", f"Xuất lúc {p.get('exported', '?')} · XP {S.get('xp', 0)}", ""]
    out.append("## Các tầng")
    for m in cur["modules"]:
        r = S.get("mastery", {}).get(m["id"])
        mark = "✅" if r and r.get("passed") else ("❌" if r else "·")
        extra = f" {round(r['score'] * 100)}%, {r.get('tries', 1)} lần" if r else " chưa làm"
        out.append(f"- {mark} {m['id']} {m['title']}:{extra}")
    misses = Counter(S.get("misses", {}))
    if misses:
        out += ["", "## Khái niệm hay sai nhất"]
        for c, n in misses.most_common(8):
            m = mod_of.get(c)
            out.append(f"- {names.get(c, c)}: sai {n} lần" + (f" (dạy ở {m['id']})" if m else ""))
    checks = S.get("checks", {})
    pending = [k for k, v in checks.items() if v.get("started") and not all(v.get("done", []) or [False])]
    if pending:
        out += ["", "## Nhiệm vụ đang dở"] + [f"- {k} (bắt đầu {checks[k]['started']})" for k in pending]
    notes = {k: v for k, v in S.get("notes", {}).items() if v and not k.endswith(".code")}
    if notes:
        out += ["", "## Ghi chú suy ngẫm của người học"]
        for k, v in notes.items():
            mid = k.split(".")[0]
            out.append(f"- [{mid} {titles.get(mid, '')}] {v.strip()[:500]}")
    scen = [e for e in S.get("log", []) if e.get("kind") == "scenario"]
    if scen:
        out += ["", "## Tình huống"] + [f"- {e['key']}: {e['outcome']}" for e in scen[-10:]]
    today = date.today().isoformat()
    due = [f"{m} (hạn {r['due']})" for m, r in S.get("review", {}).items() if r["due"] <= today]
    if due:
        out += ["", "## Ôn tập quá hạn", "- " + ", ".join(due)]
    print("\n".join(out))
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(Path(sys.argv[1]), Path(sys.argv[2])))
