// 参数文件的批注都说整份：编辑器里锚是空串，页面开不出挂在参数上的。
// 以前能挂在清单的行上：那些线程的 location.keys（从画面里点过来的另有 location.from）留在模块里，原样交给编辑器，由它写明说的是哪几个（tune-editor 的 anchors.ts）。
import { placedComments } from './text-comments.mjs';

export const paramComments = (comments) => placedComments(comments, {
  shown: () => '',
  stored: (_anchor, { keys: _keys, from: _from, ...location } = {}) => location,
});
