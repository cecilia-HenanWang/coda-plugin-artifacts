// 网页自己记住的东西：模块和页面都用的那几样（存盘在 lib/kept.mjs，页面那头在 view/host/capabilities/kept.mjs）。
// 名字、值都是网页定的，可以叫 __proto__：一律用成对的数组或 Map，不拿名字当对象的键。

/** `localStorage` 里名字和值合计最多几个字（.length）。 */
export const MAX_ITEMS = 245_760;
/** `boardEmbed` 存的那一份最长几个字；和白板卡片的上限一样（vendor/…/whiteboard-core/src/schema.ts 的 MAX_HTML_STATE_CHARS，测试核对）。 */
export const MAX_STATE = 16_384;

export const sizeOf = (items) => {
  let size = 0;
  for (const [name, value] of items) size += name.length + value.length;
  return size;
};

/** `items`（Map）套上改的几项：`changes` 是 [名字, 值]，值为 null 是没有了。回答新的 Map。 */
export function withChanges(items, changes) {
  const next = new Map(items);
  for (const [name, value] of changes) {
    if (value === null) next.delete(name);
    else next.set(name, value);
  }
  return next;
}

/** 从 `before` 到 `after` 改了哪几项，写法同上。 */
export function changesBetween(before, after) {
  const gone = [...before.keys()].filter((name) => !after.has(name)).map((name) => [name, null]);
  return [...gone, ...[...after].filter(([name, value]) => before.get(name) !== value)];
}
