import { useState } from 'react';
import { Link } from 'react-router-dom';
import Panel from '../ui/Panel';
import StatusTag from '../ui/StatusTag';
import { AUTONOMY_ENABLED } from '../../config/constants';
import { sendLoraModeCommand } from '../../lib/controlClient';

const REMOTE_MODE_LABELS = {
  0: 'Drive (Remote)',
  1: 'Arm (Remote)',
  2: 'Dashboard (ONLINE)',
};

const LORA_AUTO_MODES = [
  { code: 0, label: 'Off' },
  { code: 4, label: 'Mode 4: Semi-Auto' },
  { code: 5, label: 'Mode 5: Full Auto' },
];

const LORA_AUTO_LABELS = {
  0: '0 · Off',
  4: '4 · Semi-Auto',
  5: '5 · Full Auto',
};

function fmtNum(val, digits = 1, unit = '') {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '--';
  return `${val.toFixed(digits)}${unit}`;
}

function SubCard({ title, ok, okLabel = 'OK', offLabel = 'OFF', alert = false, badge = null, children }) {
  const status = alert ? 'alarm' : ok === true ? 'nominal' : ok === false ? 'warn' : 'unknown';
  const label = alert ? 'ALERT' : ok === true ? okLabel : ok === false ? offLabel : '--';
  return (
    <div
      className={`space-y-1.5 rounded-[2px] border bg-[var(--panel-2)] p-2.5 ${
        alert ? 'border-[var(--danger)]' : 'border-[var(--line)]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
          {title}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          {badge}
          <StatusTag status={status} label={label} />
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-2 gap-y-1 font-mono text-[11px] tabular-nums">
        {children}
      </dl>
    </div>
  );
}

function Metric({ label, value, tone }) {
  return (
    <div>
      <dt className="text-[9px] uppercase text-[var(--muted)]">{label}</dt>
      <dd
        className="truncate font-semibold"
        style={{ color: tone || 'var(--text)' }}
      >
        {value}
      </dd>
    </div>
  );
}

/**
 * Hardware telemetry matrix matching pi_api.py exact fields:
 *   - Power (INA219 0x40) + soc_pct / remaining_min with LIMITED badge
 *   - IMU (MPU6050 0x68) & tilt_alert
 *   - GPS
 *   - LoRa Ra-01H (optional base-station link) + LoRa Automation selector
 *   - Pi & camera health + strict remote_mode (0/1/2)
 */
export default function HardwareTelemetryPanel({ sensors, canControl = true }) {
  const [autoPending, setAutoPending] = useState(false);

  const remoteModeLabel =
    sensors?.remoteMode !== null && sensors?.remoteMode !== undefined
      ? `${sensors.remoteMode} = ${REMOTE_MODE_LABELS[sensors.remoteMode] ?? 'Unknown'}`
      : '--';

  const autoModeLabel =
    sensors?.loraAutoMode !== null && sensors?.loraAutoMode !== undefined
      ? LORA_AUTO_LABELS[sensors.loraAutoMode] ?? `${sensors.loraAutoMode}`
      : sensors?.autoMode ?? '--';

  async function handleLoraMode(modeCode) {
    if (!AUTONOMY_ENABLED || !canControl) return;
    setAutoPending(true);
    try {
      await sendLoraModeCommand(modeCode);
    } catch {
      // UI reflects actual Pi state via /ws
    } finally {
      setAutoPending(false);
    }
  }

  return (
    <Panel
      title="TRINETRA-M Hardware Telemetry"
      alert={sensors?.tiltAlert === true}
      meta={
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] uppercase text-[var(--muted)]">
            LoRa Automation{!AUTONOMY_ENABLED ? ' (Disabled)' : ''}:
          </span>
          <div
            role="group"
            aria-label="LoRa automation mode"
            title={!AUTONOMY_ENABLED ? 'Autonomous mode is disabled (set VITE_ENABLE_AUTONOMY=true to enable)' : undefined}
            className="inline-flex rounded-[2px] border border-[var(--line)] bg-[var(--bg)] p-0.5"
          >
            {LORA_AUTO_MODES.map((m) => {
              const active = sensors?.loraAutoMode === m.code;
              return (
                <button
                  key={m.code}
                  type="button"
                  disabled={!AUTONOMY_ENABLED || autoPending || !canControl}
                  onClick={() => handleLoraMode(m.code)}
                  className={`rounded-[1px] px-1.5 py-0.5 font-mono text-[10px] ${
                    active
                      ? 'border border-[var(--accent)]/50 bg-[var(--panel-2)] text-[var(--accent)]'
                      : 'border border-transparent text-[var(--muted)] hover:text-[var(--text)]'
                  } disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>
      }
    >
      <div className="grid gap-2 sm:grid-cols-2">
        {/* INA219 Power — logic/buck rail only */}
        <SubCard
          title="Power · INA219 (0x40)"
          ok={sensors?.ina219Ok}
          badge={
            <span
              title="INA219 measures logic/buck rail only, not BTS7960 motors"
              className="rounded-[2px] border border-[var(--warn)]/60 bg-[var(--bg)] px-1 py-0.5 font-mono text-[9px] font-semibold uppercase text-[var(--warn)]"
            >
              LIMITED
            </span>
          }
        >
          <Metric label="Bus V" value={fmtNum(sensors?.busV, 2, ' V')} />
          <Metric label="Current" value={fmtNum(sensors?.currentA, 2, ' A')} />
          <Metric label="Power" value={fmtNum(sensors?.powerW, 2, ' W')} />
          <Metric
            label="SoC / Rem"
            value={`${fmtNum(sensors?.socPct, 0, '%')} · ${fmtNum(sensors?.remainingMin, 0, 'm')}`}
          />
          <p className="col-span-2 mt-0.5 text-[9px] text-[var(--warn)]">
            Logic/buck rail only — does not include BTS7960 motor current.
          </p>
        </SubCard>

        {/* MPU6050 IMU */}
        <SubCard
          title="IMU · MPU6050 (0x68)"
          ok={sensors?.mpu6050Ok}
          alert={sensors?.tiltAlert === true}
        >
          <Metric label="Pitch" value={fmtNum(sensors?.pitchDeg, 1, '°')} />
          <Metric label="Roll" value={fmtNum(sensors?.rollDeg, 1, '°')} />
          <Metric label="Accel" value={fmtNum(sensors?.accelG, 2, ' g')} />
          <Metric label="Gyro" value={fmtNum(sensors?.gyroDps, 1, ' °/s')} />
        </SubCard>

        {/* GPS */}
        <SubCard
          title="GPS · NEO-6M"
          ok={sensors?.gpsOk}
          okLabel={sensors?.gpsFix === true ? 'FIX' : 'NO FIX'}
        >
          <Metric label="Lat" value={fmtNum(sensors?.gpsLat, 5)} />
          <Metric label="Lon" value={fmtNum(sensors?.gpsLon, 5)} />
          <Metric label="Sats / Alt" value={`${sensors?.gpsSats ?? '--'} / ${fmtNum(sensors?.gpsAltM, 0, 'm')}`} />
          <Metric label="Speed" value={fmtNum(sensors?.gpsSpeedKmh, 1, ' km/h')} />
          {sensors?.gpsLat != null && sensors?.gpsLon != null && (
            <div className="col-span-2 pt-0.5">
              <Link
                to={`/map?lat=${sensors.gpsLat}&lon=${sensors.gpsLon}`}
                className="inline-block font-mono text-[10px] text-[var(--accent)] hover:underline"
              >
                Open on Map →
              </Link>
            </div>
          )}
        </SubCard>

        {/* LoRa Ra-01H (optional base-station link) */}
        <SubCard title="LoRa · Ra-01H" ok={sensors?.loraOk}>
          <Metric label="RSSI" value={fmtNum(sensors?.loraRssi, 0, ' dBm')} />
          <Metric label="Last RX" value={sensors?.loraLastRx != null ? String(sensors.loraLastRx) : '--'} />
          <Metric label="Auto Mode" value={sensors?.autoMode ? `${autoModeLabel} (${sensors.autoMode})` : autoModeLabel} tone={sensors?.loraAutoMode && sensors.loraAutoMode !== 0 ? 'var(--accent)' : undefined} />
          <Metric label="ESP32 Link" value={sensors?.espConnected === true ? 'ONLINE' : sensors?.espConnected === false ? 'OFFLINE' : '--'} tone={sensors?.espConnected === true ? 'var(--ok)' : sensors?.espConnected === false ? 'var(--warn)' : undefined} />
        </SubCard>

        {/* Pi & Camera Health */}
        <SubCard title="Pi & Camera Health" ok={sensors?.espConnected}>
          <Metric label="Pi Temp" value={fmtNum(sensors?.piTempC, 1, '°C')} />
          <Metric label="Cam / Lux" value={`${sensors?.cameraMode ?? '--'} / ${fmtNum(sensors?.lux, 0, ' lx')}`} />
          <Metric label="YOLO" value={sensors?.yoloPaused === true ? 'PAUSED' : sensors?.yoloPaused === false ? 'ACTIVE' : '--'} />
          <Metric label="FPS" value={fmtNum(sensors?.fps, 1)} />
        </SubCard>

        {/* Strict Rover Modes & Encoder stub */}
        <SubCard title="Modes & Encoder" ok={sensors?.encoderOk} okLabel="ENC OK" offLabel="COMING SOON">
          <Metric label="Remote Mode" value={remoteModeLabel} />
          <Metric label="Auto State" value={sensors?.autoState ?? '--'} />
          <Metric label="Ticks" value={sensors?.encoderTicks != null ? String(sensors.encoderTicks) : '--'} />
          <Metric label="Spd / Dist" value={`${fmtNum(sensors?.encoderSpeedMps, 2, ' m/s')} · ${fmtNum(sensors?.encoderDistM, 1, 'm')}`} />
        </SubCard>
      </div>
    </Panel>
  );
}
