// 已修改（Coda Artifacts）：新增文件。见 vendor/open-artifacts/CHANGES.md。
/**
 * A layer of a drawing as a part a comment or a pointer can name (`location.part`): `layers/<the layer's id>`.
 * A layer is known by its id, and only while one layer has it: falling back to the order (as
 * {@link findDrawingLayer} does) would hand the words to the layer next door.
 */

import { decodeSvgDataUrl } from '../image-source.ts';
import type { BoardElement } from '../schema.ts';
import { drawingLayersOf, type DrawingLayer } from './layers.ts';

const PREFIX = 'layers/';
/** A longer address is not kept: the comment is on the whole drawing. */
const MAX_LAYER_PART_CHARS = 400;

/** The address of the layer with `id`; `%`, `/` and space are written as in a URL. `null` when it is too long to keep. */
export function layerPart(id: string): string | null {
  const part = PREFIX + id.replace(/%/g, '%25').replace(/\//g, '%2F').replace(/ /g, '%20');
  return part.length > MAX_LAYER_PART_CHARS ? null : part;
}

/** The layer id an address names, or `null` when it is not a layer's. */
export function partLayer(part: string): string | null {
  if (!part.startsWith(PREFIX) || part.length === PREFIX.length) return null;
  return part.slice(PREFIX.length).replace(/%20/g, ' ').replace(/%2F/g, '/').replace(/%25/g, '%');
}

/** The SVG text of an element that is a drawing, and its layers. */
export function elementLayers(element: BoardElement | undefined): { svg: string; layers: readonly DrawingLayer[] } | undefined {
  if (element?.type !== 'image') return undefined;
  const svg = decodeSvgDataUrl(element.src, true);
  const layers = svg === undefined ? undefined : drawingLayersOf(svg);
  return svg === undefined || layers === undefined ? undefined : { svg, layers };
}

/** The one layer of `element` with `id`; `undefined` when none or several have it. */
export function onlyLayer(element: BoardElement | undefined, id: string): { svg: string; layer: DrawingLayer } | undefined {
  const drawing = elementLayers(element);
  const same = drawing?.layers.filter((layer) => layer.id === id);
  return drawing && same?.length === 1 ? { svg: drawing.svg, layer: same[0]! } : undefined;
}

/** What the layer an address names draws, as written: what a comment on it is about. `null` when it cannot be told apart. */
export function layerDrawn(element: BoardElement | undefined, part: string): string | null {
  const id = partLayer(part);
  const found = id === null ? undefined : onlyLayer(element, id);
  return found ? found.svg.slice(found.layer.from, found.layer.to) : null;
}
