// 隔离框外面那一侧（editor-kit 的 frame/run.ts）：网页存了 boardEmbed，自己的 onLoad 不响，别的窗口响；没收下的照旧告诉它现在是什么。
import assert from 'node:assert/strict';
import test from 'node:test';
import { editorSource } from './support/editor.mjs';

const { runFrame } = await editorSource()('editor-kit/src/frame/run');

/** 几个窗口开着同一份：谁存了，每个窗口都像页面那样当场对一遍（`tellState`）。`max`：最长几个字。 */
function windows(t, count, max = 20) {
  const bus = new EventTarget();
  const back = [];
  for (const [name, value] of Object.entries({ window: bus, document: Object.assign(new EventTarget(), { visibilityState: 'visible' }) })) {
    const was = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    back.push(() => (was ? Object.defineProperty(globalThis, name, was) : delete globalThis[name]));
  }
  let value;
  const all = Array.from({ length: count }, (_, at) => {
    const heard = []; // 网页的 onLoad 收到的
    const inside = { postMessage: (message) => heard.push(message.state) };
    const frame = Object.assign(new EventTarget(), { contentWindow: inside });
    const { port1, port2 } = new MessageChannel();
    const run = runFrame(frame, {
      n: at, on: Object.fromEntries(['quiet', 'up', 'stop', 'empty', 'silent', 'missing', 'open'].map((name) => [name, () => {}])),
      state: () => ({ get value() { return value; }, max, isOwn: () => false, flush() {}, save(text) { if (text.length > max) return false; value = text; for (const one of all) one.run.tellState(); return true; } }),
    });
    const say = (data, ports = []) => bus.dispatchEvent(Object.assign(new Event('message'), { source: inside, data, ports }));
    say({ boardEmbed: 'port', n: at }, [port2]);
    back.unshift(() => { run.close(); port1.close(); });
    return { run, heard, save: (state) => say({ boardEmbed: 'save', state }) };
  });
  t.after(() => { for (const one of back) one(); });
  return all;
}

test('网页存了：它自己的 onLoad 不响，别的窗口响一次；别处又存了才轮到它', (t) => {
  const [a, b] = windows(t, 2);
  a.save('1');
  assert.deepEqual([a.heard, b.heard], [[], ['1']]);
  a.save('2');
  b.save('3');
  assert.deepEqual([a.heard, b.heard], [['3'], ['1', '2']]);
});

test('没收下的还原：不当它手里已经是这一份', (t) => {
  const [a, b] = windows(t, 2, 3);
  a.save('太长了的一份');
  assert.deepEqual([a.heard, b.heard], [[], []]);
  b.save('1');
  a.save('又太长了');
  a.run.tellState();
  assert.deepEqual(a.heard, ['1'], '手里还是 1，不用再说一遍');
});
