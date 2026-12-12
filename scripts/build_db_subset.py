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


def basename_title(path: str) -> str:
    return os.path.splitext(os.path.basename(path.replace('\\', '/')))[0].strip()


def load_link_target_counts(links_dir: str):
    """Count link rows targeting each book basename across links/*_links.json."""
    import glob
    counts = {}
    if not os.path.isdir(links_dir):
        return counts
    for f in glob.glob(os.path.join(links_dir, '*_links.json')):
        try:
            with open(f, encoding='utf-8') as fh:
                rows = json.load(fh)
        except (OSError, ValueError):
            continue
        for row in rows:
            if isinstance(row, dict):
                t = basename_title(row.get('path_2') or '')
                if t:
                    counts[t] = counts.get(t, 0) + 1
    return counts


def collect_books(src: str, link_counts=None, extra_per_top=30):
    """DFS the library tree; returns (categories dict path->order, selected book list).

    Beyond the per-top caps, books whose basename is a link target (link_counts)
    are added so the commentators panel shows the classic מפרשים too."""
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
        if link_counts:
            # extend with the most-linked commentary books on the chosen ones
            for b in sorted(blist[cap:], key=lambda b: -link_counts.get(basename_title(b[0]), 0)):
                if len(chosen) >= cap + extra_per_top:
                    break
                if link_counts.get(basename_title(b[0]), 0) > 0:
                    chosen.append(b)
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

    links_dir = os.path.join(os.path.dirname(os.path.abspath(src)), 'links')
    link_counts = load_link_target_counts(links_dir)
    print(f"[subset-db] link target titles: {len(link_counts)}")
    generations = {}
    for cand in BASE_DIR + '/assets/dictionaries/bookGenerations.json', os.path.join(os.path.dirname(src), 'bookGenerations.json'):
        if os.path.exists(cand):
            try:
                with open(cand, encoding='utf-8') as f:
                    generations = json.load(f)
                break
            except ValueError:
                pass
    print(f"[subset-db] generation map: {len(generations)} titles")
    cat_order, selected = collect_books(src, link_counts)
    print(f"[subset-db] {len(cat_order)} categories, {len(selected)} books selected")

    if os.path.exists(out):
        os.remove(out)
    conn = sqlite3.connect(out)
    cur = conn.cursor()
    cur.executescript("""
    CREATE TABLE category (id INTEGER PRIMARY KEY, parentId INTEGER, title TEXT NOT NULL, orderIndex INTEGER);
    CREATE TABLE source (id INTEGER PRIMARY KEY, name TEXT);
    CREATE TABLE book (id INTEGER PRIMARY KEY, categoryId INTEGER, title TEXT NOT NULL,
                       orderIndex INTEGER, heShortDesc TEXT, heDesc TEXT, pubDate TEXT, pubPlace TEXT,
                       compDate TEXT, compPlace TEXT);
    CREATE TABLE author (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE book_author (bookId INTEGER NOT NULL, authorId INTEGER NOT NULL);
    CREATE TABLE line (id INTEGER PRIMARY KEY, bookId INTEGER NOT NULL,
                       lineIndex INTEGER NOT NULL, content TEXT, heRef TEXT);
    CREATE TABLE toc (id INTEGER PRIMARY KEY, bookId INTEGER NOT NULL, text TEXT, lineIndex INTEGER, level INTEGER DEFAULT 1);
    CREATE TABLE connection_type (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
    CREATE TABLE generation (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
    CREATE TABLE book_generation (bookId INTEGER NOT NULL, generationId INTEGER NOT NULL);
    CREATE TABLE link (id INTEGER PRIMARY KEY, sourceBookId INTEGER, sourceLineId INTEGER,
                       targetBookId INTEGER, targetLineId INTEGER, connectionTypeId INTEGER,
                       startIndex INTEGER, endIndex INTEGER, orderIndex INTEGER);
    CREATE INDEX idx_line_book ON line(bookId, lineIndex);
    CREATE INDEX idx_toc_book ON toc(bookId, lineIndex);
    CREATE INDEX idx_book_cat ON book(categoryId);
    CREATE INDEX idx_link_source ON link(sourceLineId);
    CREATE INDEX idx_link_target ON link(targetLineId);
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
    gen_ids = {}
    next_gen_id = 1

    # books + lines + toc
    book_id = 1
    total_lines = 0
    total_toc = 0
    selected_rel_paths = set()
    for rel_file, _, _, full in selected:
        selected_rel_paths.add(rel_file)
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
            'INSERT INTO book (id, categoryId, title, orderIndex, heShortDesc, heDesc, pubDate, pubPlace, compDate, compPlace) VALUES (?,?,?,?,?,?,?,?,?,?)',
            (book_id, cat_id, title, book_id, m.get('heShortDesc'), m.get('heDesc'), m.get('pubDate'), m.get('pubPlace'), m.get('compDate'), m.get('compPlace')))
        if aid:
            cur.execute('INSERT INTO book_author (bookId, authorId) VALUES (?,?)', (book_id, aid))
        gen = generations.get(title)
        if gen:
            gid = gen_ids.get(gen)
            if gid is None:
                gid = next_gen_id
                gen_ids[gen] = gid
                cur.execute('INSERT OR IGNORE INTO generation (id, name) VALUES (?,?)', (gid, gen))
                next_gen_id += 1
            cur.execute('INSERT INTO book_generation (bookId, generationId) VALUES (?,?)', (book_id, gid))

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

    # ── קישורים (מסורת הש"ס, פירושים, מקבילות) מתוך links/*_links.json של המאגר ──
    total_links = _build_links(conn, cur, src, selected_rel_paths)
    size_mb = os.path.getsize(out) / (1024 * 1024)
    print(f"[subset-db] DONE: {book_id - 1} books, {total_lines} lines, {total_toc} toc entries, {total_links} links -> {out} ({size_mb:.1f} MB)")
    conn.close()


def _build_links(conn, cur, src, selected_rel_paths):
    """Populate the link table from the library's links/*_links.json files.

    Each file is named after its source book title; every row carries
    line_index_1 (source line), path_2 + line_index_2 (target book/line) and
    'Conection Type'. Rows are kept only when both books are in the subset.
    Line numbering matches the txt files' non-empty lines, which is what the
    line table stores (1-based, empties skipped)."""
    links_dir = os.path.join(os.path.dirname(os.path.abspath(src)), 'links')
    if not os.path.isdir(links_dir):
        print(f"[subset-db] links dir not found: {links_dir} (links table will be empty)")
        return 0

    # book lookup: by title, and by rel path under אוצריא (plus basename fallback)
    cur.execute('SELECT id, title FROM book')
    id_by_title = {}
    for bid, t in cur.fetchall():
        id_by_title.setdefault((t or '').strip(), bid)
    title_to_id = {}
    cur.execute('SELECT id, title FROM book')
    for bid, t in cur.fetchall():
        title_to_id.setdefault((t or '').strip(), bid)

    def target_book_id(path_2):
        # path_2 uses backslashes and may spell intermediate dirs differently
        # than the checkout, so match by path first and fall back to basename.
        rel = (path_2 or '').replace('\\', '/').strip()
        if rel.startswith('אוצריא/'):
            rel = rel[len('אוצריא/'):]
        rel = os.path.splitext(rel)[0]
        if rel in selected_rel_paths:
            return title_to_id.get(os.path.basename(rel).strip()) or title_to_id.get(os.path.basename(rel))
        base = os.path.basename((path_2 or '').replace('\\', '/'))
        base_title = strip_tags(os.path.splitext(base)[0]).strip()
        return title_to_id.get(base_title)

    # line id lookup: (bookId, lineIndex) -> line.id
    line_ids = {}
    cur.execute('SELECT id, bookId, lineIndex FROM line')
    for lid, bid, lidx in cur.fetchall():
        line_ids[(bid, lidx)] = lid

    conn_type_ids = {}
    next_conn_id = 1

    files = sorted(f for f in os.listdir(links_dir) if f.endswith('_links.json'))
    inserted = 0
    skipped_books = 0
    skipped_lines = 0
    batch = []
    conn.commit()
    for fname in files:
        stem = fname[:-len('_links.json')]
        src_title = strip_tags(stem).strip()
        src_book = title_to_id.get(src_title)
        if src_book is None:
            skipped_books += 1
            continue
        try:
            with open(os.path.join(links_dir, fname), encoding='utf-8') as f:
                rows = json.load(f)
        except (OSError, ValueError):
            skipped_books += 1
            continue
        per_line_counter = {}
        for row in rows:
            if not isinstance(row, dict):
                continue
            try:
                s_idx = int(float(row.get('line_index_1')))
                t_idx = int(float(row.get('line_index_2')))
            except (TypeError, ValueError):
                skipped_lines += 1
                continue
            tgt_book = target_book_id(row.get('path_2'))
            if tgt_book is None:
                skipped_books += 1
                continue
            s_line = line_ids.get((src_book, s_idx))
            t_line = line_ids.get((tgt_book, t_idx))
            if s_line is None or t_line is None:
                skipped_lines += 1
                continue
            ctype = (row.get('Conection Type') or '').strip() or None
            ct_id = None
            if ctype:
                ct_id = conn_type_ids.get(ctype)
                if ct_id is None:
                    ct_id = next_conn_id
                    conn_type_ids[ctype] = ct_id
                    cur.execute('INSERT OR IGNORE INTO connection_type (id, name) VALUES (?,?)', (ct_id, ctype))
                    next_conn_id += 1
            order = per_line_counter.get(s_line, 0)
            per_line_counter[s_line] = order + 1
            batch.append((src_book, s_line, tgt_book, t_line, ct_id, order))
            if len(batch) >= 5000:
                cur.executemany(
                    'INSERT INTO link (sourceBookId, sourceLineId, targetBookId, targetLineId, connectionTypeId, orderIndex) VALUES (?,?,?,?,?,?)',
                    batch)
                inserted += len(batch)
                batch.clear()
    if batch:
        cur.executemany(
            'INSERT INTO link (sourceBookId, sourceLineId, targetBookId, targetLineId, connectionTypeId, orderIndex) VALUES (?,?,?,?,?,?)',
            batch)
        inserted += len(batch)
    conn.commit()
    print(f"[subset-db] links: {inserted} inserted ({skipped_books} rows outside subset, {skipped_lines} rows with unknown line)")
    return inserted



if __name__ == '__main__':
    main()
