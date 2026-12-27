// 换画风是实打实的一步：撤销一步退回；换回「原样」以后层照样点得到。同步和历史用真的。
import assert from 'node:assert/strict';
import test from 'node:test';
import { adoptPage, useBoard } from './support/adopt-page.mjs';
import { editorSource } from './support/editor.mjs';
import { waitFor } from './support/mock-coda.mjs';

const load = editorSource({
  'whiteboard-editor/src/services/session': 'export const session = () => globalThis.__adoptPage.session, maybeSession = session;',
  'whiteboard-editor/src/elements/embed-control': 'export const focusBoardHome = () => {}; export const isInSelectionBar = () => false;',
});
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><g id="天空"><rect width="200" height="50" fill="#9cf"/></g><g id="地"><rect y="50" width="200" height="50" fill="#6a4"/></g></svg>`;
const picture = { type: 'image', x: 0, y: 0, w: 200, h: 100, src: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}` };

test('换画风：一步撤销退回；换回原样以后层照样点得到', async (t) => {
  const page = await (await adoptPage(t, { compute: '() => []', elements: { 'elements/p1': picture } })).open();
  const { patchElements } = await load('whiteboard-editor/src/services/actions');
  const { layeredDrawing } = await load('whiteboard-editor/src/services/drawing-layers');
  const now = () => useBoard.getState().byId.get('p1');
  const layers = () => layeredDrawing(now())?.listed.map(({ name }) => name);
  const style = (look) => patchElements(['p1'], (element) => ({ ...element, style: look }), { label: '画风' });
  const undo = () => globalThis.__adoptPage.keys.undo();
  await waitFor(now, '图在');
  assert.deepEqual(layers(), ['天空', '地']);
  assert.equal(style('comic'), true);
  assert.equal(now().style, 'comic');
  undo();
  assert.equal(now().style, undefined, '一步就退回');
  assert.equal(page.history().canUndo, false);
  style('blueprint');
  style('plain');
  assert.equal(now().style, 'plain');
  assert.deepEqual(layers(), ['天空', '地']);
  undo();
  assert.equal(now().style, 'blueprint', '两下是两步');
  await page.doc.flush(); // 收尾前先存完，不然关页时干等
});
