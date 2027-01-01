import assert from 'node:assert/strict';
import test from 'node:test';
import type { CommentaryLink, LinksResponse } from '../../src/types';
import { runSuperCommentaryFlow } from '../../src/utils/superCommentaryFlow';

const mainLink = (
  sourceBook: string,
  line: number,
  category = 'COMMENTARY',
  text = 'טקסט פירוש',
): CommentaryLink => ({
  sourceBook,
  line,
  category,
  text,
  dibburHamatchil: 'ברכות ב ע״א',
  isLineMatch: true,
});

const parentResponse = (line: number, links: CommentaryLink[]): LinksResponse => ({
  id: 'parent',
  line,
  links,
  allLinks: links,
  availableCommentators: Array.from(new Set(links.map((l) => l.sourceBook))),
});

const superLink = (sourceBook: string, line: number): CommentaryLink => ({
  sourceBook,
  line,
  category: 'COMMENTARY',
  text: 'ביאור על הפירוש',
  isLineMatch: true,
});

test('זרימת מפרשי-על: הורה מזוהה יחיד — שליפה לכל שורות המפרש והרכבת קישורים', async () => {
  const fetches: Array<[number, number]> = [];
  const result = await runSuperCommentaryFlow({
    mainLine: 5,
    mainBookTitle: 'ברכות',
    mainLinks: [mainLink('רש״י', 5)],
    directCommentators: ['רש״י', 'תוספות'],
    resolveBook: (title) => (title === 'רש״י' ? { id: 77 } : null),
    fetchParentLinks: async (bookId, parentLine) => {
      fetches.push([bookId, parentLine]);
      return parentResponse(parentLine, [superLink('שער הציון', 9)]);
    },
  });
  assert.deepEqual(fetches, [[77, 5]]);
  assert.equal(result.status, 'completed');
  if (result.status !== 'completed') return;
  assert.equal(result.requested, 1);
  assert.equal(result.failed, 0);
  assert.equal(result.composed.length, 1);
  const link = result.composed[0];
  assert.equal(link.composed, true);
  assert.equal(link.sourceBook, 'שער הציון');
  assert.equal(link.line, 9);
  assert.equal(link.mainLine, 5);
  assert.equal(link.parentBook, 'רש״י');
  assert.equal(link.parentLine, 5);
});

test('זרימת מפרשי-על: הורה לא חד-משמעי או חסר בקטלוג מדולג ללא שליחת בקשות', async () => {
  let resolveCalls = 0;
  const result = await runSuperCommentaryFlow({
    mainLine: 3,
    mainBookTitle: 'ברכות',
    mainLinks: [mainLink('מפרש כפול', 3), mainLink('מפרש חסר', 3)],
    directCommentators: [],
    resolveBook: () => {
      resolveCalls += 1;
      return null;
    },
    fetchParentLinks: async () => {
      throw new Error('לא אמורה להישלח בקשה');
    },
  });
  assert.equal(resolveCalls, 2);
  assert.equal(result.status, 'completed');
  if (result.status !== 'completed') return;
  assert.deepEqual(result.composed, []);
  assert.equal(result.failed, 0);
  assert.equal(result.requested, 0);
});

test('זרימת מפרשי-על: כשל חלקי — התשובות שהצליחו נשמרות והכשלים נמנים', async () => {
  const result = await runSuperCommentaryFlow({
    mainLine: 7,
    mainBookTitle: 'ברכות',
    mainLinks: [mainLink('רש״י', 7), mainLink('תוספות', 7)],
    directCommentators: ['רש״י', 'תוספות'],
    resolveBook: (title) => (title === 'רש״י' ? { id: 1 } : title === 'תוספות' ? { id: 2 } : null),
    fetchParentLinks: async (bookId, parentLine) => {
      if (bookId === 2) throw new Error('network');
      return parentResponse(parentLine, [superLink('שער הציון', 11)]);
    },
  });
  assert.equal(result.status, 'completed');
  if (result.status !== 'completed') return;
  assert.equal(result.requested, 2);
  assert.equal(result.failed, 1);
  assert.equal(result.composed.length, 1);
  assert.equal(result.composed[0].parentBook, 'רש״י');
  assert.equal(result.composed[0].sourceBook, 'שער הציון');
});

test('זרימת מפרשי-על: כשל מלא — ללא קישורים מהורכבים והכשלים נמנים', async () => {
  const result = await runSuperCommentaryFlow({
    mainLine: 2,
    mainBookTitle: 'ברכות',
    mainLinks: [mainLink('רש״י', 2)],
    directCommentators: ['רש״י'],
    resolveBook: () => ({ id: 9 }),
    fetchParentLinks: async () => {
      throw new Error('down');
    },
  });
  assert.equal(result.status, 'completed');
  if (result.status !== 'completed') return;
  assert.equal(result.requested, 1);
  assert.equal(result.failed, 1);
  assert.deepEqual(result.composed, []);
});

test('זרימת מפרשי-על: שינוי שורה בזמן בקשות פעילות — התשובה המתיישנת נזנחת', async () => {
  // מדמה ניווט לשורה חדשה בזמן שהבקשות עדיין פעילות: הבקשות נשלחות אבל
  // התוצאה מבוטלת ולא תוחל על השורה החדשה (מקביל ל-cancelled באפקט הרכיב).
  let cancelled = true;
  let fetches = 0;
  const result = await runSuperCommentaryFlow({
    mainLine: 4,
    mainBookTitle: 'ברכות',
    mainLinks: [mainLink('רש״י', 4)],
    directCommentators: ['רש״י'],
    resolveBook: () => ({ id: 5 }),
    fetchParentLinks: async (bookId, parentLine) => {
      fetches += 1;
      return parentResponse(parentLine, [superLink('שער הציון', 6)]);
    },
    isCancelled: () => cancelled,
  });
  assert.equal(fetches, 1);
  assert.equal(result.status, 'cancelled');
  cancelled = false;
});

test('זרימת מפרשי-על: קישורים שאינם תלויי-טקסט אינם יוצרים שרשרת מפרש-על', async () => {
  let fetches = 0;
  const result = await runSuperCommentaryFlow({
    mainLine: 6,
    mainBookTitle: 'ברכות',
    mainLinks: [mainLink('רש״י', 6, 'מקור'), mainLink('תוספות', 6, 'הפניה')],
    directCommentators: [],
    resolveBook: () => ({ id: 3 }),
    fetchParentLinks: async () => {
      fetches += 1;
      return parentResponse(6, []);
    },
  });
  assert.equal(fetches, 0);
  assert.equal(result.status, 'completed');
  if (result.status !== 'completed') return;
  assert.equal(result.requested, 0);
  assert.deepEqual(result.composed, []);
});

test('זרימת מפרשי-על: הספר הראשי והמפרש עצמו אינם נחשבים מפרשי-על', async () => {
  const result = await runSuperCommentaryFlow({
    mainLine: 1,
    mainBookTitle: 'ברכות',
    mainLinks: [mainLink('רש״י', 1)],
    directCommentators: ['רש״י'],
    resolveBook: () => ({ id: 1 }),
    fetchParentLinks: async (bookId, parentLine) => parentResponse(parentLine, [
      superLink('ברכות', 2),
      superLink('רש״י', 3),
      superLink('שער הציון', 4),
    ]),
  });
  assert.equal(result.status, 'completed');
  if (result.status !== 'completed') return;
  assert.deepEqual(result.composed.map((l) => l.sourceBook), ['שער הציון']);
  assert.deepEqual(result.composed.map((l) => l.line), [4]);
});

test('זרימת מפרשי-על: קישור מהורכב שכבר קיים ישירות בשורה הראשית אינו מתווסף', async () => {
  const result = await runSuperCommentaryFlow({
    mainLine: 8,
    mainBookTitle: 'ברכות',
    mainLinks: [
      mainLink('רש״י', 8),
      { sourceBook: 'שער הציון', line: 6, category: 'COMMENTARY', text: 'קישור ישיר', isLineMatch: true },
    ],
    directCommentators: ['רש״י'],
    resolveBook: (title) => (title === 'רש״י' ? { id: 1 } : null),
    fetchParentLinks: async (bookId, parentLine) => parentResponse(parentLine, [
      superLink('שער הציון', 6),
      superLink('שער הציון', 7),
    ]),
  });
  assert.equal(result.status, 'completed');
  if (result.status !== 'completed') return;
  assert.deepEqual(result.composed.map((l) => l.line), [7]);
});

test('זרימת מפרשי-על: טווח יעד של המפרש — שליפה לכל שורות הטווח והרכבה דרך שורת המשך', async () => {
  const fetches: Array<[number, number]> = [];
  const result = await runSuperCommentaryFlow({
    mainLine: 5,
    mainBookTitle: 'ברכות',
    // רש״י מכוון לטווח 5..6 בספר המפרש (lineEnd מתוך link_range).
    mainLinks: [
      { ...mainLink('רש״י', 5), lineEnd: 6, heRefEnd: 'רש״י על ברכות, ב׳, ו' },
    ],
    directCommentators: ['רש״י'],
    resolveBook: (title) => (title === 'רש״י' ? { id: 77 } : null),
    fetchParentLinks: async (bookId, parentLine) => {
      fetches.push([bookId, parentLine]);
      // רק שורת ההמשך 6 נושאת את מפרש-העל.
      return parentResponse(parentLine, parentLine === 6 ? [superLink('שער הציון', 30)] : []);
    },
  });
  assert.deepEqual(fetches, [[77, 5], [77, 6]]);
  assert.equal(result.status, 'completed');
  if (result.status !== 'completed') return;
  assert.equal(result.requested, 2);
  assert.equal(result.composed.length, 1);
  assert.equal(result.composed[0].line, 30);
  assert.equal(result.composed[0].parentLine, 6);
});
