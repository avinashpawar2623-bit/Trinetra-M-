/**
 * Monospace numeric/coordinate/ID readout with optional unit and sub-meta.
 */
const TONE_COLOR = {
  normal: 'var(--text)',
  ok: 'var(--ok)',
  warning: 'var(--warn)',
  warn: 'var(--warn)',
  danger: 'var(--danger)',
  alarm: 'var(--danger)',
  accent: 'var(--accent)',
  unknown: 'var(--muted)',
};

export default function Readout({
  label,
  value,
  unit,
  tone = 'normal',
  sub,
  size = 'md',
  className = '',
}) {
  const color = TONE_COLOR[tone] || TONE_COLOR.normal;
  const valClass =
    size === 'lg'
      ? 'text-2xl font-semibold'
      : size === 'sm'
        ? 'text-xs font-medium'
        : 'text-sm font-semibold';

  return (
    <div className={`min-w-0 ${className}`}>
      {label && (
        <div className="truncate text-[11px] font-medium text-[var(--muted)]">
          {label}
        </div>
      )}
      <div className="mt-0.5 flex items-baseline gap-1 font-mono tabular-nums" style={{ color }}>
        <span className={valClass}>{value ?? '--'}</span>
        {unit && <span className="text-[11px] font-normal text-[var(--muted)]">{unit}</span>}
      </div>
      {sub && (
        <div className="mt-0.5 truncate font-mono text-[10px] tabular-nums text-[var(--muted)]">
          {sub}
        </div>
      )}
    </div>
  );
}
