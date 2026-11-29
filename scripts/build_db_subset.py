#!/usr/bin/env python3
"""
Dev utility: build a *subset* seforim.db (official Otzaria schema) from a local
checkout of Sivan22/otzaria-library, for running the web app without the 7.4GB
production database.

Usage:
  python3 scripts/build_db_subset.py [SRC_DIR] [OUT_DB]

Defaults:
  SRC_DIR = /tmp/otzaria-library/אוצריא
  OUT_DB  = /tmp/seforim.db

Run the server with:
  SEFORIM_DB_PATH=/tmp/seforim.db
"""
import os
import re
import sys
import json
import sqlite3
import unicodedata

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_SRC = '/tmp/otzaria-library/אוצריא'
DEFAULT_OUT = '/tmp/seforim.db'
METADATA_CANDIDATES = ['/tmp/metadata.json']

# Canonical top-category order (Otzaria Flutter ORDERED_TOP_CATEGORIES)
TOP_ORDER = [
    'תנ"ך', 'מדרש', 'משנה', 'תלמוד בבלי', 'תלמוד ירושלמי', 'תוספתא',
    'הלכה', 'שו"ת', 'קבלה', 'סדר התפילה', 'מחשבת ישראל', 'חסידות',
    'ספרי מוסר', 'מילונים וספרי יעץ', 'לימוד יומי', 'ספרות עזר', 'בית שני',
]

# Per-top-category book caps (keeps the subset DB small enough for dev)
BOOK_CAPS = {
    'תנך': 40,
    'תלמוד בבלי': 45,
    'מדרש': 20,
}
DEFAULT_CAP = 14
MAX_BOOK_BYTES = 3_000_000  # skip huge files

HEADING_RE = re.compile(r'^\s*<h([1-6])>(.*?)</h\1>\s*$', re.UNICODE)
TAG_RE = re.compile(r'<[^>]+>')

# תיקיות של ספרי יסוד — עדיפות בבחירת התת-קבוצה על פני פירושים ואחרונים
CORE_FOLDERS = {
    'תורה', 'נביאים', 'כתובים', 'תרגומים',
    'זרעים', 'מועד', 'נשים', 'נזיקין', 'קדשים', 'טהרות',
    'סדר זרעים', 'סדר מועד', 'סדר נשים', 'סדר נזיקין', 'סדר קדשים', 'סדר טהרות',
    'משנה תורה', 'שולחן ערוך', 'טור', 'מכילתא', 'ספרא', 'בראיתא',
    'תפילה', 'סדור', 'סידור',
}
COMMENTARY_FOLDERS = {'אחרונים', 'ראשונים', 'מפרשים', 'נושאי כלים', 'מחברי זמננו'}


def selection_priority(rel_file: str) -> int:
    """0 = ספר יסוד (תורה, סדרי הש"ס וכו'), 1 = פירושים/אחרונים."""
    parts = rel_file.split('/')
    if any(p in CORE_FOLDERS for p in parts[:-1]):
        return 0
    if any(p in COMMENTARY_FOLDERS for p in parts[:-1]):
        return 2
    return 1


def norm_top(name: str) -> str:
    name = name.replace('\u05f4', '"').replace('\u05f3', "'").strip()
    stripped = name.replace('"', '').replace("'", '')
    for t in TOP_ORDER:
        t2 = t.replace('\u05f4', '"').replace('\u05f3', "'").replace('"', '').replace("'", '')
        if stripped == t2:
            return t
    return name


def top_order(name: str) -> int:
    name = norm_top(name)
    return TOP_ORDER.index(name) if name in TOP_ORDER else len(TOP_ORDER)


def strip_tags(s: str) -> str:
    return TAG_RE.sub('', s).strip()


def collect_books(src: str):
    """DFS the library tree; returns (categories dict path->order, selected book list)."""
    categories = {}   # rel dir path -> order index
    books = []        # (rel_file_path, top_cat, depth)

    for dirpath, dirnames, filenames in os.walk(src):
        dirnames.sort()
        rel_dir = os.path.relpath(dirpath, src).replace(os.sep, '/')
        depth = 0 if rel_dir == '.' else rel_dir.count('/') + 1
        for f in sorted(filenames):
            if not f.endswith('.txt'):
                continue
            full = os.path.join(dirpath, f)
            try:
                size = os.path.getsize(full)
            except OSError:
                continue
            if size > MAX_BOOK_BYTES or size == 0:
                continue
            rel_file = (rel_dir + '/' + f).lstrip('./')
            top = rel_file.split('/')[0]
            books.append((rel_file, top, depth, full))

    by_top = {}
    for b in books:
        by_top.setdefault(b[1], []).append(b)

    selected = []
    for top, blist in by_top.items():
        # caps are keyed by the on-disk spelling (no gershayim); compare stripped
        cap = BOOK_CAPS.get(top) or BOOK_CAPS.get(top.replace('"', '').replace("'", '')) or DEFAULT_CAP
        # prefer core books (תורה, סדרי הש"ס), then shallow paths, then name order
        blist.sort(key=lambda b: (selection_priority(b[0]), b[2], b[0]))
        chosen = blist[:cap]
        selected.extend(chosen)
        # register only categories that lead to selected books
        for rel_file, _, _, _ in chosen:
            parts = rel_file.split('/')[:-1]
            for i in range(1, len(parts) + 1):
                p = '/'.join(parts[:i])
                if p not in categories:
                    categories[p] = None

    # assign category order: top order first, then alphabetical
    def cat_key(path):
        parts = path.split('/')
        t = top_order(parts[0])
        rest = '/'.join(parts[1:])
        return (t, rest)

    ordered = sorted(categories.keys(), key=cat_key)
    cat_order = {p: (i + 1) for i, p in enumerate(ordered)}
    return cat_order, selected


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_SRC
    out = sys.argv[2] if len(sys.argv) > 2 else DEFAULT_OUT
    if not os.path.isdir(src):
        print(f"[subset-db] Source dir not found: {src}")
        sys.exit(1)

    # load metadata
    meta = {}
    for cand in METADATA_CANDIDATES:
        if os.path.exists(cand):
            try:
                with open(cand, encoding='utf-8') as f:
                    for item in json.load(f):
                        t = (item.get('title') or '').strip()
                        if t:
                            meta[t] = item
            except Exception as e:
                print(f"[subset-db] metadata load failed: {e}")
            break

    cat_order, selected = collect_books(src)
    print(f"[subset-db] {len(cat_order)} categories, {len(selected)} books selected")

    if os.path.exists(out):
        os.remove(out)
    conn = sqlite3.connect(out)
    cur = conn.cursor()
    cur.executescript("""
    CREATE TABLE category (id INTEGER PRIMARY KEY, parentId INTEGER, title TEXT NOT NULL, orderIndex INTEGER);
    CREATE TABLE source (id INTEGER PRIMARY KEY, name TEXT);
    CREATE TABLE book (id INTEGER PRIMARY KEY, categoryId INTEGER, title TEXT NOT NULL,
                       orderIndex INTEGER, heShortDesc TEXT, pubDate TEXT, pubPlace TEXT);
    CREATE TABLE author (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE book_author (bookId INTEGER NOT NULL, authorId INTEGER NOT NULL);
    CREATE TABLE line (id INTEGER PRIMARY KEY, bookId INTEGER NOT NULL,
                       lineIndex INTEGER NOT NULL, content TEXT, heRef TEXT);
    CREATE TABLE toc (id INTEGER PRIMARY KEY, bookId INTEGER NOT NULL, text TEXT, lineIndex INTEGER, level INTEGER DEFAULT 1);
    CREATE INDEX idx_line_book ON line(bookId, lineIndex);
    CREATE INDEX idx_toc_book ON toc(bookId, lineIndex);
    CREATE INDEX idx_book_cat ON book(categoryId);
    """)

    # categories
    cat_ids = {}  # path -> id
    next_cat_id = 1
    for path in sorted(cat_order.keys(), key=cat_order.get):
        parts = path.split('/')
        title = parts[-1]
        parent_path = '/'.join(parts[:-1]) or None
        parent_id = cat_ids.get(parent_path)
        cur.execute('INSERT INTO category (id, parentId, title, orderIndex) VALUES (?,?,?,?)',
                    (next_cat_id, parent_id, title, cat_order[path]))
        cat_ids[path] = next_cat_id
        next_cat_id += 1

    # authors
    author_ids = {}
    next_author_id = 1

    # books + lines + toc
    book_id = 1
    total_lines = 0
    total_toc = 0
    for rel_file, _, _, full in selected:
        parts = rel_file.split('/')
        title = strip_tags(os.path.splitext(parts[-1])[0]).strip()
        cat_path = '/'.join(parts[:-1])
        cat_id = cat_ids.get(cat_path)
        m = meta.get(title) or meta.get(title.replace('"', '"').replace("'", "'")) or {}
        author = (m.get('author') or '').strip()
        aid = None
        if author:
            aid = author_ids.get(author)
            if aid is None:
                aid = next_author_id
                author_ids[author] = aid
                cur.execute('INSERT INTO author (id, name) VALUES (?,?)', (aid, author))
                next_author_id += 1
        cur.execute(
            'INSERT INTO book (id, categoryId, title, orderIndex, heShortDesc, pubDate, pubPlace) VALUES (?,?,?,?,?,?,?)',
            (book_id, cat_id, title, book_id, m.get('heShortDesc'), m.get('pubDate'), m.get('pubPlace')))
        if aid:
            cur.execute('INSERT INTO book_author (bookId, authorId) VALUES (?,?)', (book_id, aid))

        try:
            with open(full, encoding='utf-8', errors='replace') as f:
                text = f.read()
        except OSError:
            book_id += 1
            continue

        line_rows = []
        toc_rows = []
        line_index = 0
        he_ref = ''
        for raw in text.split('\n'):
            line = raw.rstrip('\r').strip()
            if not line:
                continue
            line_index += 1
            hm = HEADING_RE.match(line)
            if hm:
                heading = strip_tags(hm.group(2)).strip()
                he_ref = heading
                toc_rows.append((book_id, heading, line_index, int(hm.group(1))))
            line_rows.append((book_id, line_index, line, he_ref or None))

        cur.executemany('INSERT INTO line (bookId, lineIndex, content, heRef) VALUES (?,?,?,?)', line_rows)
        cur.executemany('INSERT INTO toc (bookId, text, lineIndex, level) VALUES (?,?,?,?)', toc_rows)
        total_lines += len(line_rows)
        total_toc += len(toc_rows)
        book_id += 1
        if book_id % 25 == 0:
            conn.commit()

    conn.commit()
    size_mb = os.path.getsize(out) / (1024 * 1024)
    print(f"[subset-db] DONE: {book_id - 1} books, {total_lines} lines, {total_toc} toc entries -> {out} ({size_mb:.1f} MB)")
    conn.close()


if __name__ == '__main__':
    main()
