import assert from 'node:assert/strict';
import test from 'node:test';
import type { CommentaryLink } from '../../src/types';
import { buildCommentarySearchMatches, commentarySearchResultId } from '../../src/utils/commentarySearch';
import { normalizeHe } from '../../src/utils/text';

const links: CommentaryLink[] = [
  { sourceBook: 'רש"י', category: 'COMMENTARY', line: 8, text: '<b>בְּרֵאשִׁית</b> ברא אלהים את השמים' },
  { sourceBook: 'תרגום', category: 'TARGUM', line: 9, text: 'בראשית ברא מימרא' },
  { sourceBook: 'מדרש', category: 'MIDRASH', line: 10, text: 'דבר אחר על הפסוק' },
];

test('search strips HTML and Hebrew vowel marks while keeping useful snippets', () => {
  const results = buildCommentarySearchMatches(links, 'בראשית');
  assert.equal(results.length, 2);
  assert.equal(results[0].sourceBook, 'רש"י');
  assert.match(normalizeHe(results[0].snippet), /בראשית/);
});

test('search respects selected commentators, hidden commentators and category filters', () => {
  const results = buildCommentarySearchMatches(links, 'בראשית', {
    allowedCommentators: ['תרגום'],
    hiddenCommentators: new Set(['תרגום']),
  });
  assert.deepEqual(results, []);

  const categoryResults = buildCommentarySearchMatches(links, 'בראשית', {
    allowedCategories: ['TARGUM'],
  });
  assert.deepEqual(categoryResults.map((result) => result.sourceBook), ['תרגום']);
});

test('search respects the active category and does not return empty-query matches', () => {
  assert.deepEqual(
    buildCommentarySearchMatches(links, 'בראשית', { category: 'MIDRASH' }),
    [],
  );
  assert.deepEqual(buildCommentarySearchMatches(links, '   '), []);
});

test('search result identifiers are stable for a link position', () => {
  assert.equal(
    commentarySearchResultId(links[1], 1),
    commentarySearchResultId(links[1], 1),
  );
  assert.notEqual(
    commentarySearchResultId(links[0], 0),
    commentarySearchResultId(links[1], 1),
  );
});
