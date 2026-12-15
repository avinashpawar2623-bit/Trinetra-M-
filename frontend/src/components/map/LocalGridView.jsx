import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import { ROVER3D } from '../../config/constants';
import { useTheme } from '../../hooks/useTheme';
import { latLonToLocalMeters } from '../../services/pose';

function getThemeColors(theme) {
  if (typeof document !== 'undefined') {
    const cs = getComputedStyle(document.documentElement);
    const read = (name, fallback) => cs.getPropertyValue(name).trim() || fallback;
    return {
      bg: read('--bg', theme === 'light' ? '#F2F4F7' : '#0A0C0E'),
      gridLine: read('--grid-line', theme === 'light' ? '#E2E8F0' : '#181E24'),
      axisLine: read('--axis-line', theme === 'light' ? '#94A3B8' : '#33404D'),
      text: read('--text', theme === 'light' ? '#11161C' : '#D5DCE3'),
      muted: read('--muted', theme === 'light' ? '#52606D' : '#7B8794'),
      accent: read('--accent', theme === 'light' ? '#0B749E' : '#4FB3D9'),
      accentRgb: theme === 'light' ? '11, 116, 158' : '79, 179, 217',
      ok: read('--ok', theme === 'light' ? '#177B4A' : '#3FBF7F'),
      warn: read('--warn', theme === 'light' ? '#A36100' : '#E0A030'),
      danger: read('--danger', theme === 'light' ? '#C22F28' : '#E5534B'),
    };
  }
  return {
    bg: '#0A0C0E', gridLine: '#181E24', axisLine: '#33404D',
    text: '#D5DCE3', muted: '#7B8794', accent: '#4FB3D9',
    accentRgb: '79, 179, 217', ok: '#3FBF7F', warn: '#E0A030', danger: '#E5534B',
  };
}

/**
 * Local 2D Metric Grid (Canvas 2D) in metres relative to `home`.
 * Renders grid lines, scale bar, north arrow, trail, ultrasonic obstacle points,
 * detection markers, and alarm markers. Supports pan, zoom, follow, and PNG export.
 */
const LocalGridView = forwardRef(function LocalGridView(
  {
    pose,
    lastKnown,
    trail,
    home,
    obstacles,
    detections,
    alarms,
    layers,
    follow,
    focusPoint,
  },
  ref,
) {
  const { theme } = useTheme();
  const canvasRef = useRef(null);
  const [pxPerMeter, setPxPerMeter] = useState(14);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef(null);

  useImperativeHandle(ref, () => ({
    resetView: () => {
      setPxPerMeter(14);
      setPan({ x: 0, y: 0 });
    },
    exportPng: () => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      return canvas.toDataURL('image/png');
    },
  }));

  const roverPose =
    pose?.lat !== null && pose?.lat !== undefined && pose?.lon !== null && pose?.lon !== undefined
      ? pose
      : lastKnown;

  // Center on rover when follow is active
  useEffect(() => {
    if (!follow || !roverPose || !home) return;
    const { x, y } = latLonToLocalMeters(roverPose.lat, roverPose.lon, home.lat, home.lon);
    setPan({ x: -x * pxPerMeter, y: y * pxPerMeter });
  }, [follow, roverPose, home, pxPerMeter]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const parent = canvas.parentElement;
    const width = parent?.clientWidth || 640;
    const height = parent?.clientHeight || 480;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const c = getThemeColors(theme);

    // Flat background
    ctx.fillStyle = c.bg;
    ctx.fillRect(0, 0, width, height);

    const cx = width / 2 + pan.x;
    const cy = height / 2 + pan.y;
    const toScreen = (mx, my) => ({
      sx: cx + mx * pxPerMeter,
      sy: cy - my * pxPerMeter,
    });

    // Grid spacing: choose 1m, 2m, 5m, 10m, 25m based on zoom
    const targetPx = 64;
    const rawStep = targetPx / pxPerMeter;
    const niceSteps = [0.5, 1, 2, 5, 10, 25, 50, 100];
    const stepM = niceSteps.find((s) => s >= rawStep) || 100;

    const minMx = -cx / pxPerMeter;
    const maxMx = (width - cx) / pxPerMeter;
    const minMy = (cy - height) / pxPerMeter;
    const maxMy = cy / pxPerMeter;

    // Grid lines
    ctx.lineWidth = 1;
    ctx.font = '10px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = c.muted;

    const startX = Math.floor(minMx / stepM) * stepM;
    for (let mx = startX; mx <= maxMx; mx += stepM) {
      const sx = Math.round(cx + mx * pxPerMeter) + 0.5;
      ctx.strokeStyle = Math.abs(mx) < 1e-6 ? c.axisLine : c.gridLine;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
      ctx.stroke();
      if (Math.abs(mx) > 1e-6) {
        ctx.fillText(`${mx}m`, sx + 3, 12);
      }
    }

    const startY = Math.floor(minMy / stepM) * stepM;
    for (let my = startY; my <= maxMy; my += stepM) {
      const sy = Math.round(cy - my * pxPerMeter) + 0.5;
      ctx.strokeStyle = Math.abs(my) < 1e-6 ? c.axisLine : c.gridLine;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(width, sy);
      ctx.stroke();
      if (Math.abs(my) > 1e-6) {
        ctx.fillText(`${my}m`, 4, sy - 3);
      }
    }

    // Home origin crosshair
    if (home) {
      const o = toScreen(0, 0);
      ctx.strokeStyle = c.ok;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(o.sx - 8, o.sy);
      ctx.lineTo(o.sx + 8, o.sy);
      ctx.moveTo(o.sx, o.sy - 8);
      ctx.lineTo(o.sx, o.sy + 8);
      ctx.stroke();
      ctx.fillStyle = c.ok;
      ctx.fillText('HOME (0,0)', o.sx + 10, o.sy - 4);
    }

    // Focus capture point (if ?lat&lon)
    if (focusPoint && home) {
      const lm = latLonToLocalMeters(focusPoint.lat, focusPoint.lon, home.lat, home.lon);
      const p = toScreen(lm.x, lm.y);
      ctx.strokeStyle = c.warn;
      ctx.strokeRect(p.sx - 5, p.sy - 5, 10, 10);
      ctx.fillStyle = c.warn;
      ctx.fillText('CAPTURE', p.sx + 8, p.sy + 3);
    }

    // Trail
    if (layers.trail && home && trail.length >= 2) {
      for (let i = 1; i < trail.length; i += 1) {
        const a = latLonToLocalMeters(trail[i - 1].lat, trail[i - 1].lon, home.lat, home.lon);
        const b = latLonToLocalMeters(trail[i].lat, trail[i].lon, home.lat, home.lon);
        const sa = toScreen(a.x, a.y);
        const sb = toScreen(b.x, b.y);
        const alpha = 0.2 + (i / trail.length) * 0.75;
        ctx.strokeStyle = `rgba(${c.accentRgb}, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sa.sx, sa.sy);
        ctx.lineTo(sb.sx, sb.sy);
        ctx.stroke();
      }
    }

    // Ultrasonic obstacle points
    if (layers.obstacles && home && obstacles.length > 0) {
      ctx.fillStyle = c.warn;
      for (const ob of obstacles) {
        const lm = latLonToLocalMeters(ob.lat, ob.lon, home.lat, home.lon);
        const p = toScreen(lm.x, lm.y);
        ctx.fillRect(p.sx - 2, p.sy - 2, 4, 4);
      }
    }

    // Alarm markers
    if (layers.alarms && home && alarms.length > 0) {
      for (const al of alarms) {
        const lm = latLonToLocalMeters(al.lat, al.lon, home.lat, home.lon);
        const p = toScreen(lm.x, lm.y);
        ctx.strokeStyle = c.danger;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(p.sx - 6, p.sy - 6);
        ctx.lineTo(p.sx + 6, p.sy + 6);
        ctx.moveTo(p.sx + 6, p.sy - 6);
        ctx.lineTo(p.sx - 6, p.sy + 6);
        ctx.stroke();
        ctx.fillStyle = c.danger;
        ctx.fillText(al.label, p.sx + 8, p.sy + 3);
      }
    }

    // Detection markers projected relative to current rover pose
    if (layers.detections && roverPose && home && detections?.objects?.length) {
      const roverLm = latLonToLocalMeters(roverPose.lat, roverPose.lon, home.lat, home.lon);
      const headingRad = ((roverPose.heading ?? 0) * Math.PI) / 180;
      const fw = detections.frameWidth || 640;
      const fovRad = (ROVER3D.cameraFovDeg * Math.PI) / 180;

      for (const obj of detections.objects) {
        const bbox = obj.bbox || [fw / 2, 0, 0, 0];
        const cxBox = bbox[0] + (bbox[2] || 0) / 2;
        const relX = cxBox > 0 ? cxBox / fw - 0.5 : 0;
        const bearing = headingRad + relX * fovRad;
        const rangeM = 2.5;
        const mx = roverLm.x + Math.sin(bearing) * rangeM;
        const my = roverLm.y + Math.cos(bearing) * rangeM;
        const p = toScreen(mx, my);
        const color = obj.label === 'person' ? c.danger : c.accent;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(p.sx - 4, p.sy - 4, 8, 8);
        ctx.fillStyle = color;
        ctx.fillText(`${obj.label}`, p.sx + 7, p.sy + 3);
      }
    }

    // Rover arrow
    if (roverPose && home) {
      const lm = latLonToLocalMeters(roverPose.lat, roverPose.lon, home.lat, home.lon);
      const p = toScreen(lm.x, lm.y);
      const angle = ((roverPose.heading ?? 0) * Math.PI) / 180;

      ctx.save();
      ctx.translate(p.sx, p.sy);
      ctx.rotate(angle);
      ctx.fillStyle = pose?.fix ? c.accent : c.muted;
      ctx.strokeStyle = c.bg;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(7, 8);
      ctx.lineTo(0, 4);
      ctx.lineTo(-7, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // North arrow (top-right)
    const nx = width - 28;
    const ny = 34;
    ctx.strokeStyle = c.text;
    ctx.fillStyle = c.text;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(nx, ny + 12);
    ctx.lineTo(nx, ny - 10);
    ctx.lineTo(nx - 4, ny - 3);
    ctx.moveTo(nx, ny - 10);
    ctx.lineTo(nx + 4, ny - 3);
    ctx.stroke();
    ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('N', nx - 3, ny - 14);

    // Scale bar (bottom-left)
    const barPx = stepM * pxPerMeter;
    const bx = 16;
    const by = height - 18;
    ctx.strokeStyle = c.text;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(bx, by - 4);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + barPx, by);
    ctx.lineTo(bx + barPx, by - 4);
    ctx.stroke();
    ctx.fillStyle = c.text;
    ctx.fillText(`${stepM} m`, bx, by - 8);
  }, [theme, pxPerMeter, pan, pose, roverPose, trail, home, obstacles, detections, alarms, layers, focusPoint]);

  return (
    <div
      className="crosshair-frame relative h-[440px] w-full overflow-hidden rounded-[2px] border border-[var(--line)] bg-[var(--bg)] sm:h-[520px]"
      style={{ cursor: 'grab' }}
      onWheel={(e) => {
        e.preventDefault();
        setPxPerMeter((z) => Math.max(2, Math.min(80, +(z * (e.deltaY < 0 ? 1.15 : 0.87)).toFixed(2))));
      }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
      }}
      onPointerMove={(e) => {
        if (!dragRef.current) return;
        setPan({ x: e.clientX - dragRef.current.x, y: e.clientY - dragRef.current.y });
      }}
      onPointerUp={(e) => {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        dragRef.current = null;
      }}
      onPointerCancel={() => {
        dragRef.current = null;
      }}
    >
      <span className="crosshair-tick crosshair-tl" aria-hidden="true" />
      <span className="crosshair-tick crosshair-tr" aria-hidden="true" />
      <span className="crosshair-tick crosshair-bl" aria-hidden="true" />
      <span className="crosshair-tick crosshair-br" aria-hidden="true" />
      <canvas ref={canvasRef} className="block h-full w-full" aria-label="Local 2D metric grid map" />
    </div>
  );
});

export default LocalGridView;
