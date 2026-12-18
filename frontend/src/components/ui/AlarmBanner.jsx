import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';

function formatUtcTime(ms) {
  if (!ms) return '--:--:-- UTC';
  const d = new Date(ms);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss} UTC`;
}

const ALARM_KEYS = [
  { key: 'flame', label: 'FLAME' },
  { key: 'gasAlert', label: 'GAS ALERT' },
  { key: 'tiltAlert', label: 'TILT ALERT' },
  { key: 'mq2', label: 'MQ-2 GAS' },
  { key: 'mq5', label: 'MQ-5 GAS' },
  { key: 'mq6', label: 'MQ-6 GAS' },
  { key: 'mq7', label: 'MQ-7 CO' },
  { key: 'mq9', label: 'MQ-9 GAS' },
  { key: 'mq135', label: 'MQ-135 AQI' },
];

/**
 * Thin full-width red banner shown at the top whenever flame or any MQ gas sensor
 * is active. Records the timestamp each alarm started. No flashing glow.
 */
export default function AlarmBanner({ sensors }) {
  const [startedAt, setStartedAt] = useState({});

  const activeFlags = ALARM_KEYS.map((item) => ({
    ...item,
    active: sensors?.[item.key] === true,
  }));
  const activeKey = activeFlags.map((a) => (a.active ? '1' : '0')).join('');

  useEffect(() => {
    setStartedAt((prev) => {
      const now = Date.now();
      const next = {};
      let changed = false;
      for (const item of ALARM_KEYS) {
        const isActive = sensors?.[item.key] === true;
        const val = isActive ? prev[item.key] ?? now : null;
        next[item.key] = val;
        if (val !== (prev[item.key] ?? null)) changed = true;
      }
      return changed ? next : prev;
    });
  }, [activeKey, sensors]);

  const active = activeFlags.filter((a) => a.active);
  if (active.length === 0) return null;

  const earliest = Math.min(...active.map((a) => startedAt[a.key] || Date.now()));

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--danger)] bg-[var(--alert-bg)] px-3 py-1.5 text-xs text-[var(--alert-text)]"
    >
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--danger)]" strokeWidth={1.5} aria-hidden="true" />
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--danger)]">
          HAZARD ALARM
        </span>
        <span className="font-mono text-[11px] text-[var(--text)]">
          {active.map((a) => a.label).join(' · ')}
        </span>
      </div>
      <div className="font-mono text-[11px] tabular-nums text-[var(--alert-text)]">
        STARTED {formatUtcTime(earliest)}
      </div>
    </div>
  );
}
