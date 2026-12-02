#!/usr/bin/env python3
"""Stage 1 (ingest): split a book into chapter markdown files.

Usage: python scripts/ingest.py <book> <workdir> [--max-words 9000]

<book> may be a .pdf, .epub, .md/.markdown/.txt file, or a directory of
.md/.txt files (one chapter per file, sorted by name).

Writes:
  <workdir>/chapters/NN.md   one file per chapter, starting with "# <title>"
  <workdir>/meta.json        {"title", "source", "format", "chapters": [{id, title, words, file, pages?}]}

Very long chapters are split into parts (NN-a, NN-b, ...) at paragraph
boundaries so each analysis call stays within a comfortable size.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

MIN_WORDS = 150  # chapters shorter than this are folded into the previous one


def words(text: str) -> int:
    return len(text.split())


def clean(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("­", "")
    text = re.sub(r"-\n(\w)", r"\1", text)  # de-hyphenate line breaks
    text = re.sub(r"[ \t]+\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


# ---------------------------------------------------------------- PDF
def from_pdf(path: Path) -> tuple[str, list[dict]]:
    import pymupdf

    doc = pymupdf.open(path)
    title = (doc.metadata or {}).get("title") or path.stem
    pages = [clean(p.get_text("text")) for p in doc]
    toc = [(lvl, t.strip(), pg) for lvl, t, pg in doc.get_toc() if pg > 0]
    top = min((lvl for lvl, _, _ in toc), default=1)
    marks = [(t, pg) for lvl, t, pg in toc if lvl == top]
    if len(marks) < 2:
        # No usable outline: fixed windows of ~10 pages.
        marks = [(f"Pages {i + 1}-{min(i + 10, len(pages))}", i + 1) for i in range(0, len(pages), 10)]
    chapters = []
    for i, (t, start) in enumerate(marks):
        end = marks[i + 1][1] - 1 if i + 1 < len(marks) else len(pages)
        body = "\n\n".join(pages[start - 1 : max(end, start)])
        chapters.append({"title": t, "text": body, "pages": f"{start}-{max(end, start)}"})
    return title, chapters


# ---------------------------------------------------------------- EPUB
def html_to_md(html: bytes) -> tuple[str | None, str]:
    from bs4 import BeautifulSoup

    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "nav"]):
        tag.decompose()
    heading = soup.find(["h1", "h2"])
    out = []
    for el in soup.find_all(["h1", "h2", "h3", "h4", "p", "li", "pre", "blockquote"]):
        if el.find_parent(["li", "pre", "blockquote"]) and el.name != "pre":
            continue
        text = el.get_text("\n" if el.name == "pre" else " ", strip=el.name != "pre")
        if not text.strip():
            continue
        if el.name in ("h1", "h2", "h3", "h4"):
            out.append("#" * (int(el.name[1]) + 1) + " " + text)
        elif el.name == "li":
            out.append("- " + text)
        elif el.name == "pre":
            out.append("```\n" + text.strip("\n") + "\n```")
        elif el.name == "blockquote":
            out.append("> " + text)
        else:
            out.append(text)
    return (heading.get_text(" ", strip=True) if heading else None), clean("\n\n".join(out))


def from_epub(path: Path) -> tuple[str, list[dict]]:
    import ebooklib
    from ebooklib import epub

    book = epub.read_epub(str(path), options={"ignore_ncx": True})
    meta_title = book.get_metadata("DC", "title")
    title = meta_title[0][0] if meta_title else path.stem
    chapters = []
    for idref, _ in book.spine:
        item = book.get_item_with_id(idref)
        if item is None or item.get_type() != ebooklib.ITEM_DOCUMENT:
            continue
        heading, text = html_to_md(item.get_content())
        if text:
            chapters.append({"title": heading or Path(item.get_name()).stem, "text": text})
    return title, chapters


# ---------------------------------------------------------------- Markdown / text
HEADING = re.compile(r"^(#{1,2} .+|(?:chapter|chương|part|phần)\s+[\w.]+.*)$", re.I | re.M)


SETEXT = re.compile(r"^(?P<t>[^\n#>*-].*)\n(?P<u>=+|-+)[ \t]*$", re.M)


TOC_LINE = re.compile(r"^chapter\s+(\d+)[:.]?\s+(.+)$", re.I | re.M)
BACK_MATTER = re.compile(r"^(conclusion|epilogue|afterword|appendix|glossary)\b.*$", re.I | re.M)
END_MATTER = re.compile(r"^(index|notes|bibliography|about the author)\s*$", re.I | re.M)


def from_toc_text(text: str) -> list[dict] | None:
    """Text extracted from a PDF/ebook: a contents list "Chapter N Title" near the
    top, and in the body each chapter opens with a line holding just "N"
    followed by its title. Locate each start in order; None if it doesn't fit."""
    toc: dict[int, str] = {}
    for m in TOC_LINE.finditer(text):
        n = int(m.group(1))
        if n not in toc:
            toc[n] = m.group(2).strip()
    if len(toc) < 3 or sorted(toc) != list(range(1, len(toc) + 1)):
        return None
    lines = text.split("\n")
    offsets, pos = [], 0
    for ln in lines:
        offsets.append(pos)
        pos += len(ln) + 1
    starts, i = [], 0
    for n in sorted(toc):
        key = re.sub(r"\W+", " ", toc[n]).lower().split()[:3]
        while i < len(lines) - 1:
            j = i + 1
            while j < len(lines) - 1 and not lines[j].strip():
                j += 1
            nxt = re.sub(r"\W+", " ", lines[j]).lower().split()[:3]
            if lines[i].strip() == str(n) and nxt == key:
                break
            i += 1
        else:
            return None
        starts.append((n, i))
        i += 1
    chapters = []
    for k, (n, li) in enumerate(starts):
        begin = offsets[li + 1]
        end = offsets[starts[k + 1][1]] if k + 1 < len(starts) else len(text)
        body = text[begin:end]
        if k + 1 == len(starts):  # last chapter: stop at back matter, keep it as its own chapter
            back = BACK_MATTER.search(body)
            stop = END_MATTER.search(body, back.end() if back else 0)
            tail_end = stop.start() if stop else len(body)
            if back:
                chapters.append({"title": f"{n}. {toc[n]}", "text": body[: back.start()].strip()})
                chapters.append({"title": back.group(0).strip(), "text": body[back.start(): tail_end].strip()})
                continue
            body = body[:tail_end]
        chapters.append({"title": f"{n}. {toc[n]}", "text": body.strip()})
    return chapters


def from_text(text: str, fallback_title: str) -> tuple[str, list[dict]]:
    toc_chapters = from_toc_text(clean(text))
    if toc_chapters:
        return fallback_title, toc_chapters
    # Normalise setext headings ("Title\n=====") to ATX ("# Title").
    text = SETEXT.sub(lambda m: ("# " if m["u"][0] == "=" else "## ") + m["t"].strip(), clean(text))
    marks = list(HEADING.finditer(text))
    if not marks:
        return fallback_title, [{"title": fallback_title, "text": text}]
    title = fallback_title
    chapters = []
    pre = text[: marks[0].start()].strip()
    if pre:
        chapters.append({"title": "Front matter", "text": pre})
    for i, m in enumerate(marks):
        end = marks[i + 1].start() if i + 1 < len(marks) else len(text)
        heading = m.group(0).lstrip("#").strip()
        chapters.append({"title": heading, "text": text[m.end() : end].strip()})
    return title, chapters


def from_dir(path: Path) -> tuple[str, list[dict]]:
    files = sorted(p for p in path.iterdir() if p.suffix.lower() in {".md", ".markdown", ".txt"})
    chapters = []
    for f in files:
        _, parts = from_text(f.read_text(encoding="utf-8"), f.stem)
        body = "\n\n".join(p["text"] for p in parts)
        first = parts[0]["title"] if parts and parts[0]["title"] != "Front matter" else f.stem
        chapters.append({"title": first, "text": body})
    return path.name, chapters


# ---------------------------------------------------------------- post-processing
def merge_short(chapters: list[dict]) -> list[dict]:
    """Fold very short chapters (front matter, part dividers) into the previous one."""
    out: list[dict] = []
    for ch in chapters:
        if out and words(ch["text"]) < MIN_WORDS:
            out[-1]["text"] += f"\n\n## {ch['title']}\n\n" + ch["text"]
        else:
            out.append(dict(ch))
    return out


def split_long(text: str, max_words: int) -> list[str]:
    if words(text) <= max_words:
        return [text]
    parts, cur, n = [], [], 0
    for para in text.split("\n\n"):
        w = words(para)
        if cur and n + w > max_words:
            parts.append("\n\n".join(cur))
            cur, n = [], 0
        cur.append(para)
        n += w
    if cur:
        parts.append("\n\n".join(cur))
    return parts


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("book", type=Path)
    ap.add_argument("workdir", type=Path)
    ap.add_argument("--max-words", type=int, default=9000)
    args = ap.parse_args()

    src: Path = args.book
    if src.is_dir():
        fmt, (title, chapters) = "dir", from_dir(src)
    elif src.suffix.lower() == ".pdf":
        fmt, (title, chapters) = "pdf", from_pdf(src)
    elif src.suffix.lower() == ".epub":
        fmt, (title, chapters) = "epub", from_epub(src)
    elif src.suffix.lower() in {".md", ".markdown", ".txt"}:
        fmt, (title, chapters) = "text", from_text(src.read_text(encoding="utf-8"), src.stem)
    else:
        print(f"Unsupported input: {src}", file=sys.stderr)
        return 2

    chapters = merge_short(chapters)
    if not chapters:
        print("No text extracted (scanned PDF? run OCR first).", file=sys.stderr)
        return 1

    out_dir = args.workdir / "chapters"
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.glob("*.md"):
        old.unlink()

    meta_chapters = []
    for i, ch in enumerate(chapters, 1):
        parts = split_long(ch["text"], args.max_words)
        for j, part in enumerate(parts):
            cid = f"{i:02d}" if len(parts) == 1 else f"{i:02d}-{chr(97 + j)}"
            ctitle = ch["title"] if len(parts) == 1 else f"{ch['title']} (part {j + 1}/{len(parts)})"
            file = out_dir / f"{cid}.md"
            file.write_text(f"# {ctitle}\n\n{part}\n", encoding="utf-8")
            entry = {"id": cid, "title": ctitle, "words": words(part), "file": f"chapters/{cid}.md"}
            if "pages" in ch:
                entry["pages"] = ch["pages"]
            meta_chapters.append(entry)

    meta = {"title": title, "source": str(src), "format": fmt, "chapters": meta_chapters}
    (args.workdir / "meta.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    total = sum(c["words"] for c in meta_chapters)
    print(f"{title}: {len(meta_chapters)} chapters, {total} words -> {args.workdir}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
