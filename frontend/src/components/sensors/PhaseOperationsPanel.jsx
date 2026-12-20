import { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  OctagonX,
  Play,
  RotateCcw,
  Square,
  AlertTriangle,
} from 'lucide-react';
import Panel from '../ui/Panel';
import StatusTag from '../ui/StatusTag';
import {
  acknowledgeAlert,
  fetchPiHealth,
  getPatrolLogCsvUrl,
  releaseEstopCommand,
  saveAlertSnapshotCommand,
  sendDriveCommand,
  sendLoraModeCommand,
  setPatrolState,
} from '../../lib/controlClient';
import { usePiConnection } from '../../hooks/usePiConnection';

const LORA_MODES = [
  { mode: 0, label: 'Off', desc: 'Manual / Dashboard only' },
  { mode: 4, label: 'Mode 4: Semi-Auto', desc: 'Assisted autonomy' },
  { mode: 5, label: 'Mode 5: Full Auto', desc: 'Autonomous patrol' },
];

const STRICT_REMOTE_LABELS = {
  0: '0 = Drive (Remote)',
  1: '1 = Arm (Remote)',
  2: '2 = Dashboard (ONLINE)',
};

const LIMITATION_DEFAULTS = [
  { key: 'cliff_sensor', label: 'Cliff sensor', fallback: 'NO' },
  { key: 'tank_level_sensor', label: 'Tank-level sensor', fallback: 'NO' },
  { key: 'o2_co2_h2s_nh3', label: 'O₂ / CO₂ / H₂S / NH₃ sensor', fallback: 'NO' },
  { key: 'ina219_scope', label: 'INA219 current/SoC', fallback: 'LIMITED (logic rail only)' },
];

function toneForFire(level) {
  const s = String(level ?? '').toUpperCase();
  if (s === 'HIGH' || s === 'CRITICAL' || s === 'ALARM' || s === 'FIRE') return 'alarm';
  if (s === 'MEDIUM' || s === 'ELEVATED' || s === 'WARN' || s === 'WARNING') return 'warn';
  if (s) return 'nominal';
  return 'unknown';
}

/**
 * Phase 1-6 Operations & Safety Panel:
 * - Strict mode separation (remote_mode 0/1/2 NEVER triggers autonomy)
 * - Dedicated LoRa Automation selector (POST /lora_mode {0|4|5})
 * - mode, mode_reason, hazard_step, fire_score/fire_level
 * - motion (status, recovery_step, obstacle_retries, yaw_drift_warn)
 * - vision (person_near, pick_seen, confirm_note)
 * - Active alerts list with ACK button (POST /alerts/{id}/ack)
 * - E-STOP / Release E-STOP, Gas Patrol Start/Stop, Download CSV, Save Alert Snapshot
 * - Hardware limitations from GET /health with explicit NO / LIMITED badges
 */
export default function PhaseOperationsPanel({ sensors }) {
  const { baseUrl } = usePiConnection();
  const [loraPending, setLoraPending] = useState(false);
  const [actionBusy, setActionBusy] = useState(null);
  const [actionMsg, setActionMsg] = useState(null);
  const [ackBusyId, setAckBusyId] = useState(null);
  const [health, setHealth] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function loadHealth() {
      try {
        const data = await fetchPiHealth();
        if (!cancelled) setHealth(data);
      } catch {
        if (!cancelled) setHealth(null);
      }
    }
    loadHealth();
    const timer = setInterval(loadHealth, 30_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [baseUrl]);

  function flashMsg(text, ok = true) {
    setActionMsg({ text, ok });
    setTimeout(() => {
      setActionMsg((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  }

  async function handleLoraMode(mode) {
    setLoraPending(true);
    try {
      const res = await sendLoraModeCommand(mode);
      flashMsg(res.ok ? `LoRa automation set to ${mode}` : `HTTP ${res.status} setting mode ${mode}`, res.ok);
    } catch {
      flashMsg('Failed to reach Pi /lora_mode', false);
    } finally {
      setLoraPending(false);
    }
  }

  async function handleEstop() {
    setActionBusy('estop');
    try {
      sendDriveCommand({ speed: 0, steer: 0, estop: true });
      flashMsg('E-STOP command dispatched', true);
    } finally {
      setActionBusy(null);
    }
  }

  async function handleReleaseEstop() {
    setActionBusy('release');
    try {
      const res = await releaseEstopCommand();
      flashMsg(res.ok ? 'E-STOP released' : `HTTP ${res.status} releasing E-STOP`, res.ok);
    } catch {
      flashMsg('Failed to reach Pi /estop/release', false);
    } finally {
      setActionBusy(null);
    }
  }

  async function handlePatrol(start) {
    setActionBusy(start ? 'patrol-start' : 'patrol-stop');
    try {
      const res = await setPatrolState(start);
      flashMsg(
        res.ok
          ? (start ? 'Gas patrol started' : 'Gas patrol stopped')
          : `HTTP ${res.status} updating patrol`,
        res.ok,
      );
    } catch {
      flashMsg(`Failed to reach Pi /patrol/${start ? 'start' : 'stop'}`, false);
    } finally {
      setActionBusy(null);
    }
  }

  async function handleSnapshot() {
    setActionBusy('snapshot');
    try {
      const res = await saveAlertSnapshotCommand();
      flashMsg(res.ok ? 'Alert snapshot saved on Pi' : `HTTP ${res.status} saving snapshot`, res.ok);
    } catch {
      flashMsg('Failed to reach Pi /snapshot/alert', false);
    } finally {
      setActionBusy(null);
    }
  }

  async function handleAck(alertId) {
    setAckBusyId(alertId);
    try {
      const res = await acknowledgeAlert(alertId);
      flashMsg(res.ok ? `Alert ${alertId} acknowledged` : `HTTP ${res.status} acking alert`, res.ok);
    } catch {
      flashMsg('Failed to reach Pi /alerts ack', false);
    } finally {
      setAckBusyId(null);
    }
  }

  const liveLoraMode = sensors?.loraAutoMode ?? null;
  const remoteMode = sensors?.remoteMode;
  const strictRemoteText =
    remoteMode !== null && remoteMode !== undefined
      ? (STRICT_REMOTE_LABELS[remoteMode] ?? `Mode ${remoteMode}`)
      : '--';

  const alerts = Array.isArray(sensors?.alerts) ? sensors.alerts : [];
  const motion = sensors?.motion;
  const vision = sensors?.vision;
  const fireScore = sensors?.fireScore;
  const fireLevel = sensors?.fireLevel;
  const patrolActive = sensors?.patrolActive === true;
  const estopActive = sensors?.estopActive === true;

  // Merge any limitations object reported by GET /health with static NO/LIMITED fallbacks
  const rawLimits =
    health?.limitations || health?.hardware_limitations || health?.capabilities || null;

  return (
    <Panel
      title="Operations, LoRa Automation & Safety"
      alert={estopActive || alerts.length > 0 || motion?.yaw_drift_warn === true}
      meta={
        <div className="flex flex-wrap items-center gap-2">
          <StatusTag
            status={estopActive ? 'alarm' : 'nominal'}
            label={estopActive ? 'E-STOP ACTIVE' : strictRemoteText}
          />
          {sensors?.mode != null && (
            <StatusTag status="accent" label={`MODE: ${String(sensors.mode).toUpperCase()}`} />
          )}
        </div>
      }
    >
      <div className="space-y-3">
        {/* Strict mode separation + Dedicated LoRa Automation selector */}
        <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
                LoRa Automation Selector (Separate from Remote / Dashboard Control)
              </p>
              <p className="font-mono text-[10px] text-[var(--muted)]">
                Dashboard control (remote_mode=2) never triggers autonomy.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="LoRa automation mode">
              {LORA_MODES.map((item) => {
                const active = liveLoraMode === item.mode;
                return (
                  <button
                    key={item.mode}
                    type="button"
                    disabled={loraPending}
                    aria-pressed={active}
                    title={item.desc}
                    onClick={() => handleLoraMode(item.mode)}
                    className={`rounded-[2px] border px-2.5 py-1 font-mono text-[11px] font-semibold ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                        : 'border-[var(--line)] bg-[var(--bg)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]'
                    } disabled:opacity-50`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
          {(sensors?.modeReason || sensors?.hazardStep != null) && (
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-[var(--line)] pt-1.5 font-mono text-[10px]">
              {sensors?.modeReason && (
                <span>
                  <span className="text-[var(--muted)]">Reason:</span>{' '}
                  <span className="text-[var(--text)]">{sensors.modeReason}</span>
                </span>
              )}
              {sensors?.hazardStep != null && (
                <span>
                  <span className="text-[var(--muted)]">Hazard step:</span>{' '}
                  <span className="text-[var(--warn)]">{String(sensors.hazardStep)}</span>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Action toolbar */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={actionBusy === 'estop'}
            onClick={handleEstop}
            className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--danger)] bg-[var(--alert-bg)] px-2.5 py-1.5 font-mono text-[11px] font-semibold uppercase text-[var(--danger)] hover:bg-[var(--danger)] hover:text-[var(--bg)] disabled:opacity-50"
          >
            <OctagonX className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            E-STOP
          </button>
          <button
            type="button"
            disabled={actionBusy === 'release'}
            onClick={handleReleaseEstop}
            className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--ok)] bg-[var(--panel-2)] px-2.5 py-1.5 font-mono text-[11px] font-semibold uppercase text-[var(--ok)] hover:bg-[var(--ok)] hover:text-[var(--bg)] disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            Release E-STOP
          </button>
          <button
            type="button"
            disabled={actionBusy === 'patrol-start' || actionBusy === 'patrol-stop'}
            onClick={() => handlePatrol(!patrolActive)}
            className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-50"
          >
            {patrolActive ? (
              <>
                <Square className="h-3 w-3 text-[var(--warn)]" strokeWidth={1.75} aria-hidden="true" />
                Stop Gas Patrol
              </>
            ) : (
              <>
                <Play className="h-3 w-3 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                Start Gas Patrol
              </>
            )}
          </button>
          <a
            href={getPatrolLogCsvUrl()}
            download="patrol_log.csv"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--text)] hover:border-[var(--accent)]"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            Download CSV
          </a>
          <button
            type="button"
            disabled={actionBusy === 'snapshot'}
            onClick={handleSnapshot}
            className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-50"
          >
            <Camera className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            Save Alert Snapshot
          </button>
        </div>

        {actionMsg && (
          <p
            role="status"
            className={`font-mono text-[10px] ${actionMsg.ok ? 'text-[var(--ok)]' : 'text-[var(--danger)]'}`}
          >
            {actionMsg.text}
          </p>
        )}

        {/* Fire score / Motion / Vision grid */}
        <div className="grid gap-2 sm:grid-cols-3">
          {/* Fire Score */}
          <div className="space-y-1 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase text-[var(--muted)]">Fire Score</span>
              <StatusTag status={toneForFire(fireLevel)} label={fireLevel || '--'} />
            </div>
            <p className="font-mono text-sm font-semibold tabular-nums text-[var(--text)]">
              {fireScore !== null && fireScore !== undefined ? fireScore.toFixed(2) : '--'}
            </p>
          </div>

          {/* Motion */}
          <div className="space-y-1 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2 font-mono text-[10px]">
            <div className="flex items-center justify-between gap-2">
              <span className="uppercase text-[var(--muted)]">Motion</span>
              {motion?.yaw_drift_warn === true && (
                <StatusTag status="warn" label="YAW DRIFT" />
              )}
            </div>
            <p className="text-[11px] font-semibold text-[var(--text)]">
              {motion?.status ?? '--'}
            </p>
            <p className="text-[var(--muted)]">
              Recovery: <span className="text-[var(--text)]">{motion?.recovery_step ?? '--'}</span> · Retries:{' '}
              <span className="text-[var(--text)]">{motion?.obstacle_retries ?? '--'}</span>
            </p>
          </div>

          {/* Vision */}
          <div className="space-y-1 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2 font-mono text-[10px]">
            <span className="uppercase text-[var(--muted)]">Vision Cues</span>
            <p className="text-[11px] text-[var(--text)]">
              Person near:{' '}
              <span className={vision?.person_near ? 'font-semibold text-[var(--warn)]' : 'text-[var(--muted)]'}>
                {vision?.person_near === true ? 'YES' : vision?.person_near === false ? 'NO' : '--'}
              </span>
            </p>
            <p className="text-[11px] text-[var(--text)]">
              Pick seen:{' '}
              <span className={vision?.pick_seen ? 'font-semibold text-[var(--accent)]' : 'text-[var(--muted)]'}>
                {vision?.pick_seen === true ? 'YES' : vision?.pick_seen === false ? 'NO' : '--'}
              </span>
            </p>
            {vision?.confirm_note && (
              <p className="truncate text-[10px] text-[var(--warn)]" title={vision.confirm_note}>
                {vision.confirm_note}
              </p>
            )}
          </div>
        </div>

        {/* Active alerts with ACK buttons */}
        {alerts.length > 0 && (
          <div className="space-y-1.5 rounded-[2px] border border-[var(--danger)]/60 bg-[var(--alert-bg)] p-2">
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase text-[var(--danger)]">
              <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              Active Alerts ({alerts.length})
            </div>
            <div className="space-y-1">
              {alerts.map((al, idx) => {
                const id = al?.id ?? al?.alert_id ?? String(idx);
                const msg = al?.message || al?.title || al?.type || JSON.stringify(al);
                return (
                  <div
                    key={id}
                    className="flex items-center justify-between gap-2 rounded-[2px] border border-[var(--line)] bg-[var(--panel)] px-2 py-1"
                  >
                    <span className="min-w-0 truncate font-mono text-[11px] text-[var(--text)]">
                      {msg}
                    </span>
                    <button
                      type="button"
                      disabled={ackBusyId === id}
                      onClick={() => handleAck(id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-[var(--accent)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--bg)] disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                      {ackBusyId === id ? '…' : 'ACK'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Hardware Limitations from GET /health */}
        <div className="rounded-[2px] border border-[var(--line)] bg-[var(--bg)] p-2">
          <p className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
            Hardware Limitations (from /health)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {LIMITATION_DEFAULTS.map((item) => {
              const rawVal = rawLimits?.[item.key];
              const badgeText =
                rawVal === false
                  ? 'NO'
                  : typeof rawVal === 'string'
                    ? rawVal
                    : item.fallback;
              return (
                <span
                  key={item.key}
                  className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--warn)]/40 bg-[var(--panel-2)] px-2 py-0.5 font-mono text-[10px]"
                >
                  <span className="text-[var(--muted)]">{item.label}:</span>
                  <span className="font-semibold text-[var(--warn)]">{badgeText}</span>
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </Panel>
  );
}
