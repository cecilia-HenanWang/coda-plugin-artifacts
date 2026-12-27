// 已修改（Coda Artifacts）：新增文件。见 vendor/open-artifacts/CHANGES.md。
/**
 * 选中插图那一条上「画风」点开的一层：七张当场画的小图，点了就换，撤销一步退回。
 */

import { useEffect, useState } from 'react';
import { drawingLookRenderer, imageDrawingLook, type DrawingStyle, type ElementId, type ImageElement } from '@openartifactsai/whiteboard-core';
import { drawnImagePen, drawnImageSrcForLook, drawnImageSrcForPen } from '../export/drawn-svg.ts';
import { patchElements } from '../services/actions.ts';
import { lookRequestKey, requestDrawingLook, retainDrawingLook, type LookRequest } from '../services/drawing-looks.ts';
import { useBoard } from '../state/board.ts';
import { useColorScheme } from '../state/theme.ts';

const NAMES: Readonly<Record<DrawingStyle, string>> = { plain: '原样', watercolor: '水彩', marker: '马克笔', draft: '草稿', comic: '漫画', blueprint: '蓝图', paper: '纸' };
const ORDER: readonly DrawingStyle[] = ['plain', 'watercolor', 'marker', 'draft', 'comic', 'blueprint', 'paper'];

function Thumb({ image, look }: { image: ImageElement; look: DrawingStyle }) {
  const scheme = useColorScheme();
  const pen = drawnImagePen(scheme);
  const raster = drawingLookRenderer(look) === 'raster';
  const [painted, setPainted] = useState<string>();
  useEffect(() => {
    if (!raster) return undefined;
    const request: LookRequest = { src: image.src, look: look as LookRequest['look'], scheme, w: image.w, h: image.h, scale: 192 / Math.max(image.w, image.h) };
    const release = retainDrawingLook(lookRequestKey(request).key);
    let gone = false;
    void requestDrawingLook(request).then((url) => {
      if (!gone) setPainted(url);
    });
    return () => {
      gone = true;
      release();
    };
  }, [image.src, image.w, image.h, look, raster, scheme]);
  const src = raster ? painted : look === 'plain' ? drawnImageSrcForPen(image.src, pen) : drawnImageSrcForLook(image.src, look, pen);
  return src === undefined ? null : <img src={src} alt="" draggable={false} />;
}

export function Looks({ id }: { id: ElementId }) {
  const image = useBoard((state) => state.byId.get(id));
  if (image?.type !== 'image') return null;
  const now = imageDrawingLook(image) ?? 'plain';
  return (
    <div className="wb-looks" role="group" aria-label="画风">
      {ORDER.map((look) => (
        <button key={look} type="button" data-look={look} aria-pressed={look === now} onClick={() => void patchElements([id], (element) => (element.type === 'image' && look !== now ? { ...element, style: look } : element), { label: '画风' })}>
          <span className="wb-looks-shot"><Thumb image={image} look={look} /></span>
          <span>{NAMES[look]}</span>
        </button>
      ))}
    </div>
  );
}
