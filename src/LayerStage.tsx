import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { loadImage } from './studioApi';

export type LayerViewItem = {
  id: string;
  mediaId: string;
  label: string;
  visible: boolean;
  offsetX: number;
  offsetY: number;
};

type Props = {
  layers: LayerViewItem[];
  resolvedUrls: Record<string, string>;
  baseUrl: string;
  activeId: string | null;
  onSelect: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
};

type AlphaMask = { pixels: Uint8ClampedArray; width: number; height: number };

const isBackground = (layer: LayerViewItem) => layer.label === 'Фон комнаты';

async function makeMask(url: string): Promise<AlphaMask> {
  const image = await loadImage(url);
  const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Не удалось прочитать слой.');
  context.drawImage(image, 0, 0, width, height);
  return { pixels: context.getImageData(0, 0, width, height).data, width, height };
}

export function LayerStage({ layers, resolvedUrls, baseUrl, activeId, onSelect, onMove }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const masks = useRef(new Map<string, AlphaMask>());
  const loadingMasks = useRef(new Set<string>());
  const [ratio, setRatio] = useState(16 / 9);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const drag = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadImage(baseUrl).then((image) => {
      if (!cancelled) setRatio(image.naturalWidth / image.naturalHeight);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [baseUrl]);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const ids = new Set(layers.map((layer) => layer.mediaId));
    for (const id of masks.current.keys()) if (!ids.has(id)) masks.current.delete(id);
    for (const layer of layers) {
      const url = resolvedUrls[layer.mediaId];
      if (isBackground(layer) || !url || masks.current.has(layer.mediaId) || loadingMasks.current.has(layer.mediaId)) continue;
      loadingMasks.current.add(layer.mediaId);
      makeMask(url).then((mask) => masks.current.set(layer.mediaId, mask)).catch(() => {}).finally(() => loadingMasks.current.delete(layer.mediaId));
    }
  }, [layers, resolvedUrls]);

  const width = Math.max(0, Math.min(size.width, size.height * ratio));
  const height = width / ratio;

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !width || !height) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const foreground = layers.filter((layer) => layer.visible && !isBackground(layer));
    const selected = foreground.slice().reverse().find((layer) => {
      const mask = masks.current.get(layer.mediaId);
      if (!mask) return false;
      const px = Math.floor((x - layer.offsetX) * mask.width);
      const py = Math.floor((y - layer.offsetY) * mask.height);
      if (px < 0 || py < 0 || px >= mask.width || py >= mask.height) return false;
      return mask.pixels[(py * mask.width + px) * 4 + 3] >= 16;
    }) || foreground.find((layer) => layer.id === activeId && !masks.current.has(layer.mediaId));

    if (!selected) return;
    event.stopPropagation();
    event.preventDefault();
    onSelect(selected.id);
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: selected.id, startX: x, startY: y, origX: selected.offsetX, origY: selected.offsetY };
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    onMove(current.id, current.origX + x - current.startX, current.origY + y - current.startY);
  }

  return (
    <div ref={host} className="relative flex h-full w-full items-center justify-center overflow-hidden">
      <div
        className="relative overflow-hidden select-none touch-none cursor-move studio-layer-stage"
        style={{ width, height, backgroundImage: 'repeating-conic-gradient(#dedbd0 0% 25%, #f5f4ef 0% 50%)', backgroundSize: '18px 18px' }}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
        onLostPointerCapture={() => { drag.current = null; }}
      >
        {layers.map((layer) => layer.visible && resolvedUrls[layer.mediaId] && (
          <img
            key={layer.id}
            src={resolvedUrls[layer.mediaId]}
            alt={layer.label}
            draggable={false}
            className={`absolute inset-0 h-full w-full pointer-events-none object-fill ${layer.id === activeId && !isBackground(layer) ? 'drop-shadow-[0_0_5px_rgba(194,94,56,0.65)]' : ''}`}
            style={{ transform: `translate(${layer.offsetX * 100}%, ${layer.offsetY * 100}%)` }}
          />
        ))}
      </div>
    </div>
  );
}

export async function composeLayerImage(layers: LayerViewItem[], resolvedUrls: Record<string, string>, baseUrl: string, mimeType: 'image/png' | 'image/jpeg') {
  const base = await loadImage(baseUrl);
  const canvas = document.createElement('canvas');
  canvas.width = base.naturalWidth;
  canvas.height = base.naturalHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Не удалось собрать изображение из слоёв.');
  if (mimeType === 'image/jpeg') {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  for (const layer of layers.filter((item) => item.visible)) {
    if (!resolvedUrls[layer.mediaId]) throw new Error('Дождитесь загрузки всех слоёв.');
    const image = await loadImage(resolvedUrls[layer.mediaId]);
    context.drawImage(image, layer.offsetX * canvas.width, layer.offsetY * canvas.height, canvas.width, canvas.height);
  }
  return canvas.toDataURL(mimeType, 0.94).split(',')[1];
}
