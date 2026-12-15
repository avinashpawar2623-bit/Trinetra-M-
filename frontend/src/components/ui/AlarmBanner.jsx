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

/**
 * Thin full-width red banner shown at the top whenever flame or gas (MQ-2 / MQ-6)
 * is active. Records the timestamp each alarm started. No flashing glow.
 */
export default function AlarmBanner({ sensors }) {
  const flame = sensors?.flame === true;
  const mq2 = sensors?.mq2 === true;
  const mq6 = sensors?.mq6 === true;

  const [startedAt, setStartedAt] = useState({
    flame: null,
    mq2: null,
    mq6: null,
  });

  useEffect(() => {
    setStartedAt((prev) => {
      const next = {
        flame: flame ? prev.flame ?? Date.now() : null,
        mq2: mq2 ? prev.mq2 ?? Date.now() : null,
        mq6: mq6 ? prev.mq6 ?? Date.now() : null,
      };
      if (
        next.flame === prev.flame &&
        next.mq2 === prev.mq2 &&
        next.mq6 === prev.mq6
      ) {
        return prev;
      }
      return next;
    });
  }, [flame, mq2, mq6]);

  if (!flame && !mq2 && !mq6) return null;

  const active = [];
  if (flame) active.push({ name: 'FLAME', ts: startedAt.flame });
  if (mq2) active.push({ name: 'MQ-2 GAS', ts: startedAt.mq2 });
  if (mq6) active.push({ name: 'MQ-6 GAS', ts: startedAt.mq6 });

  const earliest = Math.min(...active.map((a) => a.ts || Date.now()));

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
          {active.map((a) => a.name).join(' · ')}
        </span>
      </div>
      <div className="font-mono text-[11px] tabular-nums text-[var(--alert-text)]">
        STARTED {formatUtcTime(earliest)}
      </div>
    </div>
  );
}
