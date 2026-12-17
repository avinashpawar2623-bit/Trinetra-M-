import Panel from '../ui/Panel';
import StatusTag from '../ui/StatusTag';
import StatusBadge from './StatusBadge';

/**
 * Link + Flame hazard matrix card.
 * MQ gas channels are rendered in GasArrayPanel.
 */
export default function GasFlamePanel({ sensors, online }) {
  const invert = (v) => (v === null || v === undefined ? null : !v);
  const fireDetected = sensors?.flame === true;

  return (
    <Panel
      title="Link & Flame Matrix"
      alert={fireDetected}
      meta={
        <StatusTag
          status={fireDetected ? 'alarm' : online ? 'nominal' : 'unknown'}
          label={fireDetected ? 'FIRE ALARM' : online ? 'NOMINAL' : 'STANDBY'}
        />
      }
    >
      <div className="space-y-2">
        {fireDetected && (
          <div
            role="alert"
            className="border border-[var(--line)] border-l-2 border-l-[var(--danger)] bg-[var(--alert-bg)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--alert-text)]"
          >
            FLAME SENSOR TRIGGERED — AUTONOMOUS SUPPRESSION ENGAGED
          </div>
        )}

        <div className="grid gap-1.5 sm:grid-cols-2">
          <StatusBadge label="Telemetry link" ok={online} okText="ONLINE" alertText="OFFLINE" />
          <StatusBadge label="Flame sensor" ok={invert(sensors?.flame)} okText="CLEAR" alertText="ALARM" />
        </div>
      </div>
    </Panel>
  );
}
