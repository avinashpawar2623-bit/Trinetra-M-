import { useState } from 'react';
import { NO_ECHO } from '../../config/constants';
import { distanceLevel, temperatureLevel } from '../../lib/levels';

const SWATCH = {
  normal: 'bg-[var(--ok)]',
  warning: 'bg-[var(--warn)]',
  danger: 'bg-[var(--danger)]',
  unknown: 'bg-[var(--muted)]',
};

function formatDistance(v) {
  if (v === NO_ECHO) return 'no echo';
  if (typeof v === 'number') return `${v.toFixed(0)} cm`;
  return '--';
}

function Row({ level, label, value }) {
  return (
    <li className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-1.5">
        <span className={`h-2 w-2 shrink-0 rounded-[1px] ${SWATCH[level]}`} />
        {label}
      </span>
      <span className="font-mono tabular-nums text-[var(--text)]">{value}</span>
    </li>
  );
}

/** What each 3D visual means, with live values. Open by default only on wide screens. */
export default function Rover3DLegend({ sensors, online, detectionCount }) {
  const [open, setOpen] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 1280);
  const s = sensors || {};
  const flag = (v) => (v === true ? 'danger' : v === false ? 'normal' : 'unknown');
  const flagText = (v, on) => (v === true ? on : v === false ? 'clear' : '--');
  const gasText = (v, pct) => {
    const base = flagText(v, 'GAS');
    return typeof pct === 'number' ? `${base} · ${pct.toFixed(0)}%` : base;
  };
  const temp = s.temperature ?? null;
  const alarm = s.flame === true || s.mq2 === true || s.mq6 === true;

  return (
    <div className="absolute bottom-2 left-2 z-10 max-w-[16rem] text-[11px] text-[var(--text)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="mb-1 rounded-[2px] border border-[var(--line)] bg-[var(--panel)] px-2 py-0.5 font-mono text-[11px] font-medium hover:border-[var(--accent)]"
        aria-expanded={open}
      >
        {open ? 'Hide legend' : 'Legend'}
      </button>
      {open && (
        <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel)] p-2.5">
          <ul className="space-y-1">
            <Row level={online ? 'normal' : 'danger'} label="Status LED / lights" value={online ? 'online' : 'offline'} />
            <Row level={alarm ? 'warning' : 'normal'} label="Amber beacon" value={alarm ? 'ON' : 'off'} />
            <Row level={flag(s.flame)} label="Flame emitter" value={flagText(s.flame, 'FIRE')} />
            <Row level={flag(s.mq2)} label="Smoke (MQ-2)" value={gasText(s.mq2, s.mq2Pct)} />
            <Row level={flag(s.mq6)} label="Smoke (MQ-6)" value={gasText(s.mq6, s.mq6Pct)} />
            <Row level={distanceLevel(s.distanceFront ?? null)} label="Front ultrasonic" value={formatDistance(s.distanceFront)} />
            <Row level={distanceLevel(s.distanceRear ?? null)} label="Rear ultrasonic" value={formatDistance(s.distanceRear)} />
            <Row level={temperatureLevel(temp)} label="Thermal tint" value={temp === null ? '--' : `${temp.toFixed(1)}°C`} />
            <Row
              level={detectionCount ? 'warning' : 'unknown'}
              label="Detection markers"
              value={detectionCount === null ? 'stale' : detectionCount}
            />
          </ul>
          <p className="mt-2 border-t border-[var(--line)] pt-1.5 font-mono text-[10px] text-[var(--muted)]">
            Click sensor/marker · drag orbit · scroll zoom
          </p>
        </div>
      )}
    </div>
  );
}
