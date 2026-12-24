import { GAS_THRESHOLDS } from '../../config/constants';
import { TONES, gasLevel } from '../../lib/levels';
import Panel from '../ui/Panel';
import StatusTag from '../ui/StatusTag';
import Sparkline from '../ui/Sparkline';

const MQ_CHANNELS = [
  { key: 'mq2', pctKey: 'mq2Pct', vKey: 'mq2V', label: 'Gas (MQ-2)', target: 'LPG · Smoke', warnOnly: false },
  { key: 'mq5', pctKey: 'mq5Pct', vKey: null, label: 'Gas (MQ-5)', target: 'Natural Gas · LPG', warnOnly: false },
  { key: 'mq6', pctKey: 'mq6Pct', vKey: 'mq6V', label: 'Gas (MQ-6)', target: 'LPG · Propane', warnOnly: false },
  { key: 'mq7', pctKey: 'mq7Pct', vKey: 'mq7V', label: 'Gas (MQ-7)', target: 'Carbon Monoxide', warnOnly: true },
  { key: 'mq9', pctKey: 'mq9Pct', vKey: null, label: 'Gas (MQ-9)', target: 'CO · Combustible', warnOnly: true },
  { key: 'mq135', pctKey: 'mq135Pct', vKey: 'mq135V', label: 'Gas (MQ-135)', target: 'Air Quality · VOC', warnOnly: false },
];

function readSensorLevel(gasLevels, key) {
  if (!gasLevels) return null;
  const src = gasLevels.sensors || gasLevels;
  const entry = src?.[key];
  return entry && typeof entry === 'object' ? entry : null;
}

function GasChannelRow({ label, target, active, pct, voltage, warnOnly, levelInfo }) {
  const hasPct = typeof pct === 'number' && Number.isFinite(pct);
  const hasVoltage = typeof voltage === 'number' && Number.isFinite(voltage);
  const level = gasLevel(pct, active);
  const tone = TONES[level] || TONES.unknown;

  const rawStatus = levelInfo?.status ? String(levelInfo.status).toUpperCase() : null;
  const statusType =
    active === true
      ? (warnOnly ? 'warn' : 'alarm')
      : rawStatus && (rawStatus.includes('ALARM') || rawStatus.includes('HIGH') || rawStatus.includes('CRIT'))
        ? (warnOnly ? 'warn' : 'alarm')
        : rawStatus && (rawStatus.includes('WARN') || rawStatus.includes('ELEV'))
          ? 'warn'
          : level === 'warning'
            ? 'warn'
            : active === false || hasPct || hasVoltage || rawStatus
              ? 'nominal'
              : 'unknown';

  const statusText =
    active === true
      ? (warnOnly ? 'WARN' : 'ALARM')
      : rawStatus || (active === false ? 'CLEAR' : hasPct ? tone.label : hasVoltage ? 'ADC' : 'NO DATA');
  const barPct = hasPct ? Math.max(0, Math.min(100, pct)) : active === true ? 100 : 0;
  const warningOnly = active == null && level === 'warning';
  const showStatusTag = !(hideWarningOnlyBadge && warningOnly);

  return (
    <div
      className={`space-y-1.5 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-2 ${
        active === true
          ? (warnOnly ? 'border-l-2 border-l-[var(--warn)]' : 'border-l-2 border-l-[var(--danger)]')
          : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-medium text-[var(--text)]">{label}</span>
            {warnOnly && (
              <span className="shrink-0 rounded-[2px] border border-[var(--warn)]/50 bg-[var(--bg)] px-1 py-0.5 font-mono text-[9px] font-semibold uppercase text-[var(--warn)]">
                WARN-only
              </span>
            )}
          </div>
          <span className="block truncate font-mono text-[10px] text-[var(--muted)]">
            {target}
            {levelInfo?.hint ? ` · ${levelInfo.hint}` : ''}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {typeof levelInfo?.index === 'number' && (
            <span className="font-mono text-[10px] tabular-nums text-[var(--muted)]">
              idx {levelInfo.index.toFixed(1)}
            </span>
          )}
          {hasVoltage && (
            <span className="font-mono text-[11px] tabular-nums text-[var(--accent)]">
              {voltage.toFixed(2)}V
            </span>
          )}
          <span
            className="font-mono text-xs font-semibold tabular-nums"
            style={{ color: hasPct ? tone.color : 'var(--muted)' }}
          >
            {hasPct ? `${pct.toFixed(1)}%` : hasVoltage ? '' : '--%'}
          </span>
          {showStatusTag && <StatusTag status={statusType} label={statusText} />}
        </div>
      </div>

      {/* Sharp-edged 0-100% gas concentration bar with warning/danger threshold ticks */}
      <div
        className="relative h-1.5 w-full overflow-hidden rounded-[1px] border border-[var(--line)] bg-[var(--bg)]"
        role="meter"
        aria-label={`${label} concentration`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={hasPct ? pct : undefined}
      >
        <span
          className="absolute inset-y-0 z-10 w-px bg-[var(--warn)]/70"
          style={{ left: `${GAS_THRESHOLDS.warning}%` }}
          aria-hidden="true"
        />
        <span
          className="absolute inset-y-0 z-10 w-px bg-[var(--danger)]/70"
          style={{ left: `${GAS_THRESHOLDS.danger}%` }}
          aria-hidden="true"
        />
        <div
          className="h-full"
          style={{
            width: `${barPct}%`,
            backgroundColor: hasPct || active === true ? (warnOnly && active === true ? 'var(--warn)' : tone.color) : 'transparent',
          }}
        />
      </div>
    </div>
  );
}

/**
 * Dedicated MQ Gas Sensor Array card (MQ-2, MQ-5, MQ-6, MQ-7, MQ-9, MQ-135)
 * with gas_levels overall + per-sensor status/index/hint, verbatim note,
 * dashboard-only badge, and WARN-only tagging on MQ-7 & MQ-9.
 * Never claims "safe air".
 */
export default function GasArrayPanel({ sensors, gasHistory = [] }) {
  const gasLevels = sensors?.gasLevels;
  const overall = gasLevels?.overall || null;
  const verbatimNote = typeof gasLevels?.note === 'string' && gasLevels.note.trim()
    ? gasLevels.note
    : null;

  const anyAlarm =
    sensors?.gasAlert === true || MQ_CHANNELS.some((c) => !c.warnOnly && sensors?.[c.key] === true);
  const anyWarn =
    MQ_CHANNELS.some((c) => c.warnOnly && sensors?.[c.key] === true) ||
    MQ_CHANNELS.some((c) => gasLevel(sensors?.[c.pctKey] ?? null, sensors?.[c.key]) === 'warning');
  const anyData = MQ_CHANNELS.some(
    (c) =>
      (sensors?.[c.key] !== null && sensors?.[c.key] !== undefined) ||
      typeof sensors?.[c.pctKey] === 'number' ||
      (c.vKey && typeof sensors?.[c.vKey] === 'number') ||
      Boolean(readSensorLevel(gasLevels, c.key)),
  );
  const adsOk = sensors?.ads1115Ok;

  const headerStatus = anyAlarm ? 'alarm' : anyWarn ? 'warn' : anyData ? 'nominal' : 'unknown';
  const headerLabel = overall
    ? String(overall).toUpperCase()
    : anyAlarm
      ? 'GAS ALERT'
      : anyWarn
        ? 'ELEVATED'
        : anyData
          ? 'MONITORING'
          : 'NO DATA';

  return (
    <Panel
      title="MQ Gas Sensor Array"
      alert={anyAlarm}
      meta={
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-[2px] border border-[var(--accent)]/40 bg-[var(--bg)] px-1.5 py-0.5 font-mono text-[9px] uppercase text-[var(--accent)]">
            Dashboard only — no buzzer
          </span>
          <span
            className={`rounded-[2px] border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
              adsOk === true
                ? 'border-[var(--ok)]/40 text-[var(--ok)]'
                : adsOk === false
                  ? 'border-[var(--warn)]/40 text-[var(--warn)]'
                  : 'border-[var(--line)] text-[var(--muted)]'
            }`}
          >
            ADS1115 {adsOk === true ? 'OK' : adsOk === false ? 'OFF' : '--'}
          </span>
          <Sparkline
            samples={gasHistory}
            width={64}
            height={16}
            min={0}
            max={100}
            threshold={GAS_THRESHOLDS.warning}
            color={anyAlarm ? 'var(--danger)' : anyWarn ? 'var(--warn)' : 'var(--ok)'}
            label="Peak MQ gas 60s concentration"
          />
          <StatusTag status={headerStatus} label={headerLabel} />
        </div>
      }
    >
      <div className="space-y-2">
        {anyAlarm && (
          <div
            role="alert"
            className="border border-[var(--line)] border-l-2 border-l-[var(--danger)] bg-[var(--alert-bg)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--alert-text)]"
          >
            GAS ALERT (DASHBOARD ONLY — NO BUZZER)
          </div>
        )}

        {verbatimNote && (
          <div className="rounded-[2px] border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-[10px] text-[var(--muted)]">
            {verbatimNote}
          </div>
        )}

        <div className="grid gap-1.5 sm:grid-cols-2">
          {MQ_CHANNELS.map((ch) => (
            <GasChannelRow
              key={ch.key}
              label={ch.label}
              target={ch.target}
              active={sensors?.[ch.key]}
              pct={sensors?.[ch.pctKey] ?? null}
              voltage={ch.vKey ? (sensors?.[ch.vKey] ?? null) : null}
              warnOnly={ch.warnOnly}
              levelInfo={readSensorLevel(gasLevels, ch.key)}
            />
          ))}
        </div>
      </div>
    </Panel>
  );
}
