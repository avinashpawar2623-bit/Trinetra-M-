import Panel from '../ui/Panel';
import StatusTag from '../ui/StatusTag';
import Sparkline from '../ui/Sparkline';
import StatusBadge from './StatusBadge';

/**
 * Hazard + connection status panel.
 * No emojis, no glow, no pulse. Affected panel receives a 2px red left border.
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
            max={1}
            color={gasDetected ? 'var(--danger)' : 'var(--ok)'}
            label="Gas 60s state"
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
          <StatusBadge label="Gas (MQ-2)" ok={invert(sensors?.mq2)} okText="CLEAR" alertText="ALARM" />
          <StatusBadge label="Gas (MQ-6)" ok={invert(sensors?.mq6)} okText="CLEAR" alertText="ALARM" />
        </div>
      </div>
    </Panel>
  );
}
