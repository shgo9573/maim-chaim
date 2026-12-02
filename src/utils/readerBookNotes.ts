import type { ContentLineNote } from '../types';
import { stripTags } from './text';
import { parseReaderBookNoteHref } from './readerLinks';

const FOOTNOTE_BODY = /<i\b[^>]*\bclass\s*=\s*["'][^"']*\bfootnote\b[^"']*["'][^>]*>([\s\S]*?)<\/i>/giu;
const FOOTNOTE_MARKER = /<sup\b[^>]*\bfootnote-marker\b[^>]*>[\s\S]*?<\/sup>/giu;
const FOOTNOTE_BODY_START = /\s*<i\b[^>]*\bclass\s*=\s*["'][^"']*\bfootnote\b/iu;
const SUP_CLOSE = '</sup>';

interface HtmlReplacement {
  start: number;
  end: number;
  value: string;
}

function inlineFootnoteMatches(html: string): RegExpMatchArray[] {
  const supRanges = [...html.matchAll(/<sup\b[^>]*>[\s\S]*?<\/sup>/giu)]
    .map((match) => ({ start: match.index ?? 0, end: (match.index ?? 0) + match[0].length }));
  return [...html.matchAll(FOOTNOTE_BODY)].filter((match) => {
    const start = match.index ?? 0;
    return !supRanges.some((range) => start >= range.start && start < range.end);
  });
}

/** Inline note bodies in their source order, before database-backed notes. */
export function extractReaderInlineBookNotes(html: string): string[] {
  return inlineFootnoteMatches(html).map((match) => match[1] ?? '');
}

function isInsideAnchor(html: string, position: number): boolean {
  const prefix = html.slice(0, position);
  const opens = [...prefix.matchAll(/<a\b[^>]*>/giu)].length;
  const closes = [...prefix.matchAll(/<\/a\s*>/giu)].length;
  return opens > closes;
}

function markerReplacements(
  html: string,
  lineIndex: number,
  noteIndexes: readonly number[],
  startNoteIndex: number,
): HtmlReplacement[] {
  const markers = [...html.matchAll(FOOTNOTE_MARKER)].filter((match) => {
    const end = (match.index ?? 0) + match[0].length;
    return !FOOTNOTE_BODY_START.test(html.slice(end)) && !isInsideAnchor(html, match.index ?? 0);
  });
  // Never attach a marker to a different note if the DB marker count is inconsistent.
  if (markers.length !== noteIndexes.length) return [];

  return markers.map((match, markerIndex) => {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    const note = startNoteIndex + noteIndexes[markerIndex];
    return {
      start,
      end,
      value: '<a class="book-note-marker" href="otzaria://book-note?line=' +
        lineIndex + '&note=' + note + '">' + match[0] + '</a>',
    };
  });
}

/**
 * Adds native book-note preview links without changing visible marker text.
 * lineIndex and the note query parameter follow Otzaria's zero-based convention.
 */
export function decorateReaderLineWithBookNoteLinks(
  html: string,
  lineIndex: number,
  notes: readonly ContentLineNote[] = [],
): string {
  if (!html.includes('footnote')) return html;

  const replacements: HtmlReplacement[] = [];
  const inlineBodies = inlineFootnoteMatches(html);
  let noteIndex = 0;

  for (const body of inlineBodies) {
    const bodyStart = body.index ?? 0;
    const closeIndex = html.lastIndexOf(SUP_CLOSE, bodyStart);
    if (closeIndex < 0 || html.slice(closeIndex + SUP_CLOSE.length, bodyStart).trim()) {
      noteIndex++;
      continue;
    }
    const openIndex = html.lastIndexOf('<sup', closeIndex);
    const contentStart = openIndex < 0 ? -1 : html.indexOf('>', openIndex) + 1;
    if (openIndex < 0 || contentStart <= openIndex || isInsideAnchor(html, openIndex)) {
      noteIndex++;
      continue;
    }
    const end = closeIndex + SUP_CLOSE.length;
    replacements.push({
      start: openIndex,
      end,
      value: '<a class="book-note-marker" href="otzaria://book-note?line=' +
        lineIndex + '&note=' + noteIndex + '">' + html.slice(openIndex, end) + '</a>',
    });
    noteIndex++;
  }

  const anchoredNoteIndexes = notes
    .map((note, index) => note.hasMarker ? index : -1)
    .filter((index) => index >= 0);
  replacements.push(...markerReplacements(html, lineIndex, anchoredNoteIndexes, noteIndex));

  if (!replacements.length) return html;
  replacements.sort((a, b) => a.start - b.start);

  const output: string[] = [];
  let writtenUntil = 0;
  for (const replacement of replacements) {
    if (replacement.start < writtenUntil) continue;
    output.push(html.slice(writtenUntil, replacement.start), replacement.value);
    writtenUntil = replacement.end;
  }
  output.push(html.slice(writtenUntil));
  return output.join('');
}

/** Resolves one native book-note preview from the loaded source line. */
export function resolveReaderBookNotePreview(
  href: string,
  lineIndex: number,
  html: string,
  notes: readonly ContentLineNote[] = [],
): string | null {
  const target = parseReaderBookNoteHref(href);
  if (!target || target.line !== lineIndex) return null;
  const allNotes = [
    ...extractReaderInlineBookNotes(html),
    ...notes.map((note) => note.body),
  ];
  if (target.note < 0 || target.note >= allNotes.length) return null;
  const body = allNotes[target.note];
  return typeof body === 'string' && stripTags(body).trim() ? body : null;
}

/**
 * Resolves a book-note URL to its zero-based position in the line_note list.
 * Inline HTML footnotes precede database-backed notes in Otzaria's URL index.
 */
export function resolveReaderBookNoteDatabaseIndex(
  href: string,
  lineIndex: number,
  lineHtml: string,
  notes: readonly ContentLineNote[] = [],
): number | null {
  const target = parseReaderBookNoteHref(href);
  if (!target || target.line !== lineIndex) return null;
  const databaseIndex = target.note - extractReaderInlineBookNotes(lineHtml).length;
  return Number.isSafeInteger(databaseIndex) && databaseIndex >= 0 && databaseIndex < notes.length
    ? databaseIndex
    : null;
}
