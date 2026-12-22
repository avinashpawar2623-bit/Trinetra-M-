/**
 * Drive and arm together, next to the viewport.
 */
import { useEffect, useState } from 'react';
import DriveControl from './DriveControl';
import ArmControl from './ArmControl';
import { usePiApi, sendLoraModeCommand } from '../../hooks/usePiApi';
import { useControlStats } from '../../hooks/useControlStats';
import { AUTONOMY_ENABLED } from '../../config/constants';
import { engageDashboard, releaseToRemote, startModeKeepalive, subscribeDashboardMode } from '../../lib/dashboardMode';

const DRIVE_SPEED_MIN = 10;
const DRIVE_SPEED_MAX = 100;
const DRIVE_SPEED_DEFAULT = 70;
const ARM_SPEED_MIN = 1;
const ARM_SPEED_MAX = 10;
const ARM_SPEED_DEFAULT = 5;

const LORA_AUTO_OPTIONS = [
  { code: 0, label: 'Off' },
  { code: 4, label: 'Mode 4: Semi-Auto' },
  { code: 5, label: 'Mode 5: Full Auto' },
];

export default function RoverControlPanel({ disabled = false }) {
  const { link, sensors } = usePiApi();
  const stats = useControlStats();
  const [driveSpeed, setDriveSpeed] = useState(DRIVE_SPEED_DEFAULT);
  const [armSpeed, setArmSpeed] = useState(ARM_SPEED_DEFAULT);
  const [online, setOnline] = useState(false);
  const [autoPending, setAutoPending] = useState(false);

  const s = sensors?.data;
  const loraStatusText =
    s?.loraOk === true
      ? `LoRa OK${s?.loraRssi != null ? ` (${Math.round(s.loraRssi)} dBm)` : ''}`
      : s?.loraOk === false
        ? 'LoRa OFF'
        : 'LoRa --';

  async function handleLoraMode(modeCode) {
    if (!AUTONOMY_ENABLED || disabled || autoPending) return;
    setAutoPending(true);
    try {
      await sendLoraModeCommand(modeCode);
    } catch {
      // Actual state arrives via /ws
    } finally {
      setAutoPending(false);
    }
  }

  useEffect(() => startModeKeepalive(), []);
  useEffect(() => subscribeDashboardMode(setOnline), []);

  return (
    <div className="cockpit-controls">
      <div className="cockpit-controls-bar">
        <div>
          <div className="cockpit-kicker">Teleoperation</div>
          <div className="cockpit-meta">
            WS: {link}
            {stats.lastRttMs != null ? ` · RTT ${stats.lastRttMs}ms` : ''}
            {stats.lastError ? ` · ${stats.lastError}` : ''}
          </div>
        </div>
        <button
          type="button"
          className={`cockpit-lock ${online ? 'cockpit-lock-on' : ''}`}
          onClick={() => {
            if (online) releaseToRemote().catch(() => {});
            else engageDashboard().catch(() => {});
          }}
        >
          {online ? 'Release handset' : 'Take control'}
        </button>
      </div>

      <div className="speed-slider-row">
        <label htmlFor="drive-speed-slider" className="speed-label">Drive</label>
        <input
          id="drive-speed-slider"
          type="range"
          min={DRIVE_SPEED_MIN}
          max={DRIVE_SPEED_MAX}
          value={driveSpeed}
          onChange={(e) => setDriveSpeed(Number(e.target.value))}
          className="speed-slider"
          tabIndex={-1}
        />
        <span className="speed-value">{driveSpeed}%</span>
      </div>

      <div className="speed-slider-row">
        <label htmlFor="arm-speed-slider" className="speed-label">Arm</label>
        <input
          id="arm-speed-slider"
          type="range"
          min={ARM_SPEED_MIN}
          max={ARM_SPEED_MAX}
          value={armSpeed}
          onChange={(e) => setArmSpeed(Number(e.target.value))}
          className="speed-slider"
          tabIndex={-1}
        />
        <span className="speed-value">{armSpeed}/{ARM_SPEED_MAX}</span>
      </div>

      <div
        className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2"
        title={!AUTONOMY_ENABLED ? 'Autonomous mode is disabled (set VITE_ENABLE_AUTONOMY=true to enable)' : undefined}
      >
        <div className="mb-1.5 flex items-center justify-between gap-2 font-mono text-[10px]">
          <span className="uppercase tracking-[0.06em] text-[var(--muted)]">
            LoRa Automation{!AUTONOMY_ENABLED ? ' · Disabled' : ''}
          </span>
          <span className={s?.loraOk === true ? 'text-[var(--ok)]' : s?.loraOk === false ? 'text-[var(--warn)]' : 'text-[var(--muted)]'}>
            {loraStatusText}
            {s?.autoMode ? ` · ${s.autoMode}` : ''}
            {s?.autoState ? ` (${s.autoState})` : ''}
          </span>
        </div>
        <div role="group" aria-label="LoRa automation mode" className="grid grid-cols-3 gap-1">
          {LORA_AUTO_OPTIONS.map((opt) => {
            const active = s?.loraAutoMode === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                disabled={!AUTONOMY_ENABLED || disabled || autoPending}
                onClick={() => handleLoraMode(opt.code)}
                className={`rounded-[2px] border px-1.5 py-1 font-mono text-[10px] ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                    : 'border-[var(--line)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]'
                } disabled:cursor-not-allowed disabled:opacity-50`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <DriveControl disabled={disabled} driveSpeed={driveSpeed} link={link} />
      <ArmControl disabled={disabled} armSpeed={armSpeed} />
    </div>
  );
}
