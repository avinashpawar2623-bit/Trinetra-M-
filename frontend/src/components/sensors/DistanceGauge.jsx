import { DISTANCE_MAX_CM, DISTANCE_THRESHOLDS, NO_ECHO } from '../../config/constants';
import { TONES, distanceLevel } from '../../lib/levels';
import Sparkline from '../ui/Sparkline';

const TICKS = [0, 100, 200, 300, 400];

/**
 * Thin, sharp-edged ultrasonic range bar with real scale tick marks,
 * threshold markers, session min/max, and 60s sparkline.
 */
export default function DistanceGauge({ label, value, history = [], stats }) {
  const isNoEcho = value === NO_ECHO;
  const isMissing = value === null || value === undefined;
  const level = distanceLevel(value);
  const tone = TONES[level];

  const pct =
    !isNoEcho && !isMissing
      ? Math.max(0, Math.min(100, (value / DISTANCE_MAX_CM) * 100))
      : 0;

  const warnPct = (DISTANCE_THRESHOLDS.warning / DISTANCE_MAX_CM) * 100;
  const dangerPct = (DISTANCE_THRESHOLDS.danger / DISTANCE_MAX_CM) * 100;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="text-xs font-medium text-[var(--text)]">{label}</span>
            <span className="font-mono text-[10px] text-[var(--muted)]">
              WARN &lt;{DISTANCE_THRESHOLDS.warning} · CRIT &lt;{DISTANCE_THRESHOLDS.danger} cm
            </span>
          </div>
          {stats && (
            <div className="font-mono text-[10px] tabular-nums text-[var(--muted)]">
              MIN {stats.min.toFixed(1)} · MAX {stats.max.toFixed(1)} cm
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          <Sparkline
            samples={history}
            width={84}
            height={22}
            min={0}
            max={DISTANCE_MAX_CM}
            threshold={DISTANCE_THRESHOLDS.warning}
            color={tone.color}
            label={`${label} 60s range`}
          />
          {isNoEcho ? (
            <span className="border border-[var(--line)] bg-[var(--panel-2)] px-1.5 py-0.5 font-mono text-[11px] uppercase text-[var(--muted)]">
              NO ECHO
            </span>
          ) : isMissing ? (
            <span className="font-mono text-sm tabular-nums text-[var(--muted)]">-- cm</span>
          ) : (
            <span className="font-mono text-base font-semibold tabular-nums" style={{ color: tone.color }}>
              {value.toFixed(1)} <span className="text-[11px] font-normal text-[var(--muted)]">cm</span>
            </span>
          )}
        </div>
      </div>

      {/* Sharp-edged linear gauge with threshold ticks */}
      <div className="relative">
        <div
          className="relative h-2 w-full overflow-hidden rounded-[1px] border border-[var(--line)] bg-[var(--bg)]"
          role="meter"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={DISTANCE_MAX_CM}
          aria-valuenow={typeof value === 'number' ? value : undefined}
        >
          {/* Threshold vertical tick lines */}
          <span
            className="absolute inset-y-0 z-10 w-px bg-[var(--danger)]/70"
            style={{ left: `${dangerPct}%` }}
            aria-hidden="true"
          />
          <span
            className="absolute inset-y-0 z-10 w-px bg-[var(--warn)]/70"
            style={{ left: `${warnPct}%` }}
            aria-hidden="true"
          />

          {isNoEcho ? (
            <div className="h-full w-full bg-[var(--panel-2)] opacity-60" />
          ) : (
            <div
              className="h-full"
              style={{ width: `${pct}%`, backgroundColor: tone.color }}
            />
          )}
        </div>

        {/* Scale ticks */}
        <div className="mt-1 flex justify-between font-mono text-[9px] tabular-nums text-[var(--muted)]">
          {TICKS.map((t) => (
            <span key={t} className="flex flex-col items-center">
              <span className="mb-0.5 h-1 w-px bg-[var(--line)]" aria-hidden="true" />
              {t}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
