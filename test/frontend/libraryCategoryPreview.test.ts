import assert from 'node:assert/strict';
import test from 'node:test';
import { formatLibraryCategoryCounts, getLibraryCategoryParentPath, pickFirstPreviewBook } from '../../src/utils/libraryCategoryPreview';

test('root category has no parent path', () => {
  assert.equal(getLibraryCategoryParentPath('תנך'), '');
});

// מקור: categoryParentPath ב־lib/library/view/library_browser.dart מחבר את הנתיב
// העליון ב־', ' (למשל 'תנך, ראשונים').
test('nested category displays its ancestors without the current category', () => {
  assert.equal(getLibraryCategoryParentPath('תנך/נביאים/יהושע'), 'תנך, נביאים');
});

test('empty category omits the counts line', () => {
  assert.equal(formatLibraryCategoryCounts(0, 0), null);
});

test('singular category and book counts use Hebrew singular forms', () => {
  assert.equal(formatLibraryCategoryCounts(1, 1), 'תיקייה אחת · ספר אחד');
});

test('plural category and book counts use Hebrew plural forms', () => {
  assert.equal(formatLibraryCategoryCounts(3, 12), '3 תיקיות · 12 ספרים');
});

// מקור: בחירת הספר הראשון מתוצאות החיפוש (SearchBooks) — העדפה לספר טקסט
// על פני PDF, ואחרת הראשון ברשימה.
test('first preview book prefers a text book over a PDF book', () => {
  const books = [{ fileType: 'pdf', id: 1 }, { fileType: 'text', id: 2 }];
  assert.equal(pickFirstPreviewBook(books)?.id, 2);
});

test('first preview book falls back to the first book when all are PDFs', () => {
  const books = [{ fileType: 'pdf', id: 7 }, { fileType: 'pdf', id: 8 }];
  assert.equal(pickFirstPreviewBook(books)?.id, 7);
});

test('first preview book returns null for empty results', () => {
  assert.equal(pickFirstPreviewBook([]), null);
});
