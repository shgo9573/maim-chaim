export interface ReaderAnchorSpan {
  start: number;
  end?: number | null;
  label?: string | null;
}

export interface ReaderAnchorLink {
  lineIndex: number;
  linkId: number | string;
  anchorSide: 0 | 1;
  targetBookId: number | string;
  targetBookTitle: string;
  targetLine: number;
  targetReference?: string;
  connectionType: string;
  anchorStart: number;
  anchorEnd?: number | null;
  anchorLabel?: string | null;
  linkedAnchorStart?: number | null;
  linkedAnchorEnd?: number | null;
  anchorSpans: ReaderAnchorSpan[];
}

export interface ReaderAnchorsResponse {
  id: number | string;
  start: number;
  end: number;
  anchors: ReaderAnchorLink[];
}

export interface ReaderAnchorNote {
  charPos: number;
  body: string;
}

export interface ReaderAnchorHref {
  line: number;
  index: number;
  range: boolean;
}

export interface ReaderAnchorLinkResolution extends ReaderAnchorHref {
  link: ReaderAnchorLink;
}

export function parseReaderAnchorHref(value: string): ReaderAnchorHref | null {
  const href = value.trim();
  if (!href || /[\u0000-\u001f\u007f]/u.test(href)) return null;
  try {
    const url = new URL(href);
    if (
      url.protocol !== 'otzaria:' ||
      url.hostname.toLowerCase() !== 'anchor' ||
      url.pathname !== '' ||
      url.username ||
      url.password ||
      url.port ||
      url.hash ||
      url.searchParams.getAll('ref').length !== 1 ||
      [...url.searchParams.keys()].some((key) => key !== 'ref' && key !== 'range')
    ) return null;
    const rawRef = url.searchParams.get('ref') ?? '';
    const match = /^(\d+)_(\d+)$/u.exec(rawRef);
    if (!match) return null;
    const line = Number(match[1]);
    const index = Number(match[2]);
    if (!Number.isSafeInteger(line) || line < 0 || !Number.isSafeInteger(index) || index < 0) return null;
    const rangeValues = url.searchParams.getAll('range');
    if (rangeValues.length > 1 || (rangeValues.length === 1 && rangeValues[0] !== '1')) return null;
    return { line, index, range: rangeValues[0] === '1' };
  } catch {
    return null;
  }
}

export function resolveReaderAnchorLink(
  href: string,
  anchors: readonly ReaderAnchorLink[],
): ReaderAnchorLinkResolution | null {
  const parsed = parseReaderAnchorHref(href);
  if (!parsed) return null;
  const lineLinks = anchors.filter((link) => link.lineIndex === parsed.line + 1);
  const link = lineLinks[parsed.index];
  if (!link || !Number.isSafeInteger(link.targetLine) || link.targetLine < 1 ||
      !String(link.targetBookId).trim() || !link.targetBookTitle.trim()) return null;
  return { ...parsed, link };
}

export function resolveReaderAnchorBook<T extends { id: number | string }>(
  link: ReaderAnchorLink,
  books: readonly T[] | null | undefined,
): T | null {
  if (!books?.length) return null;
  const targetId = String(link.targetBookId);
  const matches = books.filter((book) => String(book.id) === targetId);
  return matches.length === 1 ? matches[0] : null;
}

export function mergeReaderAnchorLinks(
  current: readonly ReaderAnchorLink[],
  incoming: readonly ReaderAnchorLink[],
): ReaderAnchorLink[] {
  const merged = new Map<string, ReaderAnchorLink>();
  for (const link of [...current, ...incoming]) {
    const key = `${link.lineIndex}|${link.linkId}|${link.anchorSide}`;
    merged.set(key, link);
  }
  return [...merged.values()].sort((a, b) =>
    a.lineIndex - b.lineIndex ||
    a.anchorStart - b.anchorStart ||
    String(a.linkId).localeCompare(String(b.linkId), 'en', { numeric: true }) ||
    a.anchorSide - b.anchorSide,
  );
}

function visibleCharCount(html: string): number {
  let count = 0;
  for (let i = 0; i < html.length;) {
    if (html[i] === '<') {
      const end = html.indexOf('>', i + 1);
      if (end >= 0) { i = end + 1; continue; }
    }
    if (html[i] === '&') {
      const entity = /^&(?:#\d+|#x[\da-f]+|[a-z][\da-z]+);/iu.exec(html.slice(i));
      if (entity) { count++; i += entity[0].length; continue; }
    }
    count++;
    i++;
  }
  return count;
}

export function projectReaderAnchorSpans(
  spans: readonly ReaderAnchorSpan[],
  notes: readonly ReaderAnchorNote[],
  noteIndex?: number,
): ReaderAnchorSpan[] {
  if (!notes.length) return noteIndex === undefined ? [...spans] : [];
  if (notes.some((note) => !Number.isSafeInteger(note.charPos) || note.charPos < 0)) return [];
  const starts: number[] = [];
  const ends: number[] = [];
  const prefix: number[] = [0];
  let ordered = true;
  for (let i = 0; i < notes.length; i++) {
    if (i > 0 && notes[i].charPos < notes[i - 1].charPos) ordered = false;
    starts[i] = notes[i].charPos + prefix[i];
    prefix[i + 1] = prefix[i] + visibleCharCount(notes[i].body);
    ends[i] = notes[i].charPos + prefix[i + 1];
  }

  // Native Otzaria also renders anchors inside a database footnote body.
  // In that case offsets are projected into that one body, not back into
  // the surrounding source line.
  if (noteIndex !== undefined) {
    if (!Number.isSafeInteger(noteIndex) || noteIndex < 0 || noteIndex >= notes.length) return [];
    const bodyStart = starts[noteIndex];
    const bodyEnd = ends[noteIndex];
    const projected: ReaderAnchorSpan[] = [];
    for (const span of spans) {
      if (!Number.isSafeInteger(span.start) || span.start < 0) continue;
      if (span.end == null) {
        if (bodyStart < span.start && span.start < bodyEnd) {
          projected.push({ ...span, start: span.start - bodyStart });
        }
        continue;
      }
      if (!Number.isSafeInteger(span.end) || span.end <= span.start) continue;
      const start = Math.max(span.start, bodyStart);
      const end = Math.min(span.end, bodyEnd);
      if (end > start) projected.push({ ...span, start: start - bodyStart, end: end - bodyStart });
    }
    return projected;
  }

  const before = (at: number) => {
    let low = 0, high = starts.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (starts[mid] < at) low = mid + 1;
      else high = mid;
    }
    return low;
  };
  const inside = (at: number, i: number) => starts[i] < at && at < ends[i];
  const inBody = (at: number) => {
    if (!ordered) return starts.some((_, i) => inside(at, i));
    const count = before(at);
    return count > 0 && inside(at, count - 1);
  };
  const stored = (at: number) => {
    if (!ordered) {
      let shift = 0;
      for (let i = 0; i < starts.length && starts[i] < at; i++) {
        if (at < ends[i]) return starts[i] - shift;
        shift += ends[i] - starts[i];
      }
      return at - shift;
    }
    const count = before(at);
    if (count > 0 && at < ends[count - 1]) return starts[count - 1] - prefix[count - 1];
    return at - prefix[count];
  };
  const result: ReaderAnchorSpan[] = [];
  for (const span of spans) {
    if (!Number.isSafeInteger(span.start) || span.start < 0) continue;
    if (span.end == null) {
      if (!inBody(span.start)) result.push({ ...span, start: stored(span.start) });
      continue;
    }
    if (!Number.isSafeInteger(span.end) || span.end <= span.start) continue;
    const start = stored(span.start);
    const end = stored(span.end);
    if (end > start) result.push({ ...span, start, end });
  }
  return result;
}
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/gu, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character] ?? character);
}

function stableAnchorStyleIndex(title: string): number {
  let hash = 0x811c9dc5;
  for (const rune of title) {
    hash = Math.imul(hash ^ (rune.codePointAt(0) ?? 0), 0x01000193) >>> 0;
  }
  return hash % 14;
}

const anchorVariants = [
  { bold: true, italic: false, rashi: false, open: '(', close: ')' },
  { bold: false, italic: true, rashi: false, open: '(', close: ')' },
  { bold: true, italic: true, rashi: false, open: '(', close: ')' },
  { bold: false, italic: false, rashi: true, open: '(', close: ')' },
  { bold: true, italic: false, rashi: true, open: '(', close: ')' },
  { bold: true, italic: false, rashi: false, open: '/', close: '/' },
  { bold: true, italic: false, rashi: false, open: '[', close: ']' },
  { bold: false, italic: true, rashi: false, open: '[', close: ']' },
  { bold: true, italic: true, rashi: false, open: '[', close: ']' },
  { bold: false, italic: false, rashi: true, open: '[', close: ']' },
  { bold: true, italic: false, rashi: false, open: '{', close: '}' },
  { bold: false, italic: true, rashi: false, open: '{', close: '}' },
  { bold: true, italic: true, rashi: false, open: '{', close: '}' },
  { bold: false, italic: false, rashi: true, open: '{', close: '}' },
] as const;

function markerLetter(link: ReaderAnchorLink, span: ReaderAnchorSpan): string | null {
  const stored = (span.label ?? link.anchorLabel ?? '').trim();
  if (stored) return stored.replaceAll('♦', '◆');
  const tail = (link.targetReference ?? '').split(',').at(-1)?.trim() ?? '';
  return /^[\u05d0-\u05ea]{1,4}$/u.test(tail.replace(/["׳״]/gu, '')) ? tail : null;
}

export function visibleOffsetToRawIndex(html: string, offset: number): number {
  let visible = 0;
  for (let i = 0; i < html.length;) {
    if (html[i] === '<') {
      const end = html.indexOf('>', i + 1);
      if (end >= 0) { i = end + 1; continue; }
    }
    if (html[i] === '&') {
      const entity = /^&(?:#\d+|#x[\da-f]+|[a-z][\da-z]+);/iu.exec(html.slice(i));
      if (entity) {
        if (visible === offset) return i;
        visible++;
        i += entity[0].length;
        continue;
      }
    }
    if (visible === offset) return i;
    visible++;
    i++;
  }
  return html.length;
}

function tagInfo(tag: string): { name: string; closing: boolean; selfClosing: boolean; footnoteMarker: boolean } | null {
  const match = /^<\s*(\/)?\s*([a-z0-9]+)([^>]*)>$/iu.exec(tag);
  if (!match) return null;
  return {
    name: match[2].toLowerCase(),
    closing: Boolean(match[1]),
    selfClosing: /\/\s*>$/u.test(tag) || /^(?:br|hr|img|input|meta|link)$/iu.test(match[2]),
    footnoteMarker: match[2].toLowerCase() === 'sup' && /\bclass\s*=\s*["'][^"']*\bfootnote-marker\b/iu.test(match[3]),
  };
}

function countOpenTagsBefore(html: string, at: number, wanted: string): number {
  let depth = 0;
  const tags = html.slice(0, at).match(/<[^>]*>/gu) ?? [];
  for (const tag of tags) {
    const info = tagInfo(tag);
    if (!info || info.name !== wanted || info.selfClosing) continue;
    depth += info.closing ? -1 : 1;
    depth = Math.max(0, depth);
  }
  return depth;
}

function countOpenFootnoteMarkersBefore(html: string, at: number): number {
  let depth = 0;
  const tags = html.slice(0, at).match(/<[^>]*>/gu) ?? [];
  for (const tag of tags) {
    const info = tagInfo(tag);
    if (!info || info.name !== 'sup' || info.selfClosing) continue;
    if (info.closing) depth = Math.max(0, depth - 1);
    else if (info.footnoteMarker) depth++;
  }
  return depth;
}

function wrapVisibleRange(html: string, start: number, end: number, href: string, title: string): string {
  const rawStart = visibleOffsetToRawIndex(html, start);
  const rawEnd = visibleOffsetToRawIndex(html, end);
  if (rawStart >= rawEnd) return html;
  let output = '';
  let generatedOpen = false;
  let anchorDepth = countOpenTagsBefore(html, rawStart, 'a');
  let footnoteDepth = countOpenFootnoteMarkersBefore(html, rawStart);
  const open = `<a class="reader-anchor-range link-anchor-range" href="${escapeHtml(href)}" title="${escapeHtml(title)}" style="color:var(--c-primary);text-decoration:none;cursor:pointer">`;
  const close = '</a>';
  const closeGenerated = () => {
    if (generatedOpen) { output += close; generatedOpen = false; }
  };
  for (let i = rawStart; i < rawEnd;) {
    if (html[i] === '<') {
      const tagEnd = html.indexOf('>', i + 1);
      if (tagEnd >= 0 && tagEnd < rawEnd) {
        const tag = html.slice(i, tagEnd + 1);
        const info = tagInfo(tag);
        closeGenerated();
        output += tag;
        if (info && !info.selfClosing) {
          if (info.name === 'a') anchorDepth = Math.max(0, anchorDepth + (info.closing ? -1 : 1));
          if (info.name === 'sup') {
            if (info.closing) footnoteDepth = Math.max(0, footnoteDepth - 1);
            else if (info.footnoteMarker) footnoteDepth++;
          }
        }
        i = tagEnd + 1;
        continue;
      }
    }
    if (anchorDepth === 0 && footnoteDepth === 0) {
      if (!generatedOpen) { output += open; generatedOpen = true; }
    } else {
      closeGenerated();
    }
    const nextTag = html.indexOf('<', i + 1);
    const nextEntity = html.indexOf('&', i + 1);
    let next = rawEnd;
    if (nextTag >= 0 && nextTag < next) next = nextTag;
    if (nextEntity >= 0 && nextEntity < next) next = nextEntity;
    if (next <= i) next = i + 1;
    output += html.slice(i, next);
    i = next;
  }
  closeGenerated();
  return html.slice(0, rawStart) + output + html.slice(rawEnd);
}

function injectPoint(html: string, offset: number, markup: string): string {
  let visible = 0;
  let anchorDepth = 0;
  let footnoteDepth = 0;
  for (let i = 0; i < html.length;) {
    if (html[i] === '<') {
      const end = html.indexOf('>', i + 1);
      if (end < 0) break;
      const tag = html.slice(i, end + 1);
      const info = tagInfo(tag);
      if (info && !info.closing && !info.selfClosing && visible === offset && anchorDepth === 0 && footnoteDepth === 0) {
        return html.slice(0, i) + markup + html.slice(i);
      }
      if (info && !info.selfClosing) {
        if (info.name === 'a') anchorDepth = Math.max(0, anchorDepth + (info.closing ? -1 : 1));
        if (info.name === 'sup') {
          if (info.closing) footnoteDepth = Math.max(0, footnoteDepth - 1);
          else if (info.footnoteMarker) footnoteDepth++;
        }
      }
      i = end + 1;
      if (info?.closing && visible === offset && anchorDepth === 0 && footnoteDepth === 0) {
        return html.slice(0, i) + markup + html.slice(i);
      }
      continue;
    }
    if (visible === offset && anchorDepth === 0 && footnoteDepth === 0) {
      return html.slice(0, i) + markup + html.slice(i);
    }
    if (html[i] === '&') {
      const entity = /^&(?:#\d+|#x[\da-f]+|[a-z][\da-z]+);/iu.exec(html.slice(i));
      if (entity) i += entity[0].length;
      else i++;
    } else {
      i++;
    }
    visible++;
  }
  return visible <= offset && anchorDepth === 0 && footnoteDepth === 0 ? html + markup : html;
}

export function decorateReaderLineWithAnchors(
  html: string,
  zeroBasedLine: number,
  allAnchors: readonly ReaderAnchorLink[],
  notes: readonly ReaderAnchorNote[] = [],
  noteIndex?: number,
): string {
  const lineNumber = zeroBasedLine + 1;
  const links = allAnchors.filter((link) => link.lineIndex === lineNumber);
  if (!links.length || !html) return html;
  const heading = /^\s*<h[1-6]\b/iu.test(html);
  const pointGroups = new Map<number, Array<{ order: number; markup: string }>>();
  const ranges: Array<{ start: number; end: number; href: string; title: string }> = [];

  links.forEach((link, linkIndex) => {
    if (heading && link.connectionType.trim().toUpperCase().replace(/[\s-]+/gu, '_') === 'LINKER') return;
    const sourceSpans = link.anchorSpans?.length
      ? link.anchorSpans
      : [{ start: link.anchorStart, end: link.anchorEnd, label: link.anchorLabel }];
    const spans = projectReaderAnchorSpans(sourceSpans, notes, noteIndex);
    for (const span of spans) {
      if (!Number.isSafeInteger(span.start) || span.start < 0) continue;
      const hrefBase = `otzaria://anchor?ref=${zeroBasedLine}_${linkIndex}`;
      if (span.end != null && span.end > span.start) {
        ranges.push({ start: span.start, end: span.end, href: `${hrefBase}&range=1`, title: link.targetBookTitle });
        continue;
      }
      const letter = markerLetter(link, span);
      if (!letter) continue;
      const styleIndex = stableAnchorStyleIndex(link.targetBookTitle);
      const variant = anchorVariants[styleIndex];
      const style = [
        'font-size:0.7em', 'vertical-align:super', 'line-height:0', 'color:inherit', 'cursor:pointer', 'text-decoration:none',
        ...(variant.bold ? ['font-weight:700'] : []),
        ...(variant.italic ? ['font-style:italic'] : []),
        ...(variant.rashi ? ["font-family:'NotoRashiHebrew',serif"] : []),
      ].join(';');
      const markup = `<a class="reader-anchor link-anchor link-anchor-${styleIndex}" href="${escapeHtml(hrefBase)}" title="${escapeHtml(link.targetBookTitle)}" aria-label="קישור ל${escapeHtml(link.targetBookTitle)}" style="${style}">${variant.open}${escapeHtml(letter)}${variant.close}</a>`;
      const group = pointGroups.get(span.start) ?? [];
      group.push({ order: linkIndex, markup });
      pointGroups.set(span.start, group);
    }
  });

  let result = html;
  const accepted: typeof ranges = [];
  for (const range of [...ranges].sort((a, b) => a.start - b.start || a.end - b.end)) {
    if (accepted.length && range.start < accepted[accepted.length - 1].end) continue;
    accepted.push(range);
  }
  const pointOffsets = [...pointGroups.keys()];
  const rangeSegments = accepted.flatMap((range) => {
    const breaks = [range.start, ...pointOffsets.filter((offset) => offset > range.start && offset < range.end).sort((a, b) => a - b), range.end];
    return breaks.slice(0, -1).map((start, index) => ({ ...range, start, end: breaks[index + 1] }));
  });
  for (const range of rangeSegments.sort((a, b) => b.start - a.start || b.end - a.end)) {
    result = wrapVisibleRange(result, range.start, range.end, range.href, range.title);
  }
  for (const [offset, group] of [...pointGroups.entries()].sort((a, b) => b[0] - a[0])) {
    const markup = group.sort((a, b) => a.order - b.order).map((item) => item.markup).join('');
    result = injectPoint(result, offset, markup);
  }
  return result;
}