/**
 * Status indicator: 8px square + monospace uppercase text label.
 * Never renders a pill or glowing badge.
 */
const STATUS_COLORS = {
  nominal: 'var(--ok)',
  ok: 'var(--ok)',
  normal: 'var(--ok)',
  warn: 'var(--warn)',
  warning: 'var(--warn)',
  alarm: 'var(--danger)',
  danger: 'var(--danger)',
  alert: 'var(--danger)',
  accent: 'var(--accent)',
  offline: 'var(--muted)',
  unknown: 'var(--muted)',
};

const DEFAULT_LABELS = {
  nominal: 'NOMINAL',
  ok: 'NOMINAL',
  normal: 'NOMINAL',
  warn: 'WARN',
  warning: 'WARN',
  alarm: 'ALARM',
  danger: 'ALARM',
  alert: 'ALARM',
  accent: 'ACTIVE',
  offline: 'OFFLINE',
  unknown: 'NO DATA',
};

export default function StatusTag({ status = 'unknown', label, className = '' }) {
  const color = STATUS_COLORS[status] || STATUS_COLORS.unknown;
  const text = label ?? DEFAULT_LABELS[status] ?? 'NO DATA';

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] tabular-nums ${className}`}
      style={{ color }}
    >
      <span
        className="inline-block h-2 w-2 shrink-0 rounded-[1px]"
        style={{ backgroundColor: color }}
        aria-hidden="true"
      />
      <span>{text}</span>
    </span>
  );
}
