import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatNativeTag, isSingleEmoji, originalTitle, reconcileTitle } from '../lib/titles.ts';

const prefix = (name: string) => formatNativeTag({ name, emoji: '' });

test('keeps original text, adds several prefixes and updates them without stacking', () => {
  const first = reconcileTitle('Google Fonts', undefined, [prefix('字体'), prefix('工具')]);
  assert.equal(first.title, '🔹字体🔹 🔹工具🔹 Google Fonts');
  const renamed = reconcileTitle(first.title, first.complete, [prefix('类型设计')]);
  assert.equal(renamed.title, '🔹类型设计🔹 Google Fonts');
  assert.equal(reconcileTitle(renamed.title, renamed.complete, []).title, 'Google Fonts');
});

test('keeps both native values recoverable when the worker stops during an update', () => {
  const first = reconcileTitle('Google Fonts', undefined, [prefix('字体')]);
  const renamed = reconcileTitle(first.title, first.complete, [prefix('类型设计')]);
  for (const current of [first.title, renamed.title]) {
    assert.equal(originalTitle(current, renamed.intent), 'Google Fonts');
    assert.equal(reconcileTitle(current, renamed.intent, [prefix('类型设计')]).title, renamed.title);
    assert.equal(reconcileTitle(current, renamed.intent, []).title, 'Google Fonts');
  }
});

test('restores the latest manual title, including an edit after a kept prefix', () => {
  const first = reconcileTitle('Google Fonts', undefined, [prefix('字体')]);
  for (const current of ['字体清单', '🔹字体🔹 字体清单']) {
    const revised = reconcileTitle(current, first.complete, [prefix('字体')]);
    assert.equal(revised.title, '🔹字体🔹 字体清单');
    assert.equal(reconcileTitle(revised.title, revised.complete, []).title, '字体清单');
  }
});

test('restores empty and bracketed native titles literally', () => {
  for (const original of ['', '[历史标签] Fonts', '[字体] Fonts']) {
    const tagged = reconcileTitle(original, undefined, [prefix('字体')]);
    const restoration = reconcileTitle(tagged.title, tagged.complete, []);
    assert.equal(restoration.title, original);
    assert.equal(reconcileTitle(original, restoration.intent, []).intent, undefined);
  }
});

test('replaces a previously applied bracketed prefix and keeps the original title recoverable', () => {
  const legacy = { original: '示例书签', applied: '[设计资源] 示例书签' };
  const tag = formatNativeTag({ name: '设计资源', emoji: '🎨', suffixEmoji: '✨' });
  const updated = reconcileTitle(legacy.applied, legacy, [tag]);
  assert.equal(updated.title, '🎨设计资源✨ 示例书签');
  assert.equal(reconcileTitle(updated.title, updated.complete, []).title, legacy.original);
});

test('uses a legacy leading emoji and defaults the unset side', () => {
  assert.equal(formatNativeTag({ name: '前端', emoji: '🧩' }), '🧩前端🔹');
  assert.equal(formatNativeTag({ name: '前端', emoji: '旧文本', suffixEmoji: '⭐' }), '🔹前端⭐');
});

test('accepts one composed emoji per side', () => {
  for (const value of ['🏷️', '👩🏽‍💻', '🇯🇵', '1️⃣']) assert.equal(isSingleEmoji(value), true);
  for (const value of ['🎨✨', 'A', '1', '🎨标签', '']) assert.equal(isSingleEmoji(value), false);
});
