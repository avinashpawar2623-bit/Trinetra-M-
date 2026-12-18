/**
 * Single source of truth for the Raspberry Pi backend URL.
 * Saved in localStorage so operators can switch instantly between:
 *   - PUBLIC (default): https://vsit.tail13799b.ts.net
 *   - LAN:              http://vsit.local:8000
 *   - TS:               http://100.110.150.72:8000
 *   - Custom URL
 *
 * Automatically derives wss:// for https:// URLs and ws:// for http:// URLs.
 */

export const PI_URL_STORAGE_KEY = 'trinetra.piBaseUrl';

export const PI_URL_PRESETS = [
  {
    id: 'public',
    label: 'Public HTTPS',
    shortLabel: 'PUBLIC',
    url: 'https://vsit.tail13799b.ts.net',
    description: 'Default Tailscale Funnel HTTPS endpoint',
  },
  {
    id: 'wifi',
    label: 'Local Wi-Fi',
    shortLabel: 'LAN',
    url: 'http://vsit.local:8000',
    description: 'Lowest lag on local network',
  },
  {
    id: 'tailscale',
    label: 'Remote Tailscale',
    shortLabel: 'TS',
    url: 'http://100.110.150.72:8000',
    description: 'Direct WireGuard peer IP',
  },
];

export const DEFAULT_PI_BASE_URL =
  sanitizePiBaseUrl(import.meta.env.VITE_API_URL) || PI_URL_PRESETS[0].url;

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

function readInitialBaseUrl() {
  try {
    const saved = sanitizePiBaseUrl(localStorage.getItem(PI_URL_STORAGE_KEY));
    if (saved) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }

  const envApiUrl = sanitizePiBaseUrl(import.meta.env.VITE_API_URL);
  if (envApiUrl) {
    return envApiUrl;
  }

  const envHost = String(import.meta.env.VITE_PI_HOST ?? '').trim();
  const envPort = String(import.meta.env.VITE_PI_PORT ?? '').trim();
  if (envHost) {
    const cleanHost = envHost.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const scheme = /^https:\/\//i.test(envHost) ? 'https' : (envPort ? 'http' : 'https');
    const portSuffix = envPort && !cleanHost.includes(':') ? `:${envPort}` : '';
    return sanitizePiBaseUrl(`${scheme}://${cleanHost}${portSuffix}`);
  }

  return PI_URL_PRESETS[0].url;
}

let currentBaseUrl = readInitialBaseUrl();
const listeners = new Set();

export function getPiBaseUrl() {
  return currentBaseUrl;
}

export function getPiWsUrl(baseUrl = currentBaseUrl) {
  return httpToWsUrl(baseUrl);
}

export function getPiStreamUrl(baseUrl = currentBaseUrl) {
  const clean = sanitizePiBaseUrl(baseUrl);
  return clean ? `${clean}/stream` : '';
}

export function getPiSnapshotUrl(baseUrl = currentBaseUrl) {
  const clean = sanitizePiBaseUrl(baseUrl);
  return clean ? `${clean}/snapshot` : '';
}

export function getPiEndpoint(pathname = '', baseUrl = currentBaseUrl) {
  const clean = sanitizePiBaseUrl(baseUrl);
  const path = String(pathname ?? '').trim().replace(/^\/+/, '');
  if (!clean) return path ? `/${path}` : '/';
  return path ? `${clean}/${path}` : clean;
}

export function getActivePiPresetId(baseUrl = currentBaseUrl) {
  const clean = sanitizePiBaseUrl(baseUrl).toLowerCase();
  const match = PI_URL_PRESETS.find((p) => p.url.toLowerCase() === clean);
  return match ? match.id : 'custom';
}

export function getPiConnectionSnapshot() {
  return {
    baseUrl: currentBaseUrl,
    wsUrl: getPiWsUrl(currentBaseUrl),
    streamUrl: getPiStreamUrl(currentBaseUrl),
    snapshotUrl: getPiSnapshotUrl(currentBaseUrl),
    presetId: getActivePiPresetId(currentBaseUrl),
  };
}

export function setPiBaseUrl(nextRaw) {
  const next = sanitizePiBaseUrl(nextRaw);
  if (!next) return currentBaseUrl;
  // Always persist the operator's selection in localStorage so a refresh
  // keeps it selected even if it matches the initial default.
  try {
    localStorage.setItem(PI_URL_STORAGE_KEY, next);
  } catch {
    // Ignore storage errors
  }
  if (next === currentBaseUrl) return currentBaseUrl;
  currentBaseUrl = next;
  const snap = getPiConnectionSnapshot();
  listeners.forEach((fn) => fn(snap));
  return currentBaseUrl;
}

export function subscribePiConnection(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
