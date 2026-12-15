import { useEffect, useRef, useState } from 'react';
import {
  deriveSuppression,
  observedRuntimeMs,
  reducePumpTimeline,
} from '../../lib/pump';
import Panel from '../ui/Panel';
import StatusTag from '../ui/StatusTag';
import Readout from '../ui/Readout';

function fmt(ms) {
  if (ms === null || ms === undefined) return '--';
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}m ${s % 60}s` : `${s}s`;
}

function stamp(ms) {
  if (!ms) return '--';
  return new Date(ms).toLocaleTimeString();
}

/**
 * Water Pump & Autonomous Fire Suppression telemetry panel.
 */
export default function WaterPumpCard({ sensors, link, now }) {
  const [timeline, setTimeline] = useState(null);
  const timelineRef = useRef(null);

  useEffect(() => {
    const next = reducePumpTimeline(timelineRef.current, {
      pump: sensors?.pump,
      link,
      now: Date.now(),
    });
    timelineRef.current = next;
    setTimeline(next);
  }, [sensors, link]);

  const view = deriveSuppression({ sensors, link });
  const fireDetected = view.fire === 'DETECTED';
  const fireClear = view.fire === 'CLEAR';
  const isOn = view.pumpState === 'ON' || view.pumpState === 'ON (stale)';
  const isOff = view.pumpState === 'OFF' || view.pumpState === 'OFF (stale)';
  const fault = sensors?.pumpFault === true;

  const observed = observedRuntimeMs(timeline, now);
  const runtimeMs =
    view.reportedRuntime !== null
      ? view.reportedRuntime * 1000
      : isOn
        ? observed
        : null;

  const runtimeLabel =
    view.reportedRuntime !== null ? 'Reported runtime' : 'Session runtime';

  const systemStatus = {
    ACTIVE: 'alarm',
    SUPPRESSING: 'warn',
    FAULT: 'warn',
    STANDBY: 'nominal',
  }[view.system] ?? 'unknown';

  return (
    <Panel
      title="Fire Suppression & Pump"
      alert={fireDetected || fault}
      meta={
        <div className="flex items-center gap-3">
          <StatusTag status={systemStatus} label={view.system} />
          <StatusTag
            status={view.fresh ? 'nominal' : 'warn'}
            label={view.fresh ? 'LIVE' : view.comms.toUpperCase()}
          />
        </div>
      }
    >
      <div className="space-y-3">
        {fireDetected && (
          <div
            role="alert"
            className="border border-[var(--line)] border-l-2 border-l-[var(--danger)] bg-[var(--alert-bg)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--alert-text)]"
          >
            FIRE DETECTED — {isOn ? 'SUPPRESSION PUMP RUNNING' : 'AWAITING PUMP CONFIRMATION'}
          </div>
        )}

        {fireClear && isOn && (
          <div className="border border-[var(--line)] border-l-2 border-l-[var(--warn)] bg-[var(--warn-bg)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--warn-text)]">
            FIRE CLEAR — PUMP STILL RUNNING, VERIFY ROVER
          </div>
        )}

        {fault && (
          <div
            role="alert"
            className="border border-[var(--line)] border-l-2 border-l-[var(--danger)] bg-[var(--alert-bg)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--alert-text)]"
          >
            PUMP FAULT REPORTED BY ROVER
          </div>
        )}

        <div className="flex items-center justify-between gap-3 border border-[var(--line)] bg-[var(--panel-2)] px-3 py-2.5">
          <div className="flex items-center gap-2.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-[1px]"
              style={{
                backgroundColor: isOn ? 'var(--accent)' : isOff ? 'var(--muted)' : 'var(--line)',
              }}
              aria-hidden="true"
            />
            <div>
              <p
                className="font-mono text-sm font-semibold tracking-[0.06em]"
                style={{ color: isOn ? 'var(--accent)' : 'var(--text)' }}
              >
                {isOn ? 'PUMP RUNNING' : isOff ? 'PUMP IDLE' : 'NO TELEMETRY'}
              </p>
              <p className="font-mono text-[11px] tabular-nums text-[var(--muted)]">
                {isOn
                  ? `Active ${fmt(runtimeMs)}`
                  : isOff
                    ? `Last ON ${stamp(timeline?.lastOnAt)}`
                    : 'Awaiting pump status'}
              </p>
            </div>
          </div>
          {fireDetected && !isOn && (
            <span className="font-mono text-[10px] uppercase text-[var(--warn)]">
              UNCONFIRMED
            </span>
          )}
        </div>

        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
            <Readout
              label="Fire sensor"
              size="sm"
              value={view.fire}
              tone={fireDetected ? 'danger' : fireClear ? 'ok' : 'unknown'}
            />
          </div>
          <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
            <Readout label="Pump state" size="sm" value={view.pumpState} />
          </div>
          <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
            <Readout label={runtimeLabel} size="sm" value={fmt(runtimeMs)} />
          </div>
          <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
            <Readout label="Last ON" size="sm" value={stamp(timeline?.lastOnAt)} />
          </div>
          <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
            <Readout label="Last OFF" size="sm" value={stamp(timeline?.lastOffAt)} />
          </div>
        </dl>

        <p className="font-mono text-[10px] text-[var(--muted)]">
          Autonomous onboard suppression. Telemetry read-only.
        </p>
      </div>
    </Panel>
  );
}
