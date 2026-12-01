import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveLibraryChromeLayout } from '../../src/utils/libraryChromeLayout';

test('compact phone library chrome keeps toolbar and content offsets aligned', () => {
  const layout = resolveLibraryChromeLayout({
    topBarHeight: 44,
    fieldHeight: 36,
    showSecondaryRow: true,
    showBreadcrumbs: true,
  });
  assert.equal(layout.topBarHeight, 44);
  assert.equal(layout.fieldHeight, 36);
  assert.equal(layout.secondaryRowHeight, 52);
  assert.equal(layout.breadcrumbHeight, 40);
  assert.equal(layout.bodyPaddingTop, 136);
});

test('regular desktop library chrome uses regular toolbar dimensions', () => {
  const layout = resolveLibraryChromeLayout({
    topBarHeight: 56,
    fieldHeight: 48,
    showSecondaryRow: true,
    showBreadcrumbs: true,
  });
  assert.equal(layout.bodyPaddingTop, 148);
});

test('collapsed secondary row is removed from the content offset', () => {
  const layout = resolveLibraryChromeLayout({
    topBarHeight: 44,
    fieldHeight: 36,
    showSecondaryRow: false,
    showBreadcrumbs: true,
  });
  assert.equal(layout.bodyPaddingTop, 84);
});

test('root library without secondary row or breadcrumbs starts below the toolbar only', () => {
  const layout = resolveLibraryChromeLayout({
    topBarHeight: 56,
    fieldHeight: 48,
    showSecondaryRow: false,
    showBreadcrumbs: false,
  });
  assert.equal(layout.bodyPaddingTop, 56);
});
