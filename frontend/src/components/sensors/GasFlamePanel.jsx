import { GAS_THRESHOLDS } from '../../config/constants';
import { TONES, gasLevel } from '../../lib/levels';
import Panel from '../ui/Panel';
import StatusTag from '../ui/StatusTag';
import Sparkline from '../ui/Sparkline';
import StatusBadge from './StatusBadge';

function GasChannelRow({ label, active, pct }) {
  const hasPct = typeof pct === 'number' && Number.isFinite(pct);
  const level = gasLevel(pct, active);
  const tone = TONES[level] || TONES.unknown;
  const statusType = active === true ? 'alarm' : level === 'warning' ? 'warn' : active === false || hasPct ? 'nominal' : 'unknown';
  const statusText = active === true ? 'ALARM' : active === false ? 'CLEAR' : hasPct ? tone.label : 'NO DATA';
  const barPct = hasPct ? Math.max(0, Math.min(100, pct)) : active === true ? 100 : 0;

  return (
    <div
      className={`space-y-1.5 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-2 ${
        active === true ? 'border-l-2 border-l-[var(--danger)]' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-medium text-[var(--text)]">{label}</span>
        <div className="flex items-center gap-2.5">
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
 * Hazard + connection status panel.
 * Displays MQ-2 / MQ-6 gas percentages alongside boolean alarm states.
 */
export default function GasFlamePanel({ sensors, online, gasHistory = [] }) {
  const invert = (v) => (v === null || v === undefined ? null : !v);
  const fireDetected = sensors?.flame === true;
  const gasDetected = sensors?.mq2 === true || sensors?.mq6 === true;
  const hazard = fireDetected || gasDetected;

  return (
    <Panel
      title="Hazard & Link Matrix"
      alert={hazard}
      meta={
        <div className="flex items-center gap-2">
          <Sparkline
            samples={gasHistory}
            width={64}
            height={16}
            min={0}
            max={100}
            threshold={GAS_THRESHOLDS.warning}
            color={gasDetected ? 'var(--danger)' : 'var(--ok)'}
            label="Gas 60s concentration"
          />
          <StatusTag
            status={fireDetected ? 'alarm' : gasDetected ? 'warn' : online ? 'nominal' : 'unknown'}
            label={fireDetected ? 'FIRE ALARM' : gasDetected ? 'GAS ALARM' : online ? 'NOMINAL' : 'STANDBY'}
          />
        </div>
      }
    >
      <div className="space-y-2">
        {(fireDetected || gasDetected) && (
          <div
            role="alert"
            className="border border-[var(--line)] border-l-2 border-l-[var(--danger)] bg-[var(--alert-bg)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--alert-text)]"
          >
            {fireDetected
              ? 'FLAME SENSOR TRIGGERED — AUTONOMOUS SUPPRESSION ENGAGED'
              : 'COMBUSTIBLE GAS THRESHOLD EXCEEDED (MQ-2 / MQ-6)'}
          </div>
        )}

        <div className="grid gap-1.5 sm:grid-cols-2">
          <StatusBadge label="Telemetry link" ok={online} okText="ONLINE" alertText="OFFLINE" />
          <StatusBadge label="Flame sensor" ok={invert(sensors?.flame)} okText="CLEAR" alertText="ALARM" />
          <GasChannelRow label="Gas (MQ-2)" active={sensors?.mq2} pct={sensors?.mq2Pct ?? null} />
          <GasChannelRow label="Gas (MQ-6)" active={sensors?.mq6} pct={sensors?.mq6Pct ?? null} />
        </div>
      </div>
    </Panel>
  );
}
