import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCommentaryLinkMenuExtras,
  type CommentaryLinkMenuExtrasRow,
} from '../../src/utils/commentaryLinkExtras';

const fullRow = (): CommentaryLinkMenuExtrasRow => ({
  anchorStart: 3,
  anchorEnd: 9,
  anchorLabel: 'אמר ר״י',
  anchorSpans: [{ start: 3, end: 9, label: 'אמר ר״י' }],
  linkedAnchorStart: 2,
  linkedAnchorEnd: 7,
  declaredBase: true,
  rangeEndHeRef: 'רש״י על בראשית, פרק א, ב,',
  rangeEndLineIndex: 2,
});

test('buildCommentaryLinkMenuExtras maps every enriched field to its CommentaryLink name', () => {
  const extras = buildCommentaryLinkMenuExtras(fullRow());
  assert.deepEqual(extras, {
    anchorStart: 3,
    anchorEnd: 9,
    anchorLabel: 'אמר ר״י',
    anchorSpans: [{ start: 3, end: 9, label: 'אמר ר״י' }],
    linkedAnchorStart: 2,
    linkedAnchorEnd: 7,
    declaredBase: true,
    heRefEnd: 'רש״י על בראשית, פרק א, ב,',
    lineEnd: 2,
  });
});

test('buildCommentaryLinkMenuExtras returns exactly {} for a bare row (db without extras tables)', () => {
  assert.deepEqual(buildCommentaryLinkMenuExtras({}), {});
  assert.deepEqual(buildCommentaryLinkMenuExtras({ anchorSpans: [] }), {});
});

test('buildCommentaryLinkMenuExtras keeps zero and false values (!= null semantics)', () => {
  const extras = buildCommentaryLinkMenuExtras({
    anchorStart: 0,
    anchorEnd: 0,
    linkedAnchorStart: 0,
    linkedAnchorEnd: 0,
    declaredBase: false,
    rangeEndLineIndex: 0,
  });
  assert.deepEqual(extras, {
    anchorStart: 0,
    anchorEnd: 0,
    linkedAnchorStart: 0,
    linkedAnchorEnd: 0,
    declaredBase: false,
    lineEnd: 0,
  });
});

test('buildCommentaryLinkMenuExtras omits empty strings and keeps only present fields', () => {
  const extras = buildCommentaryLinkMenuExtras({
    anchorLabel: '',
    rangeEndHeRef: '',
    anchorStart: 5,
  });
  assert.deepEqual(extras, { anchorStart: 5 });
});

test('buildCommentaryLinkMenuExtras passes anchorSpans through when non-empty', () => {
  const spans = [{ start: 1 }, { start: 4, end: 6, label: 'כך' }];
  const extras = buildCommentaryLinkMenuExtras({ anchorSpans: spans });
  assert.deepEqual(extras.anchorSpans, spans);
});
