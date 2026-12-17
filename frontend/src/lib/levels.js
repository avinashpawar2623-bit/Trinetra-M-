/**
 * Pure helpers that map sensor values to severity levels and UI tokens.
 * Levels: 'normal' | 'warning' | 'danger' | 'unknown'
 */
import {
  BATTERY_THRESHOLDS,
  DISTANCE_THRESHOLDS,
  GAS_THRESHOLDS,
  HUMIDITY_THRESHOLDS,
  NO_ECHO,
  STALE_STATUS_MS,
  TEMP_THRESHOLDS,
} from '../config/constants';

export const TONES = {
  normal: {
    text: 'text-[var(--ok)]',
    bg: 'bg-[var(--ok)]',
    color: 'var(--ok)',
    status: 'nominal',
    label: 'NOMINAL',
  },
  warning: {
    text: 'text-[var(--warn)]',
    bg: 'bg-[var(--warn)]',
    color: 'var(--warn)',
    status: 'warn',
    label: 'WARN',
  },
  danger: {
    text: 'text-[var(--danger)]',
    bg: 'bg-[var(--danger)]',
    color: 'var(--danger)',
    status: 'alarm',
    label: 'ALARM',
  },
  unknown: {
    text: 'text-[var(--muted)]',
    bg: 'bg-[var(--muted)]',
    color: 'var(--muted)',
    status: 'unknown',
    label: 'NO DATA',
  },
};

export function temperatureLevel(t) {
  if (t === null || t === undefined) return 'unknown';
  if (t >= TEMP_THRESHOLDS.danger) return 'danger';
  if (t >= TEMP_THRESHOLDS.warning) return 'warning';
  return 'normal';
}

export function humidityLevel(h) {
  if (h === null || h === undefined) return 'unknown';
  const { criticalLow, low, high, criticalHigh } = HUMIDITY_THRESHOLDS;
  if (h < criticalLow || h > criticalHigh) return 'danger';
  if (h < low || h > high) return 'warning';
  return 'normal';
}

export function distanceLevel(d) {
  if (d === null || d === undefined || d === NO_ECHO) return 'unknown';
  if (d < DISTANCE_THRESHOLDS.danger) return 'danger';
  if (d < DISTANCE_THRESHOLDS.warning) return 'warning';
  return 'normal';
}

export function batteryLevel(b) {
  if (b === null || b === undefined) return 'unknown';
  if (b <= BATTERY_THRESHOLDS.danger) return 'danger';
  if (b <= BATTERY_THRESHOLDS.warning) return 'warning';
  return 'normal';
}

export function gasLevel(pct, active) {
  if (active === true) return 'danger';
  if (pct !== null && pct !== undefined) {
    if (pct >= GAS_THRESHOLDS.danger) return 'danger';
    if (pct >= GAS_THRESHOLDS.warning) return 'warning';
    return 'normal';
  }
  if (active === false) return 'normal';
  return 'unknown';
}

/**
 * Whether the rover is online, based on lastSeen vs. the CLIENT clock.
 * Accepts per-mode stale threshold (`staleMs`, defaults to STALE_STATUS_MS).
 */
export function isRoverOnline(status, now, staleMs = STALE_STATUS_MS) {
  if (!status || status.lastSeen === null || status.lastSeen === undefined) return false;
  if (status.connected === false) return false;
  return now - status.lastSeen <= staleMs;
}

export function formatAge(ms) {
  if (ms === null || ms === undefined || ms < 0) return 'unknown';
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}
