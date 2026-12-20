import { AlertTriangle } from 'lucide-react';
import Panel from '../ui/Panel';
import StatusTag from '../ui/StatusTag';
import DistanceGauge from './DistanceGauge';
import { NO_ECHO } from '../../config/constants';

function formatTof(value) {
  if (value === NO_ECHO) return 'NO ECHO';
  if (typeof value === 'number' && Number.isFinite(value)) return `${value.toFixed(0)} cm`;
  return '--';
}

function FusedCard({ label, fused }) {
  const cm =
    typeof fused?.cm === 'number'
      ? fused.cm
      : typeof fused?.distance_cm === 'number'
        ? fused.distance_cm
        : null;
  const source = fused?.source || null;
  const disagree = fused?.disagree === true;

  return (
    <div
      className={`rounded-[2px] border px-2.5 py-1.5 ${
        disagree
          ? 'border-[var(--warn)] bg-[var(--warn-bg,var(--panel-2))]'
          : 'border-[var(--line)] bg-[var(--panel-2)]'
      }`}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="block text-[10px] uppercase text-[var(--muted)]">{label}</span>
        {disagree && (
          <span className="inline-flex items-center gap-0.5 font-mono text-[9px] font-semibold uppercase text-[var(--warn)]">
            <AlertTriangle className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
            DISAGREE
          </span>
        )}
      </div>
      <div className="mt-0.5 flex items-baseline justify-between gap-2">
        <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text)]">
          {cm !== null ? `${cm.toFixed(1)} cm` : '--'}
        </span>
        {source && (
          <span className="truncate font-mono text-[9px] uppercase text-[var(--muted)]">
            {source}
          </span>
        )}
      </div>
    </div>
  );
}

export default function DistancePanel({ sensors, history = {}, stats = {} }) {
  const tofOk = sensors?.tofOk;
  const frontDisagree = sensors?.distFrontFused?.disagree === true;
  const rearDisagree = sensors?.distRearFused?.disagree === true;

  return (
    <Panel
      title="Ranging Array"
      alert={frontDisagree || rearDisagree}
      meta={
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] text-[var(--muted)]">HC-SR04 · VL53L1X · Fused</span>
          <StatusTag
            status={tofOk === true ? 'nominal' : tofOk === false ? 'warn' : 'unknown'}
            label={tofOk === true ? 'TOF OK' : tofOk === false ? 'TOF OFF' : 'TOF --'}
          />
        </div>
      }
    >
      <div className="space-y-4">
        <DistanceGauge
          label="Front HC-SR04"
          value={sensors?.distanceFront ?? null}
          history={history.distanceFront}
          stats={stats.distanceFront}
        />
        <div className="border-t border-[var(--line)] pt-3">
          <DistanceGauge
            label="Rear HC-SR04"
            value={sensors?.distanceRear ?? null}
            history={history.distanceRear}
            stats={stats.distanceRear}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 border-t border-[var(--line)] pt-3 font-mono text-xs">
          <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
            <span className="block text-[10px] uppercase text-[var(--muted)]">ToF Front (VL53L1X)</span>
            <span className="font-semibold tabular-nums text-[var(--text)]">
              {formatTof(sensors?.tofFrontCm)}
            </span>
          </div>
          <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
            <span className="block text-[10px] uppercase text-[var(--muted)]">ToF Rear (VL53L1X)</span>
            <span className="font-semibold tabular-nums text-[var(--text)]">
              {formatTof(sensors?.tofRearCm)}
            </span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 font-mono text-xs">
          <FusedCard label="Front Fused" fused={sensors?.distFrontFused} />
          <FusedCard label="Rear Fused" fused={sensors?.distRearFused} />
        </div>
        {(frontDisagree || rearDisagree) && (
          <p className="font-mono text-[10px] text-[var(--warn)]">
            Sensor disagreement detected between HC-SR04 and VL53L1X — verify clearance visually.
          </p>
        )}
      </div>
    </Panel>
  );
}
