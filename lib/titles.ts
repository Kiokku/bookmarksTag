import type { Tag } from './model';

export const DEFAULT_TAG_EMOJI = '🔹';

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function isSingleEmoji(value: string): boolean {
  return /\p{Extended_Pictographic}|^\p{Regional_Indicator}{2}$|^[#*0-9]\uFE0F?\u20E3$/u.test(value)
    && graphemes.segment(value).containing(0)?.segment === value;
}

export function formatNativeTag({ name, emoji, suffixEmoji }: Pick<Tag, 'name' | 'emoji' | 'suffixEmoji'>): string {
  const before = isSingleEmoji(emoji) ? emoji : DEFAULT_TAG_EMOJI;
  const after = suffixEmoji && isSingleEmoji(suffixEmoji) ? suffixEmoji : DEFAULT_TAG_EMOJI;
  return `${before}${name}${after}`;
}

export interface TitleRecord {
  original: string;
  applied: string;
  // Store both possible native values before changing a bookmark.
  pending?: string;
}

export function originalTitle(current: string, record?: TitleRecord): string {
  if (!record) return current;
  if (current === record.applied || current === record.pending) return record.original;

  // A rename in Chrome can keep the prefix while editing the text after it.
  for (const known of [record.pending, record.applied]) {
    if (!known || known === record.original) continue;
    const suffix = record.original ? ` ${record.original}` : '';
    if (!known.endsWith(suffix)) continue;
    const prefix = suffix ? known.slice(0, -suffix.length) : known;
    if (current === prefix) return '';
    if (current.startsWith(`${prefix} `)) return current.slice(prefix.length + 1);
  }
  return current;
}

export function reconcileTitle(current: string, record: TitleRecord | undefined, prefixes: string[]) {
  const original = originalTitle(current, record);
  const prefix = prefixes.join(' ');
  const title = [prefix, original].filter(Boolean).join(' ');

  return {
    title,
    intent: title === current ? undefined : { original, applied: current, pending: title },
    complete: prefix ? { original, applied: title } : undefined,
  };
}
