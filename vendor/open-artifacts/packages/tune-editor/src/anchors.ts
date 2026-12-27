// 已修改（Coda Artifacts）：新增文件。见 vendor/open-artifacts/CHANGES.md。
/** 批注都说整份参数文件。以前能挂在清单的行上：那些线程的 `location.keys` 里记着说的是哪几个，列出来时写明。 */
import type { CommentThread } from '@openartifactsai/runtime';

/** 旧的行批注说的是哪几个参数；说整份的、认不出的是空的。 */
export function keysOf(thread: Pick<CommentThread, 'location'> | undefined): readonly string[] {
  const keys = thread?.location?.['keys'];
  return Array.isArray(keys) && keys.every((one) => typeof one === 'string') ? keys : [];
}

/** 几个参数怎么念：前三个名字。 */
function named(keys: readonly string[]): string {
  const names = keys.slice(0, 3).join('、');
  return `${names.length > 60 ? `${names.slice(0, 59)}…` : names}${keys.length > 3 ? ` 等 ${keys.length} 个` : ''}`;
}

/** 旧的行批注写在列表和卡片上的那一句。 */
export function aboutOf(thread: Pick<CommentThread, 'location'>): string | null {
  const keys = keysOf(thread);
  return keys.length === 0 ? null : `说的是参数 ${named(keys)}`;
}

/** 旧草稿的锚（`{"keys": […]}`，空串是整份）说的是哪几个参数。 */
function keysIn(anchor: unknown): readonly string[] {
  try {
    return keysOf({ location: JSON.parse(String(anchor)) });
  } catch {
    return [];
  }
}

/**
 * 留底的草稿（editor-kit 的 `DraftStore` 存的那段字）里，以前写在各行上、没发出去的几句合成整份的一句，写明各说的是哪几个参数。
 * 现在只有整份这一处，几句各留各的就会在一个框里轮着换。没有这样的原样还回去；存坏了的由读的那边认。
 */
export function joinedDrafts(kept: string | null): string | null {
  let found: { drafts?: unknown } | null;
  try {
    found = JSON.parse(kept ?? 'null');
  } catch {
    return kept;
  }
  if (!Array.isArray(found?.drafts)) return kept;
  const said = (found.drafts as ({ anchor?: unknown; text?: unknown } | null)[]).flatMap((one) => (typeof one?.text === 'string' && one.text !== '' ? [{ keys: keysIn(one.anchor), text: one.text }] : []));
  if (said.length === 0 || (said.length === 1 && said[0]!.keys.length === 0)) return kept;
  const text = said.map((one) => (one.keys.length === 0 ? one.text : `${named(one.keys)}：${one.text}`)).join('\n');
  return JSON.stringify({ ...found, drafts: [{ anchor: '', text }] });
}

/** 链接里 `#` 之后那段指的是哪个参数：就是参数名，编了码的也认。 */
export function nameOfPlace(fragment: string): string {
  try {
    return decodeURIComponent(fragment);
  } catch {
    return fragment;
  }
}
