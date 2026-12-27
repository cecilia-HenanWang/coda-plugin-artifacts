// 发给哪个会话（view/host/recipients.mjs）：外壳的下拉框和编辑器用的同一份清单和选择；
// 以及视图的 comments 能力在交给助手时带上「正看着哪里」（焦点那一份）。
import assert from 'node:assert/strict';
import test from 'node:test';
import { connectComments } from '../plugin/view/host/capabilities/comments.mjs';
import { connectFocus } from '../plugin/view/host/capabilities/focus.mjs';
import { createRecipients } from '../plugin/view/host/recipients.mjs';

const HERE = { id: 's1', title: '整理发布计划', current: true };
const OTHER = { id: 's2', title: '发布说明润色' };

function make({ answers = [], signal } = {}) {
  const events = { failed: [], settled: 0, changed: 0 };
  const recipients = createRecipients({
    session: 's1', signal, limit: 30,
    failed: (reason, kept) => events.failed.push({ reason, kept }),
    settled: () => { events.settled += 1; },
  });
  recipients.capability.onChange(() => { events.changed += 1; });
  let calls = 0;
  const load = () => {
    calls += 1;
    const next = answers.shift();
    return typeof next === 'function' ? next() : Promise.resolve(next);
  };
  return { ...recipients, events, load, calls: () => calls };
}
const listed = (...sessions) => ({ sessions, listed: true });

test('清单没取到之前只有本会话；取到后按清单，选中的一直生效，清单里没有的换不过去', async () => {
  const one = make({ answers: [listed(HERE, OTHER), listed(HERE, OTHER)] });
  const { get, choose, refresh } = one.capability;
  assert.deepEqual(get(), { options: [{ id: 's1', label: '本会话', current: true }], chosen: 's1', listed: null });
  await one.source(one.load);
  assert.deepEqual(get(), { options: [{ id: 's1', label: '本会话 · 整理发布计划', current: true }, { id: 's2', label: '发布说明润色', current: false }], chosen: 's1', listed: true });
  assert.equal(choose('nope'), false);
  assert.equal(choose('s2'), true);
  assert.equal(get().chosen, 's2');
  const changed = one.events.changed;
  await refresh();
  assert.equal(get().chosen, 's2');
  assert.equal(one.events.changed, changed, '清单没变不通知');
  assert.equal(one.events.settled, 2);
});

test('选中的会话从清单里没了就回到本会话', async () => {
  const one = make({ answers: [listed(HERE, OTHER), listed(HERE)] });
  await one.source(one.load);
  one.capability.choose('s2');
  await one.capability.refresh();
  assert.equal(one.capability.get().chosen, 's1');
});

test('没取到：取到过就留着清单和选中的；一次都没取到过只列本会话并写明原因；超过上限算没取到', async () => {
  const one = make({ answers: [listed(HERE, OTHER), { sessions: [HERE], listed: false, reason: '没权限' }, () => new Promise(() => {})] });
  await one.source(one.load);
  one.capability.choose('s2');
  await one.capability.refresh();
  await one.capability.refresh();
  assert.equal(one.capability.get().chosen, 's2');
  assert.equal(one.capability.get().options.length, 2);
  assert.equal(one.events.failed.length, 2);
  assert.deepEqual(one.events.failed[0], { reason: '没权限', kept: true });
  assert.equal(one.events.settled, 3);

  const none = make({ answers: [() => Promise.reject(new Error('连不上'))] });
  await none.source(none.load);
  assert.deepEqual(none.capability.get(), { options: [{ id: 's1', label: '本会话', current: true }], chosen: 's1', listed: false, reason: '连不上' });
  assert.deepEqual(none.events.failed, [{ reason: '连不上', kept: false }]);
});

test('正在取时再要取只取一次；页面作废后到的回答丢掉', async () => {
  const gate = Promise.withResolvers();
  const controller = new AbortController();
  const one = make({ answers: [() => gate.promise], signal: controller.signal });
  const first = one.source(one.load);
  const second = one.capability.refresh();
  assert.equal(one.calls(), 1);
  controller.abort();
  gate.resolve(listed(HERE, OTHER));
  await Promise.all([first, second]);
  assert.equal(one.capability.get().listed, null);
  assert.equal(one.events.settled, 0);
});

test('交给助手时现取一次「正看着哪里」带上，和焦点报给模块的是同一份；没登记、取不出都照常发', async (t) => {
  const bodies = [];
  t.mock.method(globalThis, 'fetch', async (url, { body } = {}) => {
    if (body) bodies.push({ url: String(url), body: JSON.parse(body) });
    return Response.json({ thread: { id: 't-1' }, rev: 0, point: null });
  });
  const warned = t.mock.method(console, 'warn', () => {});
  const focus = connectFocus({ id: 'f', view: 'v-1', session: 's1', page: undefined, coda: undefined });
  const comments = connectComments({ id: 'f', session: 's1', target: () => 's2', sight: () => focus.now() });
  t.after(() => { comments.close(); focus.close(); });
  const { capability } = comments;
  const sent = async () => {
    await capability.sendToAgent('t-1');
    return bodies.filter((one) => one.url.endsWith('/comments/send')).at(-1).body;
  };
  assert.equal((await sent()).view, undefined, '编辑器还没登记');
  let zoom = 1;
  const seeing = () => ({ x: 0, y: 0, w: 8, h: 6, zoom: zoom++, ids: ['e1'] });
  const watching = focus.capability.watch(() => ({ at: 4, seeing: seeing(), selected: { ids: ['e1'], part: 'rows/a/b' } }));
  await new Promise(setImmediate); // 登记完自己先看一眼
  zoom = 1;
  assert.deepEqual((await sent()).view, { version: 4, seeing: { x: 0, y: 0, w: 8, h: 6, zoom: 1, ids: ['e1'] }, selected: { ids: ['e1'], part: 'rows/a/b' } });
  assert.equal((await sent()).view.seeing.zoom, 2, '每次现取');
  watching.stop();
  assert.equal((await sent()).view, undefined);
  focus.capability.watch(() => ({ at: 3, old: true, seeing: seeing(), selected: null }));
  assert.deepEqual([(await sent()).view.version, (await sent()).view.old], [3, true]);
  focus.capability.watch(() => ({ at: null, trying: '字号', seeing: seeing(), selected: null }));
  const trying = (await sent()).view;
  assert.deepEqual([Object.hasOwn(trying, 'version'), trying.trying], [false, '字号']);
  focus.capability.watch(() => { throw new Error('还没起来'); });
  assert.deepEqual([(await sent()).to, (await sent()).view], ['s2', undefined]);
  assert.ok(warned.mock.callCount() > 0);
});
