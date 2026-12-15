import Panel from '../ui/Panel';
import StatusTag from '../ui/StatusTag';
import Sparkline from '../ui/Sparkline';
import { TONES } from '../../lib/levels';

/**
 * Single telemetry metric panel with thin header, 60s sparkline,
 * threshold scale bar with ticks, and session min/max.
 */
export default function ClimateCard({
  title,
  value,
  unit,
  level,
  decimals = 1,
  min = 0,
  max = 100,
  threshold,
  thresholdLabel,
  history = [],
  stats,
}) {
  const tone = TONES[level] || TONES.unknown;
  const hasValue = value !== null && value !== undefined;
  const pct = hasValue ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;
  const threshPct =
    threshold !== undefined && threshold !== null
      ? Math.max(0, Math.min(100, ((threshold - min) / (max - min)) * 100))
      : null;

  return (
    <Panel
      title={title}
      alert={level === 'danger'}
      meta={<StatusTag status={tone.status} label={tone.label} />}
    >
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p
            className="font-mono text-3xl font-semibold leading-none tabular-nums"
            style={{ color: hasValue ? tone.color : 'var(--muted)' }}
          >
            {hasValue ? value.toFixed(decimals) : '--'}
            <span className="ml-1 text-sm font-normal text-[var(--muted)]">{unit}</span>
          </p>
          <div className="mt-1.5 flex flex-wrap gap-x-3 font-mono text-[10px] tabular-nums text-[var(--muted)]">
            <span>
              MIN {stats ? stats.min.toFixed(decimals) : '--'} · MAX {stats ? stats.max.toFixed(decimals) : '--'}
            </span>
            {thresholdLabel && <span>{thresholdLabel}</span>}
          </div>
        </div>

        <Sparkline
          samples={history}
          width={96}
          height={30}
          threshold={threshold}
          color={hasValue ? tone.color : 'var(--muted)'}
          label={`${title} 60s history`}
        />
      </div>

      {/* Thin sharp-edged bar gauge with tick marks */}
      <div className="mt-3">
        <div className="relative h-1.5 w-full rounded-[1px] border border-[var(--line)] bg-[var(--bg)]">
          {threshPct !== null && (
            <span
              className="absolute inset-y-0 z-10 w-px bg-[var(--warn)]"
              style={{ left: `${threshPct}%` }}
              aria-hidden="true"
            />
          )}
          <div
            className="h-full"
            style={{ width: `${pct}%`, backgroundColor: hasValue ? tone.color : 'transparent' }}
          />
        </div>
        <div className="mt-1 flex justify-between font-mono text-[9px] tabular-nums text-[var(--muted)]">
          <span>{min}{unit}</span>
          <span>{Math.round((min + max) / 2)}{unit}</span>
          <span>{max}{unit}</span>
        </div>
      </div>
    </Panel>
  );
}
