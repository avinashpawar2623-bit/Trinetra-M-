import { STALE_STATUS_MS } from '../../config/constants';
import { formatAge, isRoverOnline } from '../../lib/levels';

/**
 * Thin warning bar shown when the rover hasn't reported within the link-mode threshold.
 * Uses flat styling (no backdrop-blur, no glowing animations).
 */
export default function ConnectionBanner({ status, loading, now, staleMs = STALE_STATUS_MS, linkMode = 'WIFI' }) {
  if (loading || isRoverOnline(status, now, staleMs)) return null;

  let detail;
  if (!status || status.lastSeen === null || status.lastSeen === undefined) {
    detail = 'Awaiting initial telemetry packet.';
  } else if (status.connected === false) {
    detail = `Rover reports disconnected. Last packet ${formatAge(now - status.lastSeen)}.`;
  } else {
    detail = `No telemetry for ${formatAge(now - status.lastSeen).replace(' ago', '')} (${linkMode} timeout ${Math.round(staleMs / 1000)}s).`;
  }

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--warn)]/60 bg-[var(--warn-bg)] px-3 py-1 font-mono text-[11px] text-[var(--warn-text)]"
    >
      <div className="flex items-center gap-2">
        <span className="inline-block h-2 w-2 shrink-0 bg-[var(--warn)]" aria-hidden="true" />
        <span className="font-semibold uppercase tracking-[0.08em] text-[var(--warn)]">LINK STALE</span>
        <span>{detail}</span>
      </div>
    </div>
  );
}
