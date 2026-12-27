// 页面这边的「图里的一层」：点进一层以后报什么、说一句落在哪、那一层现在画在哪、没了藏了卡片上写什么、挪标记落在哪。
import assert from 'node:assert/strict';
import test from 'node:test';
import { editorSource } from './support/editor.mjs';

const EDITOR = 'whiteboard-editor/src/';
// 只能在页面里的几样用替身；量层、认层、改图都是真的。
const load = editorSource({
  'ui/src/index': 'export const toast = { add() {} };',
  [`${EDITOR}services/session`]: "export const maybeSession = () => ({ canEdit: true, canComment: true }); export const session = maybeSession;",
  [`${EDITOR}elements/embed-control`]: 'export const focusBoardHome = () => {}; export const isInSelectionBar = () => false;',
  // 焦点那一路只问批注这一仓有没有变，整个批注模块要页面。
  [`${EDITOR}collab/comments`]: 'export const useComments = { subscribe: () => () => {}, getState: () => ({}) };',
  'editor-kit/src/collab/restore-points': 'export const useRestoreItems = () => []; export const forgetRestorePoints = () => {};',
});
const core = await load('whiteboard-core/src/index');
const { useBoard } = await load(`${EDITOR}state/board`);
const { useSelection } = await load(`${EDITOR}state/selection`);
const { useTool } = await load(`${EDITOR}state/tool`);
const spot = await load(`${EDITOR}collab/layer-spot`);
const { partDraft } = await load(`${EDITOR}collab/say-words`);
const { useBoardSaidNote } = await load(`${EDITOR}collab/said`);
const { useShownBoard } = await load(`${EDITOR}state/shown-board`);

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100">${body}</svg>`;
const url = (text) => `data:image/svg+xml;base64,${Buffer.from(text).toString('base64')}`;
const rect = (id, x, more = '') => `<g id="${id}"${more}><rect x="${x}" y="10" width="40" height="30" fill="#369"/></g>`;
const drawing = (body, more = {}) => core.normalizeElement({ id: 'p1', type: 'image', x: 100, y: 200, w: 200, h: 100, src: url(svg(body)), ...more });
const TWO = `${rect('天空', 10)}${rect('地', 100)}`;
const place = (element) => {
  const content = { elements: [element] };
  useBoard.setState({ board: { content }, byId: new Map([[element.id, element]]) });
  useShownBoard.setState({ board: { content } });
  return element;
};
const pick = (element, n, id) => useSelection.setState({ ids: [element.id], editing: null, layer: { el: element.id, n, id } });

test('点进一层：报的是这一层；重名的两层、批注模式里按整张图', () => {
  let element = place(drawing(TWO));
  pick(element, 0, '天空');
  assert.deepEqual(spot.pickedLayerPart(), { id: 'p1', part: 'layers/天空' });
  useTool.setState({ commentMode: true });
  assert.equal(spot.pickedLayerPart(), null);
  useTool.setState({ commentMode: false });
  element = place(drawing(`${rect('天空', 10)}${rect('天空', 100)}`));
  pick(element, 1, '天空');
  assert.equal(spot.pickedLayerPart(), null);
  useSelection.setState({ layer: null });
  assert.equal(spot.pickedLayerPart(), null);
});

test('说一句落在那一层上：标题、位置、部件', () => {
  place(drawing(TWO));
  const draft = partDraft('p1', 'layers/地', null);
  assert.equal(draft.label, '图片 · 地');
  assert.deepEqual(draft.location, { x: 300, y: 200, ids: ['p1'], part: 'layers/地' });
  assert.equal(partDraft('p1', 'layers/没有', null), undefined);
});

test('那一层画在哪跟着图走：挪层、裁、换画风、旋转；藏了、没了、裁在外面是没有', () => {
  const frame = (element, part = 'layers/天空') => spot.layerFrame(element, part);
  assert.deepEqual(frame(drawing(TWO)), { x: 110, y: 210, w: 40, h: 30 });
  assert.deepEqual(frame(drawing(`${rect('天空', 60)}${rect('地', 100)}`)), { x: 160, y: 210, w: 40, h: 30 });
  assert.deepEqual(frame(drawing(`${rect('地', 100)}${rect('天空', 10)}`)), { x: 110, y: 210, w: 40, h: 30 }, '调了先后还是它');
  for (const style of ['plain', 'comic', 'watercolor']) assert.deepEqual(frame(drawing(TWO, { style })), { x: 110, y: 210, w: 40, h: 30 }, style);
  assert.deepEqual(frame(drawing(TWO, { crop: { zoom: 2, x: 0, y: 0 } })), { x: 120, y: 220, w: 80, h: 60 });
  assert.equal(frame(drawing(TWO, { crop: { zoom: 2, x: 1, y: 1 } })), undefined);
  assert.equal(frame(drawing(`${rect('天空', 10, " opacity='0'")}${rect('地', 100)}`)), undefined);
  assert.equal(frame(drawing(rect('地', 100))), undefined, '没了，不认到隔壁');
  assert.equal(frame(drawing(`${rect('天空', 10)}${rect('天空', 100)}`)), undefined);
  // 转了 90 度：层的框绕图的中心转过去。
  assert.deepEqual(spot.layerBounds(drawing(TWO), 'layers/天空'), { x: 110, y: 210, w: 40, h: 30 });
  assert.deepEqual(spot.layerBounds(drawing(TWO, { turn: 90 }), 'layers/天空'), { x: 210, y: 160, w: 30, h: 40 });
  assert.equal(spot.layerBounds(drawing(TWO), 'rows/r1/c1'), undefined);
});

test('卡片上写：那一层找不到了、在藏着的那一层上；好好的什么也不写', () => {
  const note = () => useBoardSaidNote({ id: 't1', label: '图片 · 天空', location: { ids: ['p1'], part: 'layers/天空' }, messages: [] });
  place(drawing(TWO));
  assert.equal(note(), null);
  place(drawing(`${rect('天空', 10, " opacity='0'")}${rect('地', 100)}`));
  assert.deepEqual(note(), { before: '在藏着的那一层上', said: '', after: '' });
  place(drawing(rect('地', 100)));
  assert.deepEqual(note(), { before: '原来说的那一层找不到了', said: '', after: '' });
});

test('挪标记：说着一层的，落到同一张图的哪一层就改说哪一层；没落在层上是整张图；别的批注照旧', () => {
  place(drawing(TWO));
  const on = (part) => ({ ids: ['p1'], ...(part ? { part } : {}) });
  assert.equal(spot.droppedPart(on('layers/天空'), 'p1', { x: 220, y: 225 }), 'layers/地');
  assert.equal(spot.droppedPart(on('layers/地'), 'p1', { x: 130, y: 225 }), 'layers/天空');
  assert.equal(spot.droppedPart(on('layers/天空'), 'p1', { x: 290, y: 290 }), null, '空处：整张图');
  assert.equal(spot.droppedPart(on(null), 'p1', { x: 220, y: 225 }), undefined, '原来说的是整张图');
  assert.equal(spot.droppedPart(on('layers/天空'), 'other', { x: 220, y: 225 }), undefined, '落到别的东西上');
  assert.equal(spot.droppedPart(on('layers/天空'), undefined, { x: 0, y: 0 }), undefined);
});

test('问「选着什么」：点进一层时报这一层，出来以后是整张图', async () => {
  const { sightNow } = await load(`${EDITOR}collab/focus`);
  const element = place(drawing(TWO));
  useBoard.setState({ revealed: true });
  pick(element, 1, '地');
  assert.deepEqual(sightNow().selected, { ids: ['p1'], part: 'layers/地' });
  useSelection.setState({ layer: null });
  assert.deepEqual(sightNow().selected, { ids: ['p1'] });
});
