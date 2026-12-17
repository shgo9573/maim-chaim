/** Pure helpers for word-anchor and declared-base link data, mirroring Otzaria's
 * database layer (lib/data/data_providers/database_library_provider.dart):
 * _parseAnchorSpans, _markDeclaredBaseSources and _declaredBaseFamily. No DB
 * imports here so the logic stays unit-testable on the frontend. */

export interface LinkAnchorSpan {
  start: number;
  end?: number;
  label?: string;
}

/** Anchor record for one (linkId, side) pair, as the source groups them: the
 * first anchor (MIN charStart) for compatibility plus all spans, sorted by
 * position. link_anchor's PK is (linkId, side, charStart), so there cannot be
 * two anchors of the same link/side with the same charStart. */
export interface LinkAnchorSides {
  0?: LinkAnchorSpan[];
  1?: LinkAnchorSpan[];
}

/** Raw row shape produced by the grouped SELECT over link_anchor. */
export interface LinkAnchorRow {
  linkId: number | string;
  side: number;
  charStart: number;
  charEnd?: number | null;
  label?: string | null;
  spans?: string | null;
}

/** Mirrors _parseAnchorSpans: decodes "start:end:label;..." (label may contain
 * ':'), drops malformed parts and sorts by start. */
export function parseLinkAnchorSpans(value: string | null | undefined): LinkAnchorSpan[] {
  if (!value) return [];
  const result: LinkAnchorSpan[] = [];
  for (const part of value.split(';')) {
    if (!part) continue;
    const fields = part.split(':');
    const start = Number.parseInt(fields[0], 10);
    if (!Number.isSafeInteger(start) || start < 0) continue;
    const end = fields.length > 1 && fields[1] !== '' ? Number.parseInt(fields[1], 10) : undefined;
    const label = fields.length > 2 ? fields.slice(2).join(':') : '';
    result.push({
      start,
      ...(end != null && Number.isSafeInteger(end) ? { end } : {}),
      ...(label !== '' ? { label } : {}),
    });
  }
  result.sort((a, b) => a.start - b.start);
  return result;
}

/** Groups anchor rows by linkId and side (0 = source side, 1 = target side). */
export function collectLinkAnchorSides(rows: readonly LinkAnchorRow[]): Map<string, LinkAnchorSides> {
  const byLink = new Map<string, LinkAnchorSides>();
  for (const row of rows) {
    const side: 0 | 1 = Number(row.side) === 1 ? 1 : 0;
    const start = Number(row.charStart);
    if (!Number.isSafeInteger(start) || start < 0) continue;
    const key = String(row.linkId);
    const spans = parseLinkAnchorSpans(row.spans);
    const entry = byLink.get(key) ?? {};
    entry[side] = spans.length > 0 ? spans : [{ start, ...(row.charEnd != null ? { end: Number(row.charEnd) } : {}), ...(row.label ? { label: String(row.label) } : {}) }];
    byLink.set(key, entry);
  }
  return byLink;
}

/** One declared-base edge: a book declaring another book as its base.
 * Mirrors book_base_text (bookId → baseBookId) and default_commentator
 * (commentatorBookId → bookId). */
export interface DeclaredBaseEdge {
  bookId: number | string;
  baseId: number | string;
}

/** Mirrors _declaredBaseFamily: the declared bases of [bookId], their bases
 * (transitively), and every other book declaring one of them as base. Empty
 * when the book declares no base. Cycle-safe. */
export function computeDeclaredBaseFamily(
  edges: readonly DeclaredBaseEdge[],
  bookId: number | string,
): Set<string> {
  const self = String(bookId);
  const byBook = new Map<string, Set<string>>();
  for (const edge of edges) {
    const book = String(edge.bookId);
    const base = String(edge.baseId);
    if (!byBook.has(book)) byBook.set(book, new Set());
    byBook.get(book)!.add(base);
  }
  const ancestors = new Set<string>();
  const queue = [...(byBook.get(self) ?? [])];
  const seen = new Set(queue);
  while (queue.length > 0) {
    const id = queue.shift()!;
    ancestors.add(id);
    for (const base of byBook.get(id) ?? []) {
      if (!seen.has(base)) {
        seen.add(base);
        queue.push(base);
      }
    }
  }
  const family = new Set(ancestors);
  for (const edge of edges) {
    if (ancestors.has(String(edge.baseId)) && String(edge.bookId) !== self) {
      family.add(String(edge.bookId));
    }
  }
  return family;
}

/** Mirrors _markDeclaredBaseSources for one SOURCE row: provenance > 0 means a
 * declared base; otherwise membership in the declared-base family decides.
 * An empty family (the book declares no base) leaves the answer undefined —
 * exactly the source's "null means no base declaration for the book". */
export function resolveSourceDeclaredBase(
  baseProvenance: number | null | undefined,
  family: Set<string> | undefined,
  targetBookId: number | string | undefined,
): boolean | undefined {
  if ((baseProvenance ?? 0) > 0) return true;
  if (!family || family.size === 0) return undefined;
  if (targetBookId == null) return undefined;
  return family.has(String(targetBookId));
}
