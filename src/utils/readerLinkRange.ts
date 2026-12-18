/** Pure helpers for range-end link data, mirroring Otzaria's database layer
 * (lib/data/data_providers/database_library_provider.dart:
 * _rangeEndSelectColumns / _rangeEndJoinClause) and the display suffix of
 * lib/models/links.dart (_rangeDisplaySuffix). No DB imports here so the
 * logic stays unit-testable on the frontend. */

/** Raw row shape produced by the SELECT over link_range joined with line. */
export interface LinkRangeRow {
  linkId: number | string;
  side: number;
  heRef?: string | null;
  endLineIndex?: number | string | null;
}

/** One resolved range end: the destination ref string plus the destination
 * end-line index, in the same base as CommentaryLink.line. */
export interface LinkRangeEnd {
  heRef?: string;
  lineEnd?: number;
}

/** Mirrors the rangeEndJoin usage of the source: the range end always lives on
 * the destination side of the stored link — a reader standing on the source
 * side (outgoing) jumps to side 1, and the inverse (incoming) panel jumps to
 * side 0. */
export function readerLinkRangeEndSide(direction: 'outgoing' | 'incoming'): 0 | 1 {
  return direction === 'outgoing' ? 1 : 0;
}

/** Picks the range end of one link on one side. The source joins on the
 * (linkId, side) pair, which its schema keeps unique; when a degenerate table
 * carries several rows, the latest end line wins so a mid-range end can never
 * surface. Rows without any index keep encounter order after the indexed ones. */
export function pickLinkRangeEnd(
  rows: readonly LinkRangeRow[],
  linkId: number | string,
  side: 0 | 1,
): LinkRangeEnd | null {
  let best: { heRef?: string; lineEnd?: number; order: number } | null = null;
  for (const row of rows) {
    if (String(row.linkId) !== String(linkId)) continue;
    if (Number(row.side) !== side) continue;
    const heRef = typeof row.heRef === 'string' ? row.heRef.trim() : '';
    // Number(null) הוא 0 — חייב סינון מפורש לפני ההמרה.
    const hasIndex = row.endLineIndex != null && row.endLineIndex !== '' && Number.isSafeInteger(Number(row.endLineIndex));
    const index = hasIndex ? Number(row.endLineIndex) : NaN;
    if (!heRef && !hasIndex) continue;
    const order = hasIndex ? index : Number.NEGATIVE_INFINITY;
    if (best && order <= best.order) continue;
    best = { order, ...(heRef ? { heRef } : {}), ...(hasIndex ? { lineEnd: index } : {}) };
  }
  if (!best) return null;
  const { heRef, lineEnd } = best;
  return { ...(heRef ? { heRef } : {}), ...(lineEnd != null ? { lineEnd } : {}) };
}

/** Mirrors _rangeDisplaySuffix: for a range link the display ref gains
 * '–<end>' when only the trailing segments differ (e.g. '…, י, ב–ג'), or
 * ' – <full end ref>' when the refs diverge earlier. No suffix when the end
 * is missing or identical to the start. An empty start has no range suffix —
 * the caller falls back to its own line-number label, as the source always
 * carries a non-empty heRef. */
export function appendHeRefRangeSuffix(
  startRef: string | null | undefined,
  endRef: string | null | undefined,
): string {
  const start = (startRef ?? '').trim();
  const end = (endRef ?? '').trim();
  if (!start || !end || end === start) return start;
  const startSegs = start.split(', ');
  const endSegs = end.split(', ');
  let common = 0;
  while (
    common < startSegs.length - 1 &&
    common < endSegs.length - 1 &&
    startSegs[common] === endSegs[common]
  ) {
    common++;
  }
  const tail = endSegs.slice(common).join(', ');
  return common > 0 ? start + '–' + tail : start + ' – ' + tail;
}
