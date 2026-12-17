import { GAS_THRESHOLDS } from '../../config/constants';
import { TONES, gasLevel } from '../../lib/levels';
import Panel from '../ui/Panel';
import StatusTag from '../ui/StatusTag';
import Sparkline from '../ui/Sparkline';

const MQ_CHANNELS = [
  { key: 'mq2', pctKey: 'mq2Pct', label: 'Gas (MQ-2)', target: 'LPG · Smoke' },
  { key: 'mq5', pctKey: 'mq5Pct', label: 'Gas (MQ-5)', target: 'Natural Gas · LPG' },
  { key: 'mq6', pctKey: 'mq6Pct', label: 'Gas (MQ-6)', target: 'LPG · Propane' },
  { key: 'mq7', pctKey: 'mq7Pct', label: 'Gas (MQ-7)', target: 'Carbon Monoxide' },
  { key: 'mq9', pctKey: 'mq9Pct', label: 'Gas (MQ-9)', target: 'CO · Combustible' },
  { key: 'mq135', pctKey: 'mq135Pct', label: 'Gas (MQ-135)', target: 'Air Quality · NH3' },
];

function GasChannelRow({ label, target, active, pct }) {
  const hasPct = typeof pct === 'number' && Number.isFinite(pct);
  const level = gasLevel(pct, active);
  const tone = TONES[level] || TONES.unknown;
  const statusType =
    active === true
      ? 'alarm'
      : level === 'warning'
        ? 'warn'
        : active === false || hasPct
          ? 'nominal'
          : 'unknown';
  const statusText =
    active === true ? 'ALARM' : active === false ? 'CLEAR' : hasPct ? tone.label : 'NO DATA';
  const barPct = hasPct ? Math.max(0, Math.min(100, pct)) : active === true ? 100 : 0;

  return (
    <div
      className={`space-y-1.5 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-2 ${
        active === true ? 'border-l-2 border-l-[var(--danger)]' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="block truncate text-xs font-medium text-[var(--text)]">{label}</span>
          <span className="block truncate font-mono text-[10px] text-[var(--muted)]">{target}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <span
            className="font-mono text-xs font-semibold tabular-nums"
            style={{ color: hasPct ? tone.color : 'var(--muted)' }}
          >
            {hasPct ? `${pct.toFixed(1)}%` : '--%'}
          </span>
          <StatusTag status={statusType} label={statusText} />
        </div>
      </div>

      {/* Sharp-edged 0-100% gas concentration bar with warning/danger threshold ticks */}
      <div
        className="relative h-1.5 w-full overflow-hidden rounded-[1px] border border-[var(--line)] bg-[var(--bg)]"
        role="meter"
        aria-label={`${label} concentration`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={hasPct ? pct : undefined}
      >
        <span
          className="absolute inset-y-0 z-10 w-px bg-[var(--warn)]/70"
          style={{ left: `${GAS_THRESHOLDS.warning}%` }}
          aria-hidden="true"
        />
        <span
          className="absolute inset-y-0 z-10 w-px bg-[var(--danger)]/70"
          style={{ left: `${GAS_THRESHOLDS.danger}%` }}
          aria-hidden="true"
        />
        <div
          className="h-full"
          style={{
            width: `${barPct}%`,
            backgroundColor: hasPct || active === true ? tone.color : 'transparent',
          }}
        />
      </div>
    </div>
  );
}

/**
 * Dedicated MQ Gas Sensor Array card (MQ-2, MQ-5, MQ-6, MQ-7, MQ-9, MQ-135)
 * showing live percentage readouts, threshold bars, and alarm status.
 */
export default function GasArrayPanel({ sensors, gasHistory = [] }) {
  const anyAlarm = MQ_CHANNELS.some((c) => sensors?.[c.key] === true);
  const anyWarn = MQ_CHANNELS.some(
    (c) => gasLevel(sensors?.[c.pctKey] ?? null, sensors?.[c.key]) === 'warning',
  );
  const anyData = MQ_CHANNELS.some(
    (c) =>
      (sensors?.[c.key] !== null && sensors?.[c.key] !== undefined) ||
      typeof sensors?.[c.pctKey] === 'number',
  );

  const headerStatus = anyAlarm ? 'alarm' : anyWarn ? 'warn' : anyData ? 'nominal' : 'unknown';
  const headerLabel = anyAlarm ? 'GAS ALARM' : anyWarn ? 'ELEVATED' : anyData ? 'NOMINAL' : 'NO DATA';

  return (
    <Panel
      title="MQ Gas Sensor Array"
      alert={anyAlarm}
      meta={
        <div className="flex items-center gap-2">
          <Sparkline
            samples={gasHistory}
            width={64}
            height={16}
            min={0}
            max={100}
            threshold={GAS_THRESHOLDS.warning}
            color={anyAlarm ? 'var(--danger)' : anyWarn ? 'var(--warn)' : 'var(--ok)'}
            label="Peak MQ gas 60s concentration"
          />
          <StatusTag status={headerStatus} label={headerLabel} />
        </div>
      }
    >
      <div className="space-y-2">
        {anyAlarm && (
          <div
            role="alert"
            className="border border-[var(--line)] border-l-2 border-l-[var(--danger)] bg-[var(--alert-bg)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--alert-text)]"
          >
            HAZARDOUS GAS THRESHOLD EXCEEDED
          </div>
        )}

        <div className="grid gap-1.5 sm:grid-cols-2">
          {MQ_CHANNELS.map((ch) => (
            <GasChannelRow
              key={ch.key}
              label={ch.label}
              target={ch.target}
              active={sensors?.[ch.key]}
              pct={sensors?.[ch.pctKey] ?? null}
            />
          ))}
        </div>
      </div>
    </Panel>
  );
}
