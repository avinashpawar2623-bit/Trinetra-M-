import Panel from '../ui/Panel';
import DistanceGauge from './DistanceGauge';

export default function DistancePanel({ sensors, history = {}, stats = {} }) {
  return (
    <Panel title="Ultrasonic Ranging" meta="HC-SR04 · 0–400 cm">
      <div className="space-y-4">
        <DistanceGauge
          label="Front array"
          value={sensors?.distanceFront ?? null}
          history={history.distanceFront}
          stats={stats.distanceFront}
        />
        <div className="border-t border-[var(--line)] pt-3">
          <DistanceGauge
            label="Rear array"
            value={sensors?.distanceRear ?? null}
            history={history.distanceRear}
            stats={stats.distanceRear}
          />
        </div>
      </div>
    </Panel>
  );
}
