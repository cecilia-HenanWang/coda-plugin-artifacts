// 已修改（Coda Artifacts）：新增文件。见 vendor/open-artifacts/CHANGES.md。
/**
 * A comment or a pointer on one layer of a drawing (`location.part`, see whiteboard-core `layer-part.ts`):
 * which one is picked now, where it is drawn, and which one a dragged pin lands on.
 */

import { hitSlop, layerPart, onlyLayer, partLayer, shownTurn, type BoardElement, type Box } from '@openartifactsai/whiteboard-core';
import type { JsonRecord } from '@openartifactsai/runtime';
import type { Point } from '../lib/camera.ts';
import { layerFrameBox } from '../lib/layer-picking.ts';
import { layeredDrawing, pickedDrawingLayer, topLayerAt } from '../services/drawing-layers.ts';
import { useBoard } from '../state/board.ts';
import { useCamera } from '../state/camera.ts';

/** The address of the layer with `id`, when no other layer of the drawing shares the id. */
const addressOf = (element: BoardElement, id: string): string | null => (onlyLayer(element, id) ? layerPart(id) : null);

/** The layer picked now, as a part; `null` with none picked, or one that cannot be told from another. */
export function pickedLayerPart(): { id: string; part: string } | null {
  const picked = pickedDrawingLayer();
  if (!picked) return null;
  const { element } = picked.drawing;
  const part = addressOf(element, picked.layer.id);
  return part === null ? null : { id: element.id, part };
}

/**
 * Where the layer a part names lies on the board, before the drawing's turn; `undefined` when it is gone or hidden,
 * when none of it shows in the frame, or for any other part.
 */
export function layerFrame(element: BoardElement | undefined, part: string): Box | undefined {
  const name = partLayer(part);
  const found = name === null ? undefined : onlyLayer(element, name);
  const drawing = found && layeredDrawing(element);
  const shape = drawing?.shapes.layers.find((one) => one.n === found!.layer.n);
  return drawing && shape && layerFrameBox(drawing.element, drawing.shapes.size, shape.box);
}

/** The box around {@link layerFrame} once the drawing's turn has turned it. */
export function layerBounds(element: BoardElement | undefined, part: string): Box | undefined {
  const frame = layerFrame(element, part);
  if (!frame || element?.type !== 'image') return undefined;
  const radians = (shownTurn(element) * Math.PI) / 180;
  if (radians === 0) return frame;
  const [cos, sin] = [Math.cos(radians), Math.sin(radians)];
  const [cx, cy] = [element.x + element.w / 2, element.y + element.h / 2];
  const corners = [[frame.x, frame.y], [frame.x + frame.w, frame.y], [frame.x, frame.y + frame.h], [frame.x + frame.w, frame.y + frame.h]].map(([x, y]) => [cx + (x! - cx) * cos - (y! - cy) * sin, cy + (x! - cx) * sin + (y! - cy) * cos] as const);
  const round = (value: number): number => Math.round(value * 1000) / 1000;
  const [left, top] = [round(Math.min(...corners.map(([x]) => x))), round(Math.min(...corners.map(([, y]) => y)))];
  return { x: left, y: top, w: round(Math.max(...corners.map(([x]) => x)) - left), h: round(Math.max(...corners.map(([, y]) => y)) - top) };
}

/**
 * A comment on a layer, its pin dropped at `point` on element `target`: the part it is on now (`null`: the whole
 * drawing). `undefined` when this is not such a move, and the pin goes where any pin would.
 */
export function droppedPart(location: JsonRecord | undefined, target: string | undefined, point: Point): string | null | undefined {
  const { part, ids } = (location ?? {}) as { part?: unknown; ids?: unknown };
  if (typeof part !== 'string' || partLayer(part) === null || !Array.isArray(ids) || ids[0] !== target || target === undefined) return undefined;
  const drawing = layeredDrawing(useBoard.getState().byId.get(target as BoardElement['id']));
  if (!drawing) return undefined;
  const layer = topLayerAt(drawing, point, hitSlop('mouse', useCamera.getState().camera.zoom));
  return layer ? addressOf(drawing.element, layer.id) : null;
}
