// 网页自己记住的东西，页面这一半：存取那一头（view/host/capabilities/kept.mjs）、网页能力里进出框（page.mjs）。
// 模块是真的（/kept 路由写真的盘），框是假的，照 boot.ts 的规矩说话。框里那一段在 frame-boot.test.mjs，模块在 kept.test.mjs，真的浏览器在 scripts/harness-page.mjs。
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createBuffer } from '../plugin/lib/buffer.mjs';
import { createComments } from '../plugin/lib/comments.mjs';
import { filesHandler } from '../plugin/lib/service.mjs';
import { wholeKey } from '../plugin/lib/oa/page-frame.mjs';
import { connectKept } from '../plugin/view/host/capabilities/kept.mjs';
import { connectPage } from '../plugin/view/host/capabilities/page.mjs';
import { createLink } from '../plugin/view/host/link.mjs';
import { mockCoda, request, sleep, tempDir, waitFor as waitLong, workspaceOf } from './support/mock-coda.mjs';
import { random } from './support/random.mjs';

const REST = 20;
const waitFor = (check, what, limit = 5000) => waitLong(check, what, limit);
const patch = (before, after) => (before.split('/')[0] === after.split('/')[0] ? (before === after ? [] : [after]) : null);

const desks = new Map(); // 文件编号 → 那一份
globalThis.fetch = async (url, init = {}) => {
  const path = String(url).replace('coda-view://service/files/', '');
  const env = desks.get(path.split('/')[1]);
  const [method, body] = [init.method ?? 'GET', init.body === undefined ? undefined : JSON.parse(init.body)];
  env.calls.push({ method, path, body });
  const how = env.rule(method, path, body);
  if (how === 'fail') throw new TypeError('Failed to fetch');
  if (how === 'old') return new Response(JSON.stringify({ error: { code: 'not_found', message: '没有这个地址' } }), { status: 404 });
  if (typeof how === 'number') await sleep(how);
  const answer = await request(env.handler, method, `/${path}`, body);
  if (how === 'lost') throw new TypeError('Failed to fetch');
  if (typeof how === 'number') await sleep(how);
  return answer;
};

/** 一份 page.html，真的模块。`rule(method, path, body)`：回答 'fail'（没发到）、'lost'（收下了，回答丢了）、'old'（没有这条路由），或毫秒数（晚这么久才回答）。 */
async function desk(t) {
  const [state, workspace] = [await tempDir(), await tempDir()];
  await writeFile(join(workspace, 'page.html'), '<p>一</p>\n');
  const env = { state, workspace, rule: () => null, calls: [], views: new Set() };
  env.boot = async () => {
    await env.buffer?.close();
    env.mock = mockCoda({ state, threads: { s1: workspaceOf(workspace) } });
    env.buffer = createBuffer({ host: env.mock.host, state, writeDelayMs: 5, watchDelayMs: 5, idleMs: 60_000 });
    const handler = filesHandler(env.buffer, createComments({ host: env.mock.host, state, buffer: env.buffer }), state);
    env.handler = handler;
    const publish = env.buffer.publish;
    env.buffer.publish = (id, event) => { // 事件流：一页一份，晚一点到
      publish.call(env.buffer, id, event);
      if (event.type === 'kept') for (const view of env.views) setTimeout(() => view.event(event), env.late?.() ?? 0);
    };
    env.id = (await env.buffer.open({ session: 's1', path: 'page.html' })).id;
  };
  await env.boot();
  desks.set(env.id, env);
  t.after(async () => {
    for (const view of [...env.views]) view.close();
    await env.buffer.close();
  });
  env.saved = async () => {
    const { items, state: own } = JSON.parse(await readFile(join(state, 'files', env.id, 'kept.json'), 'utf8').catch(() => '{"items":[]}'));
    return { ...Object.fromEntries(items.filter(([name]) => name !== '__proto__')), ...(own === undefined ? {} : { own }), ...(items.some(([name]) => name === '__proto__') ? { proto: items.find(([name]) => name === '__proto__')[1] } : {}) };
  };
  return env;
}

let names = 0;
/** 一个画面：真的 kept、page，假的框。框照 boot.ts：自己改的带序号往外说，别处来的若自己刚改过、那句还没到就不听。 */
function open(env, { first = 'a/1', versions = [first], rest = REST, longest = 60, load = 5 } = {}) {
  const view = `v${++names}`;
  const link = createLink();
  const kept = connectKept({ id: env.id, view, link, rest, longest, limit: 2000 });
  let text = first;
  const frames = {
    here: 'yes',
    async start(body) {
      const wanted = body.version === undefined ? text : versions[body.version];
      if (one.held) return { go: false, held: true };
      return body.key === wholeKey(env.id, wanted) ? { go: true, url: wanted } : { go: false, changed: true };
    },
    watch: async () => {}, pulse: async () => {}, hold: () => () => {},
  };
  const all = [];
  const body = () => ({
    guard: () => ({ pressed() {}, close() {} }),
    frame({ url, kept: given, state, on, hand }) {
      const mine = { text: url, seen: false, items: new Map(given), own: state?.value ?? null, given: given && [...given], events: [], n: 0, unsaid: [], since: new Map(), closed: false };
      let heard = 0;
      let told = state?.value;
      mine.set = (name, value) => {
        if (mine.closed) return;
        if (value === null) mine.items.delete(name); else mine.items.set(name, value);
        mine.n += 1;
        const n = mine.n;
        mine.since.set(name, n);
        mine.unsaid.push(() => {
          heard = n;
          on.kept({ kind: 'kept', n, set: value === null ? [] : [[name, value]], drop: value === null ? [name] : [] });
        });
        setTimeout(mine.drain, 1);
      };
      mine.drain = () => { for (const say of mine.unsaid.splice(0)) if (!mine.closed) say(); }; // 换内容、答滚到哪以前先说完
      mine.save = (value) => {
        mine.own = value;
        if (state.save(value)) told = value;
      };
      mine.over = () => on.kept({ kind: 'kept', n: (mine.n += 1), over: true });
      all.push(mine);
      setTimeout(() => {
        if (mine.closed) return;
        hand.open((message) => {
          if (message.kind === 'patch') setTimeout(() => {
            if (mine.closed) return;
            mine.drain();
            mine.text = message.changes[0] ?? url;
            hand.hear({ kind: 'patched', id: message.id, ok: true });
          }, 2);
        });
        one.starts?.(mine);
        setTimeout(() => mine.closed || on.up(), 2);
      }, load);
      return {
        spots: async () => { await sleep(1); mine.drain(); return []; },
        tellKept({ set, drop }) {
          const seen = heard;
          setTimeout(() => {
            for (const [name, value] of [...drop.map((each) => [each, null]), ...set]) {
              if (mine.since.get(name) > seen) continue;
              if (value === null) mine.items.delete(name); else mine.items.set(name, value);
              mine.events.push([name, value]);
            }
          }, 1);
        },
        tellState() {
          if (state.value === told || state.isOwn(state.value)) return;
          told = state.value;
          mine.own = state.value ?? null;
        },
        show: () => { mine.seen = true; },
        close: () => { mine.closed = true; all.splice(all.indexOf(mine), 1); },
      };
    },
    still: () => ({ drawn: Promise.resolve(0), close() {} }),
    remove() {},
  });
  const page = connectPage({ id: env.id, link, frames, body, patch, kept: kept.page, read: async (version) => versions[version], open: async () => {} });
  const one = {
    view, kept, page, all, held: false, starts: null,
    event: (event) => { if (env.views.has(one)) kept.take(event); },
    write(next) { text = next; versions.push(next); page.take({ type: 'change', seq: 1, changes: { 'text/body': { text } }, hashes: {} }); return versions.length - 1; },
    epoch: (epoch) => { const event = { type: 'snapshot', epoch, seq: 1, documents: [{ path: 'text/body', sha256: 'x', data: { text } }] }; page.take(event); kept.take(event); },
    front: () => all.find((each) => each.seen),
    ready: () => waitFor(() => one.front() !== undefined && one.at.state().how === 'running' && !one.at.state().behind && all.length === 1),
    close() { env.views.delete(one); page.close(); kept.close(); },
  };
  env.views.add(one);
  one.at = page.capability.attach(null, {});
  one.epoch('e1');
  return one;
}
const now = (frame) => Object.fromEntries(frame.items);

test('拨、关、重开：还在；一开始就带在框上；模块重启过也一样', async (t) => {
  const env = await desk(t);
  const a = open(env);
  await a.ready();
  assert.deepEqual(a.front().given, []);
  a.front().set('count', '1');
  a.front().set('count', '2');
  a.front().set('__proto__', '怪');
  a.front().save('{"tab":2}');
  await waitFor(async () => (await env.saved()).count === '2');
  assert.deepEqual(await env.saved(), { count: '2', proto: '怪', own: '{"tab":2}' });
  a.front().set('count', '3');
  await sleep(3); // 说到页面了，还没到交的时候
  a.close(); // 关掉的那一刻补上
  await waitFor(async () => (await env.saved()).count === '3');
  await env.boot();
  const b = open(env);
  await b.ready();
  assert.deepEqual([b.front().given, b.front().own], [[['count', '3'], ['__proto__', '怪']], '{"tab":2}']);
});

test('两个画面：别处改了当场告诉另一个，不同的项都留，同一项后存的算数；自己的不再说回来', async (t) => {
  const env = await desk(t);
  const [a, b] = [open(env), open(env)];
  await Promise.all([a.ready(), b.ready()]);
  a.front().set('x', '1');
  await waitFor(() => b.front().items.get('x') === '1');
  assert.deepEqual([b.front().events, a.front().events], [[['x', '1']], []]);
  a.front().set('a', 'A');
  b.front().set('b', 'B');
  await waitFor(() => a.front().items.has('b') && b.front().items.has('a'));
  assert.deepEqual(await env.saved(), { x: '1', a: 'A', b: 'B' });
  a.front().save('"甲"');
  await waitFor(() => b.front().own === '"甲"');
  b.front().set('x', null);
  await waitFor(() => !a.front().items.has('x'));
});

test('一直在写的也存得下：不等停手，隔一阵交一次', async (t) => {
  const env = await desk(t);
  const a = open(env, { rest: 40, longest: 120 });
  await a.ready();
  const posts = () => env.calls.filter(({ method, path }) => method === 'POST' && path.endsWith('/kept')).length;
  const until = Date.now() + 700;
  let n = 0;
  while (Date.now() < until) { a.front().set('t', String(n += 1)); await sleep(5); }
  const [middle, saved] = [posts(), Number((await env.saved()).t)];
  assert.ok(middle >= 2 && middle <= 8, `交了 ${middle} 次`);
  assert.ok(saved > 0 && saved < n);
  await waitFor(async () => (await env.saved()).t === String(n));
});

test('看旧版本：写了不存；回到现在一律整页重来，拿的是记着的；没写过的当场换回来', async (t) => {
  const env = await desk(t);
  const a = open(env, { first: 'a/1' });
  await a.ready();
  a.front().set('count', '1');
  await waitFor(async () => (await env.saved()).count === '1');
  a.write('a/2');
  await a.ready();
  const frame = a.front();
  await a.at.look(0);
  await waitFor(() => a.front().text === 'a/1' && !a.at.state().behind);
  await a.at.look(null);
  await waitFor(() => a.front().text === 'a/2' && !a.at.state().behind);
  assert.equal(a.front(), frame, '没写过：框没动');
  frame.set('count', '5'); // 换之前刚写的，照存
  await a.at.look(0);
  await waitFor(() => frame.text === 'a/1' && !a.at.state().behind);
  frame.set('count', '99');
  frame.save('"旧的"');
  await waitFor(async () => (await env.saved()).count === '5');
  await a.at.look(null);
  assert.equal(a.at.state().behind, true);
  await waitFor(() => a.front() !== frame && a.all.length === 1);
  assert.deepEqual([a.front().text, now(a.front()), a.front().own], ['a/2', { count: '5' }, null]);
  a.front().set('count', '6');
  await waitFor(async () => (await env.saved()).count === '6');
  assert.deepEqual(await env.saved(), { count: '6' });
});

test('试面板时照常存；采纳以后整页重来，还在；新的在起时两边都写了，后写的算数', async (t) => {
  const env = await desk(t);
  const a = open(env, { load: 40 });
  await a.ready();
  a.at.trial('a/试');
  await waitFor(() => a.front().text === 'a/试');
  a.front().set('dark', '1');
  await waitFor(async () => (await env.saved()).dark === '1');
  a.starts = (frame) => { frame.set('visits', String(Number(frame.items.get('visits') ?? 0) + 1)); };
  a.at.trial(null);
  a.write('b/采纳');
  await waitFor(() => a.all.length === 2, '起第二个');
  a.front().set('late', '1');
  await a.ready();
  await waitFor(() => a.front().items.has('late'), '后写的到了新的里');
  assert.deepEqual([a.front().text, now(a.front())], ['b/采纳', { dark: '1', visits: '1', late: '1' }]);
  await waitFor(async () => (await env.saved()).visits === '1');
});

test('清掉：整页重来是空的，外壳知道有没有；另一个开着的画面也重来、写不回旧的；撤销整份回来', async (t) => {
  const env = await desk(t);
  const [a, b] = [open(env), open(env)];
  await Promise.all([a.ready(), b.ready()]);
  const seen = [];
  a.kept.capability.onChange(() => seen.push(a.kept.capability.any()));
  a.front().set('count', '7');
  a.front().save('"x"');
  await waitFor(() => b.front().items.get('count') === '7');
  assert.deepEqual([a.kept.capability.any(), seen], [true, [true]]);
  await waitFor(async () => (await env.saved()).own === '"x"');
  const [was, other] = [a.front(), b.front()];
  env.late = () => 60; // 那个画面晚些才知道
  const undo = await a.kept.capability.clear();
  was.set('count', '8');
  other.set('count', '9'); // 手里还是旧的那个网页，又写了一次
  await waitFor(() => a.front() && a.front() !== was && b.front() && b.front() !== other && a.all.length === 1 && b.all.length === 1);
  env.late = null;
  await sleep(100);
  assert.deepEqual([now(a.front()), now(b.front()), a.front().own, await env.saved(), a.kept.capability.any()], [{}, {}, null, {}, false]);
  const again = a.front();
  a.front().set('new', '1');
  await waitFor(async () => (await env.saved()).new === '1');
  undo();
  await waitFor(() => a.front() && a.front() !== again && a.all.length === 1);
  assert.deepEqual([now(a.front()), a.front().own], [{ count: '7' }, '"x"']);
  await waitFor(async () => (await env.saved()).count === '7');
  assert.deepEqual(await env.saved(), { count: '7', own: '"x"' });
  await waitFor(() => b.front()?.items.get('count') === '7' && !b.front().items.has('new'));
});

test('清掉的时候上一次交的还在路上：回来得晚，说的是旧的，不把清掉以后新写的带走', async (t) => {
  const env = await desk(t);
  const a = open(env);
  await a.ready();
  env.rule = (method, path) => (method === 'POST' && path.endsWith('/kept') ? 60 : null);
  const was = a.front();
  was.set('count', '1');
  await waitFor(() => env.calls.some(({ method, path }) => method === 'POST' && path.endsWith('/kept')));
  env.rule = () => null;
  await a.kept.capability.clear();
  await waitFor(() => a.front() && a.front() !== was && a.all.length === 1);
  a.front().set('new', '1');
  await waitFor(async () => (await env.saved()).new === '1', '新写的存下了', 1500);
  await sleep(100);
  assert.deepEqual([await env.saved(), now(a.front())], [{ new: '1' }, { new: '1' }]);
});

test('交的那一趟还在路上，同一项又改了：后写的留着、随后交上，网页手里的不倒回去', async (t) => {
  const env = await desk(t);
  const a = open(env);
  await a.ready();
  env.rule = (method) => (method === 'POST' ? 40 : null);
  const posts = () => env.calls.filter(({ method }) => method === 'POST').length;
  a.front().set('count', '1');
  a.front().save('1');
  await waitFor(() => posts() === 1);
  a.front().set('count', '2');
  a.front().save('2');
  await waitFor(async () => (await env.saved()).count === '1');
  await waitFor(async () => (await env.saved()).count === '2');
  assert.deepEqual([await env.saved(), now(a.front()), a.front().own, a.front().events], [{ count: '2', own: '2' }, { count: '2' }, '2', []]);
});

test('第一个框还在载入，别处清掉了：手里那份是旧的，重新起一个，不停在「在起」', async (t) => {
  const env = await desk(t);
  const a = open(env);
  await a.ready();
  a.front().set('count', '1');
  await waitFor(async () => (await env.saved()).count === '1');
  const b = open(env, { load: 80 });
  await waitFor(() => b.all.length === 1);
  assert.deepEqual(b.all[0].given, [['count', '1']]);
  await a.kept.capability.clear();
  await b.ready();
  assert.deepEqual([b.at.state().how, b.front().given], ['running', []]);
});

test('停着的清掉：只清，不放它跑；没清成抛错，什么都没变', async (t) => {
  const env = await desk(t);
  const a = open(env);
  await a.ready();
  a.front().set('count', '1');
  await waitFor(async () => (await env.saved()).count === '1');
  a.at.stop();
  env.rule = (method, path) => (path.endsWith('/clear') ? 'fail' : null);
  await assert.rejects(a.kept.capability.clear());
  assert.equal(a.kept.capability.any(), true);
  env.rule = () => null;
  await a.kept.capability.clear();
  await sleep(30);
  assert.deepEqual([a.all.length, a.at.state().how, await env.saved()], [0, 'stopped', {}]);
  a.at.again();
  await a.ready();
  assert.deepEqual(a.front().given, []);
});

test('一开始没取到：网页照跑；取到以后记着的盖过它写的默认值，那边没有的才存', async (t) => {
  const env = await desk(t);
  const seed = open(env);
  await seed.ready();
  seed.front().set('count', '42');
  await waitFor(async () => (await env.saved()).count === '42');
  seed.close();
  env.rule = () => 'fail';
  const a = open(env);
  a.starts = (frame) => { frame.set('count', '0'); frame.set('fresh', '1'); };
  await a.ready();
  await sleep(80);
  assert.deepEqual(now(a.front()), { count: '0', fresh: '1' });
  env.rule = () => null;
  await waitFor(() => a.front().items.get('count') === '42');
  await waitFor(async () => (await env.saved()).fresh === '1');
  assert.deepEqual([await env.saved(), now(a.front())], [{ count: '42', fresh: '1' }, { count: '42', fresh: '1' }]);
});

test('模块是旧版：不存、不说、不反复问，网页照用', async (t) => {
  const env = await desk(t);
  env.rule = () => 'old';
  const a = open(env);
  await a.ready();
  a.front().set('count', '1');
  await sleep(120);
  assert.deepEqual([a.kept.capability.any(), env.calls.length, await env.saved()], [false, 1, {}]);
});

test('存满了：盘上留着上一次放得下的，说一句；降下来以后补上', async (t) => {
  const env = await desk(t);
  const said = [];
  t.mock.method(console, 'warn', (text) => said.push(text));
  const a = open(env);
  await a.ready();
  a.front().set('count', '1');
  await waitFor(async () => (await env.saved()).count === '1');
  a.front().over();
  a.front().save('"照存"');
  await waitFor(async () => (await env.saved()).own === '"照存"');
  a.front().over();
  assert.equal(said.length, 1);
  a.front().set('count', '2');
  await waitFor(async () => (await env.saved()).count === '2');
});

test('随机：两个画面乱拨、看旧版本、采纳、清掉、断线、模块重启，最后一样，也和盘上一样；看旧版本时写的一个都没进去', async (t) => {
  // 一批 12 份：几百份挤在一个进程里同时起，光是打开就过了等的时限。FROM 是从第几个种子起。
  const from = Number(process.env.FROM ?? 1);
  const seeds = Array.from({ length: Number(process.env.SEEDS ?? 12) }, (_, at) => from + at);
  while (seeds.length > 0) await Promise.all(seeds.splice(0, 12).map(async (seed) => {
    const { int, pick } = random(seed * 7919);
    const env = await desk(t);
    const versions = ['a/1'];
    const both = [open(env, { versions }), open(env, { versions })];
    await Promise.all(both.map((one) => one.ready()));
    // 那一版和现在一字不差时，回来不换内容，框里最后那一点还没说出来的分不清是哪边写的；是同一份网页，不拦（真的那边是 100 毫秒）。所以先让它说完。
    const home = async (one) => {
      if (one.at.shown()?.text === one.page.capability.file().text) { one.front()?.drain?.(); await sleep(1); }
      await one.at.look(null);
    };
    let step = 0;
    let bad = 0;
    env.rule = () => (bad > 0 && (bad -= 1, true) ? pick(['fail', 'lost', 3]) : pick([null, null, 2]));
    env.late = () => int(8);
    for (; step < 80; step += 1) {
      if (int(3) === 0) await sleep(int(10));
      const one = pick(both);
      const frame = one.front();
      const does = int(14);
      if (does <= 6 && frame) {
        const old = one.at.shown()?.version !== undefined;
        frame.set(pick(['a', 'b', '__proto__']), old ? `旧${step}` : pick([`新${step}`, `新${step}`, null]));
      } else if (does === 7 && frame && one.at.shown()?.version === undefined) frame.save(`"新${step}"`);
      else if (does === 8) await one.at.look(int(versions.length));
      else if (does === 9) await home(one);
      else if (does === 10) {
        const next = `${pick(['a', 'b'])}/${step}`;
        for (const each of both) each.write(next);
        versions.pop(); // 两边都记了一次
      }
      else if (does === 11 && int(3) === 0) await one.kept.capability.clear().catch(() => {});
      else if (does === 12) bad = 1 + int(3);
      else if (does === 13 && int(3) === 0) {
        await env.boot();
        for (const each of both) each.epoch(`e${step + 2}`);
      }
      else await sleep(int(12));
    }
    bad = 0;
    env.rule = () => null;
    for (const one of both) await home(one);
    await Promise.all(both.map((one) => one.ready()));
    const settled = async () => {
      const saved = await env.saved();
      const seen = both.map((one) => { const frame = one.front(); if (!frame || one.all.length !== 1) return null; return { ...Object.fromEntries([...frame.items].map(([name, value]) => [name === '__proto__' ? 'proto' : name, value])), ...(frame.own === null ? {} : { own: frame.own }) }; });
      return seen.every((each) => each && JSON.stringify(Object.entries(each).sort()) === JSON.stringify(Object.entries(saved).sort())) && saved;
    };
    let saved;
    await waitFor(async () => (saved = await settled()), '两边和盘上一样', 6000).catch(async () => assert.fail(`种子 ${seed}：盘上 ${JSON.stringify(await env.saved())}，两边 ${JSON.stringify(both.map((one) => one.front() && [now(one.front()), one.front().own]))}`));
    assert.ok(!JSON.stringify(saved).includes('旧'), `种子 ${seed}：${JSON.stringify(saved)}`);
    // 安静以后各写一样，盘上、两边都要有（全丢光也算「一样」，所以另查）。写的那个框随后因为别处「清掉」被换掉的，照规矩不要，再写；框没换，写的就得在。
    const wrote = [null, null];
    const last = () => ['末0', '末1'].map((name) => [name, String(seed)]);
    await waitFor(async () => {
      for (const [at, one] of both.entries()) {
        if (one.front() === wrote[at] || one.all.length !== 1 || one.at.state().behind) continue;
        wrote[at] = one.front();
        wrote[at].set(`末${at}`, String(seed));
      }
      const got = await env.saved();
      return last().every(([name, value]) => got[name] === value) && await settled();
    }, `种子 ${seed}：最后写的都在`);
    for (const one of both) one.close();
  }));
});
