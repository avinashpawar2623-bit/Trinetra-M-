import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Cpu, Gauge, RotateCcw } from 'lucide-react';
import { SPARKLINE_WINDOW_MS } from '../config/constants';
import { useRoverSensors } from '../hooks/useRoverSensors';
import { useNow } from '../hooks/useNow';
import { formatAge } from '../lib/levels';
import Panel from '../components/ui/Panel';
import StatusTag from '../components/ui/StatusTag';
import Readout from '../components/ui/Readout';
import Sparkline from '../components/ui/Sparkline';

const CAL_STORAGE_KEY = 'trinetra.encoderCal';
const DEFAULT_CAL = { wheelDiameterMm: 130, ppr: 20 };

function readCalibration() {
  try {
    const raw = localStorage.getItem(CAL_STORAGE_KEY);
    if (!raw) return DEFAULT_CAL;
    const parsed = JSON.parse(raw);
    const d = Number(parsed?.wheelDiameterMm);
    const p = Number(parsed?.ppr);
    return {
      wheelDiameterMm: Number.isFinite(d) && d > 0 ? d : DEFAULT_CAL.wheelDiameterMm,
      ppr: Number.isFinite(p) && p > 0 ? p : DEFAULT_CAL.ppr,
    };
  } catch {
    return DEFAULT_CAL;
  }
}

export default function EncoderComingSoon() {
  const sensors = useRoverSensors();
  const now = useNow();
  const s = sensors.data;

  const [cal, setCal] = useState(readCalibration);
  const [tripBase, setTripBase] = useState({ distM: 0, ticks: 0, zeroedAt: null });
  const [speedHistory, setSpeedHistory] = useState([]);
  const [tickRate, setTickRate] = useState(null);
  const prevTickSampleRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(CAL_STORAGE_KEY, JSON.stringify(cal));
    } catch {
      // Ignore storage errors
    }
  }, [cal]);

  const encoderOk = s?.encoderOk ?? null;
  const encoderTicks = typeof s?.encoderTicks === 'number' ? s.encoderTicks : null;
  const encoderSpeedMps = typeof s?.encoderSpeedMps === 'number' ? s.encoderSpeedMps : null;
  const encoderDistM = typeof s?.encoderDistM === 'number' ? s.encoderDistM : null;
  const gpsSpeedMps =
    typeof s?.gpsSpeedKmh === 'number' && Number.isFinite(s.gpsSpeedKmh)
      ? s.gpsSpeedKmh / 3.6
      : null;
  const sampleAt = s?.updatedAt ?? null;

  // Track 60s speed sparkline and instantaneous tick rate
  useEffect(() => {
    if (!sampleAt) return;

    if (encoderSpeedMps !== null) {
      setSpeedHistory((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.t === sampleAt) return prev;
        const cutoff = sampleAt - SPARKLINE_WINDOW_MS;
        return [...prev.filter((pt) => pt.t >= cutoff), { t: sampleAt, v: encoderSpeedMps }];
      });
    }

    if (encoderTicks !== null) {
      const prev = prevTickSampleRef.current;
      if (prev && sampleAt > prev.t) {
        const dtSec = (sampleAt - prev.t) / 1000;
        const dTicks = encoderTicks - prev.ticks;
        if (dtSec > 0 && dTicks >= 0) {
          setTickRate(dTicks / dtSec);
        }
      }
      prevTickSampleRef.current = { t: sampleAt, ticks: encoderTicks };
    }
  }, [sampleAt, encoderSpeedMps, encoderTicks]);

  const statusTag =
    encoderOk === true
      ? { status: 'nominal', label: 'ACTIVE' }
      : encoderOk === false
        ? { status: 'warn', label: 'DISABLED' }
        : { status: 'unknown', label: 'STANDBY' };

  const wheelCircM = Math.PI * (cal.wheelDiameterMm / 1000);
  const wheelRpm =
    encoderSpeedMps !== null && wheelCircM > 0
      ? (encoderSpeedMps * 60) / wheelCircM
      : null;

  const tripDistM =
    encoderDistM !== null ? Math.max(0, encoderDistM - tripBase.distM) : null;
  const tripTicks =
    encoderTicks !== null ? Math.max(0, encoderTicks - tripBase.ticks) : null;

  const speedDeltaMps =
    encoderSpeedMps !== null && gpsSpeedMps !== null
      ? Math.abs(encoderSpeedMps - gpsSpeedMps)
      : null;
  const slipDetected =
    speedDeltaMps !== null &&
    speedDeltaMps > 0.25 &&
    (encoderSpeedMps > 0.05 || gpsSpeedMps > 0.05);

  const effectiveTickRate =
    tickRate !== null
      ? tickRate
      : encoderSpeedMps !== null && wheelCircM > 0
        ? (encoderSpeedMps / wheelCircM) * cal.ppr
        : null;

  function handleZeroTrip() {
    setTripBase({
      distM: encoderDistM ?? 0,
      ticks: encoderTicks ?? 0,
      zeroedAt: Date.now(),
    });
  }

  function handleClearTrip() {
    setTripBase({ distM: 0, ticks: 0, zeroedAt: null });
  }

  return (
    <div className="space-y-3">
      <Panel
        title="Wheel Odometry & Encoder Diagnostics"
        crosshair
        meta={
          <div className="flex items-center gap-2">
            {sampleAt && (
              <span className="font-mono text-[10px] text-[var(--muted)]">
                PKT {formatAge(now - sampleAt)}
              </span>
            )}
            <StatusTag status={statusTag.status} label={statusTag.label} />
            <Link
              to="/"
              className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2 py-0.5 font-mono text-[10px] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
            >
              Dashboard
            </Link>
          </div>
        }
      >
        {encoderOk !== true && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[var(--warn)]/40 bg-[var(--panel-2)] px-3 py-2 font-mono text-[11px] text-[var(--muted)]">
            <div>
              <span className="font-semibold text-[var(--warn)]">ENABLE_ENCODER = False on Pi</span>
              {' — '}
              Needs 3D-printed slotted disc on <span className="text-[var(--text)]">GPIO17 [pin 11]</span>,{' '}
              <span className="text-[var(--text)]">3.3 V [pin 17]</span>, <span className="text-[var(--text)]">GND [pin 30]</span>.
              Calibration and trip controls remain active.
            </div>
          </div>
        )}

        {/* 1. Primary Odometry Readouts */}
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-3">
            <Readout
              label="Linear Speed"
              size="lg"
              value={encoderSpeedMps !== null ? encoderSpeedMps.toFixed(2) : '--'}
              unit="m/s"
              tone={encoderSpeedMps !== null && encoderSpeedMps > 0.02 ? 'accent' : 'normal'}
              sub={
                encoderSpeedMps !== null
                  ? `${(encoderSpeedMps * 3.6).toFixed(2)} km/h`
                  : 'awaiting encoder pulses'
              }
            />
          </div>

          <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-3">
            <Readout
              label={tripBase.zeroedAt ? 'Trip Distance' : 'Distance Travelled'}
              size="lg"
              value={tripDistM !== null ? tripDistM.toFixed(2) : '--'}
              unit="m"
              tone={tripDistM !== null ? 'ok' : 'normal'}
              sub={
                encoderDistM !== null
                  ? `raw total ${encoderDistM.toFixed(2)} m`
                  : 'no odometry yet'
              }
            />
          </div>

          <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-3">
            <Readout
              label="Wheel RPM"
              size="lg"
              value={wheelRpm !== null ? wheelRpm.toFixed(1) : '--'}
              unit="rpm"
              sub={`Ø ${cal.wheelDiameterMm} mm · ${cal.ppr} PPR`}
            />
          </div>

          <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-3">
            <Readout
              label={tripBase.zeroedAt ? 'Trip Pulse Ticks' : 'Pulse Ticks'}
              size="lg"
              value={tripTicks !== null ? String(tripTicks) : '--'}
              unit="ticks"
              sub={
                effectiveTickRate !== null
                  ? `${effectiveTickRate.toFixed(1)} ticks/s${encoderTicks !== null ? ` · raw ${encoderTicks}` : ''}`
                  : '0.0 ticks/s'
              }
            />
          </div>
        </div>
      </Panel>

      <div className="grid gap-3 lg:grid-cols-12">
        {/* 2. Live Speed & Slip Chart */}
        <div className="lg:col-span-7">
          <Panel
            title="Live Speed & Slip Cross-Check (60s)"
            meta={
              <StatusTag
                status={slipDetected ? 'warn' : speedDeltaMps !== null ? 'nominal' : 'unknown'}
                label={slipDetected ? 'SLIP / DRIFT' : speedDeltaMps !== null ? 'TRACKING' : 'NO GPS REF'}
              />
            }
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.5} aria-hidden="true" />
                  <div>
                    <div className="font-mono text-[11px] font-semibold text-[var(--text)]">
                      Encoder Speed Trend
                    </div>
                    <div className="font-mono text-[10px] text-[var(--muted)]">
                      {speedHistory.length} samples in 60s window
                    </div>
                  </div>
                </div>
                <Sparkline
                  samples={speedHistory}
                  width={220}
                  height={36}
                  min={0}
                  color={slipDetected ? 'var(--warn)' : 'var(--accent)'}
                  label="60s wheel speed m/s"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2.5">
                  <Readout
                    label="Wheel Speed"
                    size="sm"
                    value={encoderSpeedMps !== null ? encoderSpeedMps.toFixed(2) : '--'}
                    unit="m/s"
                  />
                </div>
                <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2.5">
                  <Readout
                    label="GPS Speed"
                    size="sm"
                    value={gpsSpeedMps !== null ? gpsSpeedMps.toFixed(2) : '--'}
                    unit="m/s"
                    sub={s?.gpsFix === true ? 'GPS FIX' : 'NO FIX'}
                  />
                </div>
                <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2.5">
                  <Readout
                    label="|Wheel − GPS|"
                    size="sm"
                    value={speedDeltaMps !== null ? speedDeltaMps.toFixed(2) : '--'}
                    unit="m/s"
                    tone={slipDetected ? 'warn' : speedDeltaMps !== null ? 'ok' : 'normal'}
                    sub={slipDetected ? '> 0.25 m/s delta' : 'within tolerance'}
                  />
                </div>
              </div>
            </div>
          </Panel>
        </div>

        {/* 3. Trip & Calibration Controls + Hardware Reference */}
        <div className="space-y-3 lg:col-span-5">
          <Panel
            title="Trip & Calibration"
            meta={
              <div className="flex items-center gap-1.5">
                {tripBase.zeroedAt && (
                  <button
                    type="button"
                    onClick={handleClearTrip}
                    className="rounded-[2px] border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 font-mono text-[10px] text-[var(--muted)] hover:text-[var(--text)]"
                  >
                    Raw
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleZeroTrip}
                  className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--accent)]/60 bg-[var(--panel-2)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent)] hover:bg-[var(--bg)]"
                >
                  <RotateCcw className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                  <span>Zero Trip</span>
                </button>
              </div>
            }
          >
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2">
                <span className="block font-mono text-[10px] uppercase text-[var(--muted)]">
                  Wheel Diameter (mm)
                </span>
                <input
                  type="number"
                  min={20}
                  max={500}
                  step={1}
                  value={cal.wheelDiameterMm}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v > 0) {
                      setCal((prev) => ({ ...prev, wheelDiameterMm: v }));
                    }
                  }}
                  className="w-full rounded-[2px] border border-[var(--line)] bg-[var(--bg)] px-2 py-1 font-mono text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                />
              </label>

              <label className="block space-y-1 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2">
                <span className="block font-mono text-[10px] uppercase text-[var(--muted)]">
                  Slots / PPR
                </span>
                <input
                  type="number"
                  min={1}
                  max={4096}
                  step={1}
                  value={cal.ppr}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v > 0) {
                      setCal((prev) => ({ ...prev, ppr: v }));
                    }
                  }}
                  className="w-full rounded-[2px] border border-[var(--line)] bg-[var(--bg)] px-2 py-1 font-mono text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                />
              </label>
            </div>
            <p className="mt-2 font-mono text-[10px] text-[var(--muted)]">
              Circumference: {(wheelCircM * 100).toFixed(1)} cm ·{' '}
              {(wheelCircM / cal.ppr * 1000).toFixed(2)} mm/tick
              {tripBase.zeroedAt ? ` · Zeroed ${formatAge(now - tripBase.zeroedAt)} ago` : ''}
            </p>
          </Panel>

          <Panel
            title="Hardware Reference (Pi GPIO)"
            meta={<Cpu className="h-3.5 w-3.5 text-[var(--muted)]" strokeWidth={1.5} aria-hidden="true" />}
          >
            <dl className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
              <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
                <dt className="text-[9px] uppercase text-[var(--muted)]">Signal</dt>
                <dd className="font-semibold text-[var(--accent)]">GPIO17 [pin 11]</dd>
              </div>
              <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
                <dt className="text-[9px] uppercase text-[var(--muted)]">Power / GND</dt>
                <dd className="font-semibold text-[var(--text)]">3.3V [17] · GND [30]</dd>
              </div>
              <div className="col-span-2 flex items-center justify-between rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
                <span className="text-[10px] uppercase text-[var(--muted)]">
                  motion_intel.py Stall / Encoder Hook
                </span>
                <StatusTag
                  status={encoderOk === true ? 'nominal' : 'unknown'}
                  label={encoderOk === true ? 'ARMED' : 'STANDBY'}
                />
              </div>
            </dl>
          </Panel>
        </div>
      </div>
    </div>
  );
}
