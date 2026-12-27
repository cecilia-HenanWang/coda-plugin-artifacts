// 已修改（Coda Artifacts）：新增文件。见 vendor/open-artifacts/CHANGES.md。
/** 批注都说整份参数文件。以前能挂在清单的行上：那些线程的 `location.keys` 里记着说的是哪几个，列出来时写明。 */
import type { CommentThread } from '@openartifactsai/runtime';

/** 旧的行批注说的是哪几个参数；说整份的、认不出的是空的。 */
export function keysOf(thread: Pick<CommentThread, 'location'> | undefined): readonly string[] {
  const keys = thread?.location?.['keys'];
  return Array.isArray(keys) && keys.every((one) => typeof one === 'string') ? keys : [];
}

/** 旧的行批注写在列表和卡片上的那一句：前三个名字。 */
export function aboutOf(thread: Pick<CommentThread, 'location'>): string | null {
  const keys = keysOf(thread);
  if (keys.length === 0) return null;
  const names = keys.slice(0, 3).join('、');
  return `说的是参数 ${names.length > 60 ? `${names.slice(0, 59)}…` : names}${keys.length > 3 ? ` 等 ${keys.length} 个` : ''}`;
}

/** 链接里 `#` 之后那段指的是哪个参数：就是参数名，编了码的也认。 */
export function nameOfPlace(fragment: string): string {
  try {
    return decodeURIComponent(fragment);
  } catch {
    return fragment;
  }
}
