import Panel from '../ui/Panel';
import StatusTag from '../ui/StatusTag';
import DistanceGauge from './DistanceGauge';
import { NO_ECHO } from '../../config/constants';

function formatTof(value) {
  if (value === NO_ECHO) return 'NO ECHO';
  if (typeof value === 'number' && Number.isFinite(value)) return `${value.toFixed(0)} cm`;
  return '--';
}

export default function DistancePanel({ sensors, history = {}, stats = {} }) {
  const tofOk = sensors?.tofOk;
  return (
    <Panel
      title="Ranging Array"
      meta={
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] text-[var(--muted)]">HC-SR04 · VL53L1X</span>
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
      </div>
    </Panel>
  );
}
