// 网页自己记住的东西（localStorage、boardEmbed），页面这一头（docs/module-api.md 第 20 节）。框里改了什么交给它，它攒着交给模块；别的画面改了、清了，取回来告诉 page.mjs。
//
// 手里两样：`base` 是模块说的那一份，`mine` 是还没交到的几项（正在路上的也算）。现在的 = base 套上 mine。
// - 停手 REST_MS 交；一直在写的（动画网页）最多隔 LIMIT_MS 交一次。人走开、关掉时 flush() 马上交。
// - 交和取各是一条「跟上」（keep-up.mjs）：没成自己再来。交一次带的是 mine 里全部的，交到了的划掉，路上又改过的留着。
// - 取到的比已经知道的旧（rev 小）：是交到以前取的，不要，再取一次。换了纪元从头认。
// - 清过几次（cleared）变了：别处清掉了，或整本换成了另一份。没交上的都不要，叫页面拿新的重来；照旧的去交，模块也不收（stale）。
// - 一开始没取到以前：网页照跑，它写的先放着、不交。取到以后，那边有的听那边的（网页没见到记着的，写的多半是默认值），那边没有的才算数。
// - 模块是旧版没有这条路由、或记着的是新版写的不让动：安静地歇着，不存也不说。
import { changesBetween, withChanges } from '../../../lib/html/kept.mjs';
import { keepUp, LIMIT_MS as ATTEMPT_MS } from '../keep-up.mjs';
import { createLink } from '../link.mjs';
import { call } from '../service.mjs';

export const REST_MS = 1000;
export const LIMIT_MS = 5000;
const missing = (error) => error.code === 'not_found';
const refused = (error) => missing(error) || error.code === 'conflict';
const isEmpty = ({ items, state }) => items.size === 0 && state === null;
const split = (changes) => ({ set: changes.filter(([, value]) => value !== null), drop: changes.filter(([, value]) => value === null).map(([name]) => name) });

/**
 * `id`：文件编号；`view`：这个画面的编号，事件流带的也是它。`rest`、`longest`、`limit` 测试给短的。
 * 回答 { page（给 page.mjs 的）, capability（给外壳的）, take(event), close() }。
 */
export function connectKept({ id, view, link = createLink(), rest = REST_MS, longest = LIMIT_MS, limit = ATTEMPT_MS }) {
  const path = `files/files/${id}/kept`;
  let base = null; // { cleared, items（Map）, state }
  let rev = -1; // 知道的最新的一份
  let mine = new Map(); // 名字 → 值；null 是去掉了
  let mineState; // undefined 是没改过
  let over = false; // 网页记的太多，存不下
  let overTold = false;
  let count = 0;
  let turns = 0; // 清掉、取到别处清过的，加一：以前交出去的回来了不算
  let clearing = false;
  let closed = false;
  let timer = null;
  let since = null;
  let first = true;
  let opened;
  const ready = new Promise((resolve) => { opened = resolve; });
  const hears = new Set(); // page.mjs 的：(what) => void，what 是 'items'（对一对手里的）、'renew'（整页重来）
  const watchers = new Set(); // 外壳的
  let shown = null;

  const now = () => base && { items: withChanges(base.items, mine), state: mineState === undefined ? base.state : mineState };
  const any = () => base !== null && !isEmpty(now());
  const tell = (what) => {
    for (const hear of [...hears]) hear(what);
    if (any() === shown) return;
    shown = any();
    for (const watcher of [...watchers]) watcher();
  };
  const forget = () => {
    turns += 1;
    mine = new Map();
    mineState = undefined;
    over = false;
  };
  const waiting = () => mine.size > 0 || mineState !== undefined || over !== overTold;
  const letter = () => ({ view, n: (count += 1), cleared: base.cleared, ...split([...mine]), ...(mineState === undefined ? {} : { state: mineState }), ...(over ? { over: true, set: [], drop: [] } : {}) });

  const pull = keepUp({
    link, limit,
    run: (signal) => call(path, undefined, { signal }),
    landed(got) {
      if (got.rev < rev) return void pull.nudge();
      rev = got.rev;
      const next = { cleared: got.cleared, items: new Map(got.items), state: got.state };
      const renewed = base !== null && base.cleared !== next.cleared;
      if (base === null) {
        for (const name of [...mine.keys()]) if (next.items.has(name)) mine.delete(name);
        if (next.state !== null) mineState = undefined;
      }
      base = next;
      if (renewed) forget();
      opened();
      tell(renewed ? 'renew' : 'items');
      if (first && waiting()) later();
      first = false;
    },
    rests: missing,
    missed: () => opened(),
  });
  const push = keepUp({
    link, limit,
    async run(signal) {
      if (base === null || clearing || !waiting()) return null;
      const sent = { turns, mine: new Map(mine), state: mineState, over };
      return { sent, got: await call(path, letter(), { signal }) };
    },
    landed(answer) {
      if (!answer) return;
      const { sent, got } = answer;
      if (sent.turns !== turns) return;
      if (got.stale) {
        forget();
        return void pull.nudge();
      }
      overTold = sent.over;
      // localStorage 没存下的留在手里：降下来的那次一起交。
      const items = got.over ? new Map() : sent.mine;
      if (got.rev > rev) { // 不比它新的，取来的那一份里已经有这一次的了
        rev = got.rev;
        base = { ...base, items: withChanges(base.items, items), state: sent.state === undefined ? base.state : sent.state };
      }
      for (const [name, value] of items) if (mine.get(name) === value) mine.delete(name);
      if (mineState === sent.state) mineState = undefined;
      if (got.over && !over) overTold = over = true;
      if (got.over) complain();
      tell('items');
    },
    rests: refused,
  });
  // 换了纪元：模块可能换过进程，编号从头认。要赶在上面两条自己再走以前。
  link.on((what) => { if (what === 'turn') rev = -1; });

  let complained = false;
  const complain = () => {
    if (complained) return;
    complained = true;
    console.warn('这份网页自己记的东西太多，放不下的没有存：重开以后是上一次存下的样子。');
  };
  const flush = () => {
    clearTimeout(timer);
    timer = null;
    since = null;
    if (!closed) push.nudge();
  };
  /** 攒一攒再交。 */
  function later() {
    if (closed) return;
    const at = performance.now();
    since ??= at;
    clearTimeout(timer);
    timer = setTimeout(flush, Math.max(0, Math.min(rest, since + longest - at)));
  }

  return {
    page: {
      /** 头一次问到了（或问不到）。 */
      ready,
      /** 现在的 { items（Map）, state（没有为 null）}；还没取到为 null。 */
      now,
      /** 网页改了几项：[名字, 值]，值为 null 是去掉了。 */
      change(changes) {
        if (changes.length === 0) return;
        over = false;
        for (const [name, value] of changes) mine.set(name, value);
        tell('items');
        later();
      },
      /** 网页存了 `boardEmbed` 的那一份。 */
      state(text) {
        mineState = text;
        tell('items');
        later();
      },
      /** 网页记的超过了上限：它改的先没说，降下来再一起说。 */
      full() {
        over = true;
        complain();
        later();
      },
      flush,
      on(hear) {
        hears.add(hear);
        return () => hears.delete(hear);
      },
    },
    capability: {
      /** 记着东西没有。 */
      any,
      onChange(watcher) {
        watchers.add(watcher);
        return () => watchers.delete(watcher);
      },
      /** 清掉，整页重来。回答撤销它的函数：整份写回去，再重来一次。没清成会抛错，什么都没变。 */
      async clear() {
        const before = now();
        clearing = true; // 路上的那一次不管成没成，都是清掉以前的
        try {
          const got = await call(`${path}/clear`, { view }, { limit });
          if (got.cleared !== base?.cleared) { // 一样的是已经取到了，页面也重来过了
            forget();
            rev = Math.max(rev, got.rev);
            base = { cleared: got.cleared, items: new Map(), state: null };
            tell('renew');
          }
        } catch (error) {
          pull.nudge(); // 说不准清了没有
          throw error;
        } finally {
          clearing = false;
          later();
        }
        return () => {
          if (closed || !before) return;
          mine = new Map(changesBetween(base.items, before.items));
          mineState = before.state;
          flush();
          tell('renew');
        };
      },
    },
    take(event) {
      for (const { type, by } of link.take(event)) if (type === 'kept' && by !== view) pull.nudge();
    },
    close() {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      push.close();
      pull.close();
      // 不跟着页面中止：正要靠它把最后几项交上。
      if (base !== null && waiting()) void call(path, letter(), { limit }).catch(() => {});
    },
  };
}
