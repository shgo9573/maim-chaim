#!/usr/bin/env python3
"""Select sparse-checkout patterns for the dev subset library (per-round recipe)."""
import re, sys

ALLPATHS = '/tmp/allpaths.txt'
OUT = '/tmp/sparse_patterns.txt'

CORE_FOLDERS = {
    'תורה', 'נביאים', 'כתובים', 'תרגומים',
}
CAPS = {'תנך': 40, 'תלמוד בבלי': 45, 'מדרש': 20}
DEFAULT_CAP = 14
MAX_BYTES = 3_000_000

paths = []
with open(ALLPATHS, encoding='utf-8') as f:
    for line in f:
        line = line.strip()
        if line.endswith('.txt'):
            paths.append(line)

def top_cat(path):
    # אוצריא/<top>/...
    parts = path.split('/')
    return parts[1] if len(parts) > 2 else ''

def book_dir(path):
    # folder two levels under אוצריא (the book folder) — heuristics: keep whole book folder pattern
    return path

import collections
by_cat = collections.defaultdict(list)
for p in paths:
    by_cat[top_cat(p)].append(p)

selected = []
# priority: core chumash folders
for p in paths:
    parts = p.split('/')
    if len(parts) > 2 and parts[2] in CORE_FOLDERS:
        selected.append(p)

counts = collections.Counter()
def cat_key(c):
    for k in CAPS:
        if k in c:
            return k
    return c

# prefer shorter books (commentaries are big); sort by path length then take caps
for cat, plist in by_cat.items():
    key = cat_key(cat)
    cap = CAPS.get(key, DEFAULT_CAP)
    # group by top-2 folder (book) and pick whole folders
    folders = {}
    for p in plist:
        folder = '/'.join(p.split('/')[:3]) if len(p.split('/')) > 3 else p
        folders.setdefault(folder, []).append(p)
    # estimate folder size by count of files
    ordered = sorted(folders.items(), key=lambda kv: (len(kv[1]), kv[0]))
    for folder, files in ordered:
        if counts[key] >= cap:
            break
        total = sum(len(f.split('/')) for f in files)
        selected.extend(files)
        counts[key] += 1

seen = set()
with open(OUT, 'w', encoding='utf-8') as f:
    for p in selected:
        if p in seen:
            continue
        seen.add(p)
        f.write(p + '\n')
print('patterns:', len(seen))
