import assert from 'node:assert/strict';
import test from 'node:test';
import type { CommentaryLink, LinksResponse } from '../../src/types';
import {
  composeSuperCommentaryGroups,
  composeSuperCommentaryLinks,
  dedupeSuperCommentaryLinks,
  isComposedSuperCommentaryLink,
  parentLinesForCommentary,
  partitionSuperRequestOutcomes,
  superCommentatorParentsFromLinks,
  superCommentatorTitlesFromParentResponses,
} from '../../src/utils/superCommentaryLinks';

const mainLink = (
  sourceBook: string,
  line: number,
  category = 'COMMENTARY',
  text = 'טקסט פירוש',
  targetBookId?: number,
): CommentaryLink => ({
  ...(targetBookId == null ? {} : { targetBookId }),
  sourceBook,
  line,
  category,
  text,
  dibburHamatchil: 'ברכות ב ע״א',
  isLineMatch: true,
});

const parentResponse = (
  line: number,
  links: CommentaryLink[],
): LinksResponse => ({
  id: 'parent',
  line,
  links,
  allLinks: links,
  availableCommentators: Array.from(new Set(links.map((l) => l.sourceBook))),
});

test('parentLinesForCommentary collects distinct ascending lines of dependent links only', () => {
  const links = [
    mainLink('רש״י', 5),
    mainLink('רש״י', 5),
    mainLink('רש״י', 2),
    mainLink('רש״י', 7, 'SOURCE'),
    mainLink('תוספות', 9),
    mainLink('עיון', 3, 'REFERENCE'),
  ];
  assert.deepEqual(parentLinesForCommentary(links, 'רש״י'), [2, 5]);
  assert.deepEqual(parentLinesForCommentary(links, 'תוספות'), [9]);
  assert.deepEqual(parentLinesForCommentary(links, 'לא קיים'), []);
});

test('superCommentatorTitlesFromParentResponses excludes main book, parent and direct commentators', () => {
  const responses = [
    parentResponse(5, [
      mainLink('שער הציון', 12, 'SUPER_COMMENTARY'),
      mainLink('בראשית', 4, 'COMMENTARY'),
      mainLink('רש״י', 8, 'COMMENTARY'),
      mainLink('תוספות', 6, 'COMMENTARY'),
      mainLink('מקור חיצוני', 2, 'SOURCE'),
      mainLink('מראה מקום', 3, 'REFERENCE'),
      mainLink('מפרש חדש', 1),
    ]),
    parentResponse(7, [
      mainLink('שער הציון', 15, 'SUPER_COMMENTARY'),
      mainLink('מפרש חדש', 2),
    ]),
  ];
  const titles = superCommentatorTitlesFromParentResponses(
    responses,
    'בראשית',
    'רש״י',
    ['תוספות'],
  );
  assert.deepEqual(titles, ['מפרש חדש', 'שער הציון']);
});

test('superCommentatorTitlesFromParentResponses trims whitespace and sorts in Hebrew', () => {
  const responses = [
    parentResponse(1, [
      mainLink('  בעל הטורים ', 3, 'SUPER_COMMENTARY'),
      mainLink('אבן עזרא', 4, 'SUPER_COMMENTARY'),
    ]),
  ];
  const titles = superCommentatorTitlesFromParentResponses(responses, 'בראשית', 'רש״י', []);
  assert.deepEqual(titles, ['אבן עזרא', 'בעל הטורים']);
});

test('composeSuperCommentaryLinks composes main→super through parent lines', () => {
  const mainLinks = [
    mainLink('רש״י', 5, 'COMMENTARY', 'רש״י על השורה', 101),
    mainLink('רש״י', 7, 'COMMENTARY', 'רש״י נוסף', 101),
    mainLink('תוספות', 9, 'COMMENTARY', 'תוספות', 102),
  ];
  const responses = [
    parentResponse(5, [
      mainLink('שער הציון', 12, 'SUPER_COMMENTARY', 'שער הציון על רש״י ה', 201),
      mainLink('שער הציון', 13, 'SUPER_COMMENTARY', 'שער הציון על רש״י ו', 201),
      mainLink('בראשית', 4, 'COMMENTARY', 'קישור חוזר לראשי'),
      mainLink('מקור', 1, 'SOURCE'),
    ]),
    parentResponse(7, [
      mainLink('שער הציון', 20, 'SUPER_COMMENTARY', 'שער הציון על רש״י י', 201),
    ]),
    // תשובה לשורת מפרש שאינה מכוונת מהראשי — חייבת להתעלם.
    parentResponse(50, [
      mainLink('שער הציון', 99, 'SUPER_COMMENTARY', 'שורה לא רלוונטית', 201),
    ]),
  ];
  const composed = composeSuperCommentaryLinks({
    mainLine: 10,
    mainLinks,
    parentResponses: responses,
    parentTitle: 'רש״י',
    superTitle: 'שער הציון',
  });
  assert.equal(composed.length, 3);
  assert.deepEqual(composed.map((link) => link.line), [12, 13, 20]);
  assert.deepEqual(composed.map((link) => link.parentLine), [5, 5, 7]);
  assert.ok(composed.every((link) => link.mainLine === 10));
  assert.ok(composed.every((link) => link.parentBook === 'רש״י'));
  assert.ok(composed.every((link) => link.composed === true));
  assert.equal(composed[0].text, 'שער הציון על רש״י ה');
  assert.equal(composed[0].targetBookId, 201);
  assert.equal(composed[0].dibburHamatchil, 'ברכות ב ע״א');
});

test('composeSuperCommentaryLinks deduplicates by super line and keeps first parent path', () => {
  const mainLinks = [
    mainLink('רש״י', 5),
    mainLink('רש״י', 7),
  ];
  const responses = [
    parentResponse(5, [
      mainLink('שער הציון', 12, 'SUPER_COMMENTARY', 'ראשון', 201),
    ]),
    parentResponse(7, [
      mainLink('שער הציון', 12, 'SUPER_COMMENTARY', 'שני', 201),
    ]),
  ];
  const composed = composeSuperCommentaryLinks({
    mainLine: 3,
    mainLinks,
    parentResponses: responses,
    parentTitle: 'רש״י',
    superTitle: 'שער הציון',
  });
  assert.equal(composed.length, 1);
  assert.equal(composed[0].text, 'ראשון');
  assert.equal(composed[0].parentLine, 5);
});

test('composeSuperCommentaryLinks ignores non-dependent links to the super title', () => {
  const mainLinks = [mainLink('רש״י', 5)];
  const responses = [
    parentResponse(5, [
      mainLink('שער הציון', 12, 'REFERENCE', 'הפניה'),
      mainLink('שער הציון', 13, 'SOURCE', 'מקור'),
    ]),
  ];
  const composed = composeSuperCommentaryLinks({
    mainLine: 1,
    mainLinks,
    parentResponses: responses,
    parentTitle: 'רש״י',
    superTitle: 'שער הציון',
  });
  assert.deepEqual(composed, []);
});

test('composeSuperCommentaryGroups groups by super title across parents and skips empties', () => {
  const mainLinks = [
    mainLink('רש״י', 5),
    mainLink('תוספות', 9),
  ];
  const responsesByParent = new Map<string, LinksResponse[]>([
    ['רש״י', [parentResponse(5, [
      mainLink('שער הציון', 12, 'SUPER_COMMENTARY', 'על רש״י', 201),
    ])]],
    ['תוספות', [parentResponse(9, [
      mainLink('שער הציון', 30, 'SUPER_COMMENTARY', 'על תוספות', 201),
      mainLink('מפרש נדיר', 2, 'SUPER_COMMENTARY', 'על תוספות בלבד', 202),
      mainLink('מקור', 1, 'SOURCE'),
    ])]],
  ]);
  const groups = composeSuperCommentaryGroups({
    mainLine: 10,
    mainLinks,
    responsesByParent,
    mainBookTitle: 'בראשית',
    directCommentators: ['רש״י', 'תוספות'],
  });
  assert.deepEqual(groups.map((group) => group.sourceBook), ['שער הציון', 'מפרש נדיר']);
  const shaar = groups.find((group) => group.sourceBook === 'שער הציון');
  assert.ok(shaar);
  assert.deepEqual(shaar.links.map((link) => [link.parentBook, link.line]), [
    ['רש״י', 12],
    ['תוספות', 30],
  ]);
});

test('composeSuperCommentaryGroups does not treat the main book or its commentators as super', () => {
  const mainLinks = [mainLink('רש״י', 5)];
  const responsesByParent = new Map<string, LinksResponse[]>([
    ['רש״י', [parentResponse(5, [
      mainLink('בראשית', 4, 'COMMENTARY', 'חוזר לראשי'),
      mainLink('תוספות', 6, 'COMMENTARY', 'אח פרשני'),
    ])]],
  ]);
  const groups = composeSuperCommentaryGroups({
    mainLine: 10,
    mainLinks,
    responsesByParent,
    mainBookTitle: 'בראשית',
    directCommentators: ['רש״י', 'תוספות'],
  });
  assert.deepEqual(groups, []);
});

test('dedupeSuperCommentaryLinks drops composed entries already present directly', () => {
  const composed = [
    {
      composed: true as const,
      sourceBook: 'שער הציון',
      line: 12,
      category: 'SUPER_COMMENTARY',
      text: 'מהורכב',
      mainLine: 10,
      parentBook: 'רש״י',
      parentLine: 5,
    },
    {
      composed: true as const,
      sourceBook: 'שער הציון',
      line: 13,
      category: 'SUPER_COMMENTARY',
      text: 'מהורכב שני',
      mainLine: 10,
      parentBook: 'רש״י',
      parentLine: 5,
    },
  ];
  const direct = [mainLink('שער הציון', 12, 'SUPER_COMMENTARY', 'ישיר', 201)];
  const result = dedupeSuperCommentaryLinks(composed, direct);
  assert.equal(result.length, 1);
  assert.equal(result[0].line, 13);
});

test('isComposedSuperCommentaryLink distinguishes composed from direct links', () => {
  const direct = mainLink('שער הציון', 12, 'SUPER_COMMENTARY');
  assert.equal(isComposedSuperCommentaryLink(direct), false);
  assert.equal(
    isComposedSuperCommentaryLink({
      ...direct,
      composed: true,
      mainLine: 10,
      parentBook: 'רש״י',
      parentLine: 5,
    }),
    true,
  );
});

test('superCommentatorParentsFromLinks associates each super title with its first parent', () => {
  const composedLink = (
    sourceBook: string,
    line: number,
    parentBook: string,
    parentLine: number,
  ) => ({
    ...mainLink(sourceBook, line, 'SUPER_COMMENTARY'),
    composed: true as const,
    mainLine: 10,
    parentBook,
    parentLine,
  });

  assert.deepEqual(
    superCommentatorParentsFromLinks([
      composedLink('שער הציון', 12, 'רש״י', 5),
      composedLink('שער הציון', 13, 'רש״י', 5),
      composedLink('שער הציון', 20, 'תוספות', 9),
      composedLink('מהדורא תנינא', 14, 'תוספות', 9),
      composedLink('מהדורא תנינא', 15, 'רש״י', 6),
    ]),
    [
      { title: 'שער הציון', parent: 'רש״י' },
      { title: 'מהדורא תנינא', parent: 'תוספות' },
    ],
  );
  assert.deepEqual(superCommentatorParentsFromLinks([]), []);
});

test('partitionSuperRequestOutcomes keeps fulfilled results in order and counts failures', () => {
  const responseA = parentResponse(5, [mainLink('רש״י', 5)]);
  const responseB = parentResponse(2, [mainLink('רש״י', 2)]);
  const settled: Array<PromiseSettledResult<{ parentTitle: string; response: LinksResponse }>> = [
    { status: 'fulfilled', value: { parentTitle: 'רש״י', response: responseA } },
    { status: 'rejected', reason: new Error('network') },
    { status: 'fulfilled', value: { parentTitle: 'רש״י', response: responseB } },
    { status: 'rejected', reason: new Error('timeout') },
  ];

  const outcomes = partitionSuperRequestOutcomes(settled);
  assert.equal(outcomes.failed, 2);
  assert.equal(outcomes.fulfilled.length, 2);
  assert.deepEqual(outcomes.fulfilled.map((item) => item.response.line), [5, 2]);

  assert.deepEqual(partitionSuperRequestOutcomes([]), { fulfilled: [], failed: 0 });

  const allFailed = partitionSuperRequestOutcomes([
    { status: 'rejected', reason: new Error('boom') },
  ]);
  assert.deepEqual(allFailed, { fulfilled: [], failed: 1 });
});
