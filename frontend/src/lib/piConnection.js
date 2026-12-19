/**
 * Single source of truth for the Raspberry Pi backend URL.
 *
 * Priority order:
 *   1. Manual override in localStorage (ONLY when user explicitly clicks LAN,
 *      TS, or saves a Custom URL).
 *   2. Real-time Firestore document `rover_config/live` (`api_url`, `updated_at`)
 *      when in default AUTO / PUBLIC mode.
 *   3. Fallback: `import.meta.env.VITE_API_URL` or `https://vsit.tail13799b.ts.net`
 *      until Firestore responds.
 *
 * Automatically derives wss:// for https:// URLs and ws:// for http:// URLs.
 */
import { doc, onSnapshot } from 'firebase/firestore';
import { firestore } from './firebase';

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
    description: 'Auto-discovers live URL from Firestore rover_config/live',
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
    return sanitizePiBaseUrl(localStorage.getItem(PI_URL_STORAGE_KEY));
  } catch {
    return '';
  }
}

let manualOverrideUrl = readManualOverride();
let firestoreApiUrl = '';
let firestoreUpdatedAt = null;
let firestoreStatus = firestore ? 'idle' : 'unavailable';
let firestoreError = null;

function resolveBaseUrl() {
  if (manualOverrideUrl) {
    return { url: manualOverrideUrl, source: 'manual' };
  }
  if (firestoreApiUrl) {
    return { url: firestoreApiUrl, source: 'firestore' };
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
    source: resolved.source, // 'manual' | 'firestore' | 'fallback'
    manualOverride: Boolean(manualOverrideUrl),
    firestoreUrl: firestoreApiUrl || null,
    firestoreUpdatedAt,
    firestoreStatus,
    firestoreError,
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

/** Clear any manual override and return to AUTO / PUBLIC (Firestore discovery). */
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

// ── Real-time Firestore listener for rover_config/live ───────────────────────
let fsUnsub = null;
let fsRefCount = 0;

export function startRoverConfigListener() {
  if (!firestore) {
    firestoreStatus = 'unavailable';
    firestoreError = 'Firestore is not configured';
    notifyListeners();
    return () => {};
  }

  fsRefCount += 1;
  if (!fsUnsub) {
    firestoreStatus = 'listening';
    firestoreError = null;
    notifyListeners();

    const docRef = doc(firestore, 'rover_config', 'live');
    fsUnsub = onSnapshot(
      docRef,
      (snap) => {
        if (!snap.exists()) {
          firestoreApiUrl = '';
          firestoreUpdatedAt = null;
          firestoreStatus = 'missing';
          firestoreError = null;
          recomputeAndNotify(true);
          return;
        }
        const data = snap.data();
        const url = sanitizePiBaseUrl(data?.api_url);
        const updatedAt = typeof data?.updated_at === 'string' ? data.updated_at : null;

        firestoreApiUrl = url;
        firestoreUpdatedAt = updatedAt;
        firestoreStatus = url ? 'live' : 'missing';
        firestoreError = null;
        recomputeAndNotify(true);
      },
      (err) => {
        firestoreStatus = 'error';
        firestoreError = err?.message || 'Permission denied or offline';
        recomputeAndNotify(true);
      },
    );
  }

  return () => {
    fsRefCount -= 1;
    if (fsRefCount <= 0) {
      fsRefCount = 0;
      if (fsUnsub) {
        fsUnsub();
        fsUnsub = null;
      }
    }
  };
}
