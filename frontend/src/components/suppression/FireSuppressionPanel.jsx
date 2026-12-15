import { useEffect, useRef, useState } from 'react';
import { deriveSuppression, observedRuntimeMs, reducePumpTimeline } from '../../lib/pump';
import Panel from '../ui/Panel';
import StatusTag from '../ui/StatusTag';
import Readout from '../ui/Readout';

function stamp(ms) {
  if (!ms) return '--';
  return new Date(ms).toLocaleTimeString();
}

function formatRun(ms) {
  if (ms === null || ms === undefined) return '--';
  const total = Math.floor(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

export default function FireSuppressionPanel({ sensors, link, now }) {
  const [timeline, setTimeline] = useState(null);
  const timelineRef = useRef(null);

  useEffect(() => {
    const next = reducePumpTimeline(timelineRef.current, { pump: sensors?.pump, link, now: Date.now() });
    timelineRef.current = next;
    setTimeline(next);
  }, [sensors, link]);

  const view = deriveSuppression({ sensors, link });
  const observed = observedRuntimeMs(timeline, now);
  const runtimeLabel = view.reportedRuntime !== null ? 'Reported runtime' : 'Observed this session';
  const isOn = view.pumpState === 'ON' || view.pumpState === 'ON (stale)';
  const runtime =
    view.reportedRuntime !== null
      ? `${view.reportedRuntime}s`
      : formatRun(isOn ? observed : null);

  const alert = view.fire === 'DETECTED';
  const statusType = view.system === 'ACTIVE' ? 'alarm' : view.system === 'SUPPRESSING' || view.system === 'FAULT' ? 'warn' : 'nominal';

  return (
    <Panel
      id="suppression"
      title="Fire Suppression"
      alert={alert}
      meta={<StatusTag status={statusType} label={view.system} />}
      aria-label="Fire suppression"
    >
      <div className="space-y-3">
        {alert && (
          <p
            className="border border-[var(--line)] border-l-2 border-l-[var(--danger)] bg-[var(--alert-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--alert-text)]"
            role="alert"
          >
            FIRE DETECTED — {isOn ? 'PUMP RUNNING' : 'AWAITING PUMP CONFIRMATION'}
          </p>
        )}

        <dl className="grid grid-cols-2 gap-2">
          <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
            <Readout label="Fire" size="sm" value={view.fire} tone={alert ? 'danger' : view.fire === 'CLEAR' ? 'ok' : 'unknown'} />
          </div>
          <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
            <Readout label="Pump" size="sm" value={view.pumpState} />
          </div>
          <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
            <Readout label="Last confirmed ON" size="sm" value={stamp(timeline?.lastOnAt)} />
          </div>
          <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
            <Readout label="Last confirmed OFF" size="sm" value={stamp(timeline?.lastOffAt)} />
          </div>
          <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
            <Readout label={runtimeLabel} size="sm" value={runtime} />
          </div>
          <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
            <Readout label="Telemetry" size="sm" value={view.fresh ? 'LIVE' : view.comms.toUpperCase()} />
          </div>
        </dl>
        <p className="font-mono text-[10px] text-[var(--muted)]">
          Automatic pump logic runs onboard. No remote pump command is sent from here.
        </p>
      </div>
    </Panel>
  );
}
