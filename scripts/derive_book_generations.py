# ⚠️ שים לב: המפה הקנונית היא assets/dictionaries/bookGenerations.json
# (3,301 כותרות; הופקה מ-lists מוגדרים של ראשונים/אחרונים/חז"ל + דורות
# toldot-gedolei-yisrael + שמות מ-allpaths.txt). הסקריפט הזה היה שלב ביניים —
# אין להריץ אותו כדי לדרוס את ה-JSON לפני עדכון הלוגיקה לגרסה הסופית.
#!/usr/bin/env python3
"""Derive a book-title → generation (era) map from the official biographies
bundle (Otzaria/toldot-gedolei-yisrael) and the library metadata, mirroring the
official app's `book_generation` tables (AuthorQueries.sq readTitleGenerations).

Output: assets/dictionaries/bookGenerations.json ({title: generation})
"""
import json
import re
import sys

import unicodedata

BIO = '/tmp/bio-full.json'
META = '/tmp/metadata.json'
OUT = '/home/user/maim-chaim/assets/dictionaries/bookGenerations.json'

ERA_MAP = {
    'mikra': 'תורה שבכתב',
    'zugot': 'חז"ל',
    'tannaim': 'חז"ל',
    'amoraim': 'חז"ל',
    'savoraim': 'חז"ל',
    'geonim': 'גאונים',
    'rishonim': 'ראשונים',
    'acharonim': 'אחרונים',
    'modern': 'מחברי זמננו',
}


def norm(s):
    if not s:
        return ''
    s = unicodedata.normalize('NFKD', s)
    s = ''.join(ch for ch in s if not unicodedata.combining(ch))
    s = s.replace('"', '').replace('״', '').replace("'", '').replace('׳', '')
    s = re.sub(r'[ֱֲֳֻּ]', '', s)
    s = re.sub(r'\s+', ' ', s).strip()
    s = re.sub(r'^(רבי|ר|ה)(?= )', '', s).strip()
    return s


def main():
    bio = json.load(open(BIO, encoding='utf-8'))
    name_to_gen = {}
    for e in bio.get('entries', []):
        fields = e.get('fields') or {}
        era = ((e.get('era') or {}).get('value')) or ''
        gen = ERA_MAP.get(era)
        if not gen:
            continue
        names = []
        nm = fields.get('name')
        if nm:
            names.append(nm.get('value') if isinstance(nm, dict) else nm)
        for ka in fields.get('known_as') or []:
            names.append(ka if isinstance(ka, str) else ka.get('value', ''))
        for n in names:
            n = norm(n)
            if n and n not in name_to_gen:
                name_to_gen[n] = gen

    meta = json.load(open(META, encoding='utf-8'))
    out = {}
    misses = 0
    for item in meta:
        title = (item.get('title') or '').strip()
        if not title:
            continue
        author = (item.get('author') or '').strip()
        gen = None
        if author:
            a = norm(author)
            gen = name_to_gen.get(a)
            if not gen:
                # try last token(s) or substring match
                for tok in [a.split()[-1]] + [t for t in a.split() if len(t) > 3]:
                    if tok in name_to_gen:
                        gen = name_to_gen[tok]
                        break
            if not gen:
                for name, g in name_to_gen.items():
                    if len(name) > 5 and (name in a or a in name):
                        gen = g
                        break
        if not gen:
            # commentary books ('רשי על בראשית', 'גור אריה על ...'): try the
            # leading tokens of the title against the biography names
            tn = norm(title)
            for tok in tn.replace(' על ', ' ').split():
                if len(tok) >= 3 and tok in name_to_gen:
                    gen = name_to_gen[tok]
                    break
        if gen:
            out[title] = gen
        else:
            misses += 1
    json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'generations: {len(out)} books mapped, {misses} unmatched')


if __name__ == '__main__':
    main()
