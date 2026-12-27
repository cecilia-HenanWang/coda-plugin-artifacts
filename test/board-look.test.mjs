// 插图的「画风」：哪些换得动、选中条上有没有这一颗；换回原样以后图里的层照样点得到。
import assert from 'node:assert/strict';
import test from 'node:test';
import { checkGroups, core, hands, idsOf, laidOut, sample, selectionTools, snapshot } from './support/board-tools.mjs';
import { editorSource } from './support/editor.mjs';

// 选层的那一层要焦点的两件小事，页面里才有的不载。
const load = editorSource({ 'whiteboard-editor/src/elements/embed-control': 'export const focusBoardHome = () => {}; export const isInSelectionBar = () => false;' });
const { restylable } = await load('whiteboard-editor/src/export/drawn-svg');
const { layeredDrawing } = await load('whiteboard-editor/src/services/drawing-layers');

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100">${body}</svg>`;
const url = (text) => `data:image/svg+xml;base64,${Buffer.from(text).toString('base64')}`;
const LAYERS = '<g id="天空"><rect width="200" height="50" fill="#9cf"/></g><g id="地"><rect y="50" width="200" height="50" fill="#6a4"/></g>';
const drawing = (body, more = {}) => sample('image', 'a', { src: url(svg(body)), ...more });

test('只有改得动的插图换得动：照片、带文字的、带样式表的、视频都不行', () => {
  assert.equal(restylable(drawing(LAYERS)), true);
  assert.equal(restylable(drawing('<circle cx="5" cy="5" r="4"/>', { style: 'blueprint' })), true);
  assert.equal(restylable(drawing(`${LAYERS}<text x="4" y="20">原型</text>`)), false);
  assert.equal(restylable(drawing('<style>.a{fill:red}</style><rect class="a" width="9" height="9"/>')), false);
  assert.equal(restylable(sample('image', 'a')), false, '照片');
  assert.equal(restylable(sample('video', 'a', { src: url(svg(LAYERS)) })), false, '视频');
  assert.equal(restylable(sample('note', 'a')), false);
});

test('换得动的插图那一条上多一颗「画风」，只有这一颗往离开图的一边开', () => {
  const tools = (more) => {
    const made = selectionTools(snapshot([sample('image', 'a')], ['a'], more), hands());
    checkGroups(made.tools, 'image');
    return made.tools;
  };
  assert.match(laidOut(tools({ styled: true, layered: true }), false).face.map(({ id }) => id).join(' '), /^crop look layers /);
  const all = tools({ styled: true, layered: true }).flat();
  const look = all.find((item) => item.id === 'look');
  assert.equal(look.label, '画风');
  assert.equal(idsOf(look.rows()).join(' '), 'look-list');
  assert.deepEqual(all.filter((item) => item.away).map(({ id }) => id), ['look']);
  assert.ok(!tools({}).flat().some((item) => item.id === 'look'), '换不动的不出');
  assert.ok(!tools({ styled: true, layered: true, layer: {} }).flat().some((item) => item.id === 'look'), '点进一层以后是这一层的几颗');
  assert.equal(selectionTools(snapshot([sample('image', 'a')], ['a'], { styled: true, editable: false }), hands()), null, '只能看的没有这一条');
  const locked = selectionTools(snapshot([sample('image', 'a', { locked: true })], ['a'], { styled: true }), hands());
  assert.deepEqual(locked.tools.flat().map(({ id }) => id), ['lock']);
});

test('什么画风的插图都点得到层，换回「原样」也一样；没有带名字的层的照旧整张', () => {
  const names = (element) => layeredDrawing(element)?.listed.map(({ name }) => name);
  for (const style of [undefined, ...core.DRAWING_STYLES]) {
    assert.deepEqual(names(drawing(LAYERS, style === undefined ? {} : { style })), ['天空', '地'], String(style));
  }
  assert.equal(names(drawing('<rect width="9" height="9"/>')), undefined);
  assert.equal(names(drawing('<rect width="9" height="9"/>', { style: 'comic' })), undefined);
  assert.equal(names(sample('image', 'a')), undefined, '照片');
});
