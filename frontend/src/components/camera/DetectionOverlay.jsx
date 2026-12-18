import { useEffect, useRef, useState } from 'react';
import { colorForLabel } from '../../lib/detections';

/**
 * Canvas overlay that draws crisp 1px bounding boxes with monospace labels.
 * bbox = [x, y, w, h] in source-frame pixels (frameWidth x frameHeight).
 */
export default function DetectionOverlay({ objects, frameWidth, frameHeight, fitMode = 'contain' }) {
  const canvasRef = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!parent) return undefined;

    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(parent);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !size.width || !size.height) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(size.width * dpr);
    canvas.height = Math.round(size.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);

    if (!objects?.length || !frameWidth || !frameHeight) return;

    const scale =
      fitMode === 'cover'
        ? Math.max(size.width / frameWidth, size.height / frameHeight)
        : Math.min(size.width / frameWidth, size.height / frameHeight);
    const offsetX = (size.width - frameWidth * scale) / 2;
    const offsetY = (size.height - frameHeight * scale) / 2;
    const fontSize = Math.max(10, Math.min(13, size.width / 52));

    ctx.lineWidth = 1;
    ctx.font = `600 ${fontSize}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textBaseline = 'top';

    for (const { label, confidence, bbox } of objects) {
      if (!Array.isArray(bbox) || bbox.length !== 4) continue;
      const [x, y, w, h] = bbox;
      if (w <= 0 || h <= 0) continue;
      const dx = Math.round(offsetX + x * scale) + 0.5;
      const dy = Math.round(offsetY + y * scale) + 0.5;
      const dw = w * scale;
      const dh = h * scale;
      const color = colorForLabel(label);

      ctx.strokeStyle = color;
      ctx.strokeRect(dx, dy, dw, dh);

      const text = `${label} ${Math.round((confidence || 0) * 100)}%`;
      const padX = 4;
      const tagH = fontSize + 4;
      const tagW = ctx.measureText(text).width + padX * 2;
      const tagY = dy - tagH >= offsetY ? dy - tagH : dy;

      ctx.fillStyle = color;
      ctx.fillRect(dx - 0.5, tagY, tagW, tagH);
      ctx.fillStyle = '#0A0C0E';
      ctx.fillText(text, dx - 0.5 + padX, tagY + 2);
    }
  }, [objects, frameWidth, frameHeight, size, fitMode]);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" />;
}
