import { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { loadImage } from './studioApi';

type Props = { before: string; after: string; position: number; onChange: (position: number) => void };

export function ComparisonStage({ before, after, position, onChange }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [ratio, setRatio] = useState(1);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const dragging = useRef(false);

  useEffect(() => {
    let cancelled = false;
    loadImage(after).then((image) => {
      if (!cancelled) setRatio(image.naturalWidth / image.naturalHeight);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [after]);

  useEffect(() => {
    if (!host.current) return;
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);

  const width = Math.min(size.width, size.height * ratio);
  const height = width / ratio;
  const update = (event: React.PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (bounds.width > 0) onChange(Math.max(0, Math.min(100, (event.clientX - bounds.left) / bounds.width * 100)));
  };

  return (
    <div ref={host} className="flex h-full w-full items-center justify-center overflow-hidden">
      <div
        className="studio-compare-stage relative overflow-hidden shadow-sm cursor-ew-resize touch-none focus-visible:outline-[#c25e38]"
        style={{ width, height }}
        role="slider"
        tabIndex={0}
        aria-label="Сравнение оригинала и результата"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(position)}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          dragging.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          update(event);
        }}
        onPointerMove={(event) => { if (dragging.current) update(event); }}
        onPointerUp={() => { dragging.current = false; }}
        onLostPointerCapture={() => { dragging.current = false; }}
        onPointerCancel={() => { dragging.current = false; }}
        onKeyDown={(event) => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          if (event.key === 'Home') onChange(0);
          else if (event.key === 'End') onChange(100);
          else onChange(Math.max(0, Math.min(100, position + (event.key === 'ArrowRight' ? 5 : -5))));
        }}
      >
        <img src={after} alt="Результат" draggable={false} className="absolute inset-0 h-full w-full object-contain bg-[#ebe9e1] pointer-events-none" />
        <div className="absolute inset-0 pointer-events-none" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}>
          <img src={before} alt="Оригинал" draggable={false} className="absolute inset-0 h-full w-full object-contain bg-[#ebe9e1]" />
        </div>
        <div className="absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.35)] pointer-events-none" style={{ left: `${position}%` }}>
          <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full border border-[#e5e3da] bg-white text-[#2b2a27] shadow-md"><ArrowLeftRight size={17} /></div>
        </div>
      </div>
    </div>
  );
}
