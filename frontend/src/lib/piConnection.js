/**
 * Single source of truth for the Raspberry Pi backend URL.
 *
 * Priority order:
 *   1. Manual override in localStorage (ONLY when user explicitly clicks LAN,
 *      TS, or saves a Custom URL).
 *   2. Real-time Firebase Realtime Database path `rover_config/live`
 *      (`api_url`, `updated_at`) when in default AUTO / PUBLIC mode.
 *   3. Fallback: `import.meta.env.VITE_API_URL` or `https://vsit.tail13799b.ts.net`
 *      until RTDB responds.
 *
 * Automatically derives wss:// for https:// URLs and ws:// for http:// URLs.
 */
import { onValue, ref } from 'firebase/database';
import { rtdb } from './firebase';

export const PI_URL_STORAGE_KEY = 'trinetra.piBaseUrl';
export const PI_URL_MODE_KEY = 'trinetra.piUrlMode';

export const FALLBACK_PI_URL = 'https://vsit.tail13799b.ts.net';

export const PI_URL_PRESETS = [
  {
    id: 'public',
    label: 'Public (Auto)',
    shortLabel: 'PUBLIC',
    url: FALLBACK_PI_URL,
    isAuto: true,
    description: 'Auto-discovers live URL from RTDB rover_config/live',
  },
  {
    id: 'wifi',
    label: 'Local Wi-Fi',
    shortLabel: 'LAN',
    url: 'http://vsit.local:8000',
    isAuto: false,
    description: 'Manual override — lowest lag on local network',
  },
  {
    id: 'tailscale',
    label: 'Remote Tailscale',
    shortLabel: 'TS',
    url: 'http://100.110.150.72:8000',
    isAuto: false,
    description: 'Manual override — direct WireGuard peer IP',
  },
];

export function sanitizePiBaseUrl(raw) {
  let value = String(raw ?? '').trim();
  if (!value) return '';
  if (!/^https?:\/\//i.test(value)) {
    value = `http://${value}`;
  }
  return value.replace(/\/+$/, '');
}

export function httpToWsUrl(baseUrl) {
  const clean = sanitizePiBaseUrl(baseUrl);
  if (!clean) return '';
  if (/^https:\/\//i.test(clean)) {
    return `${clean.replace(/^https:\/\//i, 'wss://')}/ws`;
  }
  return `${clean.replace(/^http:\/\//i, 'ws://')}/ws`;
}

export const DEFAULT_PI_BASE_URL =
  sanitizePiBaseUrl(import.meta.env.VITE_API_URL) || FALLBACK_PI_URL;

function readManualOverride() {
  try {
    const mode = localStorage.getItem(PI_URL_MODE_KEY);
    if (mode !== 'manual') return '';
    const saved = sanitizePiBaseUrl(localStorage.getItem(PI_URL_STORAGE_KEY));
    // Never let a stale copy of the fallback URL block AUTO/RTDB discovery.
    if (!saved || saved.toLowerCase() === FALLBACK_PI_URL.toLowerCase()) {
      localStorage.removeItem(PI_URL_MODE_KEY);
      localStorage.removeItem(PI_URL_STORAGE_KEY);
      return '';
    }
    return saved;
  } catch {
    return '';
  }
}

let manualOverrideUrl = readManualOverride();
let rtdbApiUrl = '';
let rtdbUpdatedAt = null;
let rtdbStatus = rtdb ? 'idle' : 'unavailable';
let rtdbError = null;

function resolveBaseUrl() {
  if (manualOverrideUrl) {
    return { url: manualOverrideUrl, source: 'manual' };
  }
  if (rtdbApiUrl) {
    return { url: rtdbApiUrl, source: 'rtdb' };
  }
  return { url: DEFAULT_PI_BASE_URL, source: 'fallback' };
}

let resolved = resolveBaseUrl();
const listeners = new Set();

function notifyListeners() {
  const snap = getPiConnectionSnapshot();
  listeners.forEach((fn) => fn(snap));
}

function recomputeAndNotify(force = false) {
  const next = resolveBaseUrl();
  const changed = next.url !== resolved.url || next.source !== resolved.source;
  resolved = next;
  if (changed || force) {
    notifyListeners();
  }
}

export function getPiBaseUrl() {
  return resolved.url;
}

export function getPiWsUrl(baseUrl = resolved.url) {
  return httpToWsUrl(baseUrl);
}

export function getPiStreamUrl(baseUrl = resolved.url) {
  const clean = sanitizePiBaseUrl(baseUrl);
  return clean ? `${clean}/stream` : '';
}

export function getPiSnapshotUrl(baseUrl = resolved.url) {
  const clean = sanitizePiBaseUrl(baseUrl);
  return clean ? `${clean}/snapshot` : '';
}

export function getPiEndpoint(pathname = '', baseUrl = resolved.url) {
  const clean = sanitizePiBaseUrl(baseUrl);
  const path = String(pathname ?? '').trim().replace(/^\/+/, '');
  if (!clean) return path ? `/${path}` : '/';
  return path ? `${clean}/${path}` : clean;
}

export function getActivePiPresetId() {
  if (!manualOverrideUrl) return 'public';
  const clean = manualOverrideUrl.toLowerCase();
  const match = PI_URL_PRESETS.find((p) => !p.isAuto && p.url.toLowerCase() === clean);
  return match ? match.id : 'custom';
}

export function getPiConnectionSnapshot() {
  return {
    baseUrl: resolved.url,
    wsUrl: getPiWsUrl(resolved.url),
    streamUrl: getPiStreamUrl(resolved.url),
    snapshotUrl: getPiSnapshotUrl(resolved.url),
    presetId: getActivePiPresetId(),
    source: resolved.source, // 'manual' | 'rtdb' | 'fallback'
    manualOverride: Boolean(manualOverrideUrl),
    rtdbUrl: rtdbApiUrl || null,
    rtdbUpdatedAt,
    rtdbStatus,
    rtdbError,
  };
}

/** Explicitly pin a manual override (LAN / TS / Custom URL) in localStorage. */
export function setPiBaseUrl(nextRaw) {
  const next = sanitizePiBaseUrl(nextRaw);
  if (!next) return resolved.url;
  manualOverrideUrl = next;
  try {
    localStorage.setItem(PI_URL_MODE_KEY, 'manual');
    localStorage.setItem(PI_URL_STORAGE_KEY, next);
  } catch {
    // Ignore storage errors
  }
  recomputeAndNotify(true);
  return resolved.url;
}

/** Clear any manual override and return to AUTO / PUBLIC (RTDB discovery). */
export function setPiAutoMode() {
  manualOverrideUrl = '';
  try {
    localStorage.removeItem(PI_URL_MODE_KEY);
    localStorage.removeItem(PI_URL_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  recomputeAndNotify(true);
  return resolved.url;
}

export function subscribePiConnection(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// ── Real-time Firebase RTDB listener for rover_config/live ───────────────────
let rtdbUnsub = null;
let rtdbRefCount = 0;

export function startRoverConfigListener() {
  if (!rtdb) {
    rtdbStatus = 'unavailable';
    rtdbError = 'Realtime Database is not configured';
    console.warn('[TRINETRA RTDB] Cannot listen on rover_config/live: RTDB is not configured.');
    notifyListeners();
    return () => {};
  }

  rtdbRefCount += 1;
  if (!rtdbUnsub) {
    rtdbStatus = 'listening';
    rtdbError = null;
    notifyListeners();

    const configRef = ref(rtdb, 'rover_config/live');
    console.info('[TRINETRA RTDB] Subscribing to rover_config/live');
    rtdbUnsub = onValue(
      configRef,
      (snap) => {
        if (!snap.exists()) {
          rtdbApiUrl = '';
          rtdbUpdatedAt = null;
          rtdbStatus = 'missing';
          rtdbError = null;
          console.warn('[TRINETRA RTDB] rover_config/live does not exist; using fallback URL.');
          recomputeAndNotify(true);
          return;
        }
        const data = snap.val();
        const rawUrl = typeof data === 'string' ? data : data?.api_url;
        const url = sanitizePiBaseUrl(rawUrl);
        const updatedAt = typeof data?.updated_at === 'string' ? data.updated_at : null;

        rtdbApiUrl = url;
        rtdbUpdatedAt = updatedAt;
        rtdbStatus = url ? 'live' : 'missing';
        rtdbError = null;
        if (url) {
          console.info('[TRINETRA RTDB] Live api_url received:', url, updatedAt ? `(${updatedAt})` : '');
        } else {
          console.warn('[TRINETRA RTDB] rover_config/live exists but api_url is empty:', data);
        }
        recomputeAndNotify(true);
      },
      (err) => {
        rtdbStatus = 'error';
        rtdbError = err?.message || 'Permission denied or offline';
        console.error('[TRINETRA RTDB] Failed to read rover_config/live:', err);
        recomputeAndNotify(true);
      },
    );
  }

  return () => {
    rtdbRefCount -= 1;
    if (rtdbRefCount <= 0) {
      rtdbRefCount = 0;
      if (rtdbUnsub) {
        rtdbUnsub();
        rtdbUnsub = null;
      }
    }
  };
}
