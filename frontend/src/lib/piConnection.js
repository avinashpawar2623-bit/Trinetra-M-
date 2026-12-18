/**
 * Single source of truth for the Raspberry Pi backend URL.
 * Saved in localStorage so operators can switch instantly between:
 *   - Local Wi-Fi (default / lowest lag): http://vsit.local:8000
 *   - Remote Tailscale (direct WireGuard): http://100.110.150.72:8000
 *   - Custom URL
 *
 * Avoids any hardcoded dependency on slow Tailscale Funnel URLs.
 */

export const PI_URL_STORAGE_KEY = 'trinetra.piBaseUrl';

export const PI_URL_PRESETS = [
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

export const DEFAULT_PI_BASE_URL = PI_URL_PRESETS[0].url;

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

function isLegacyFunnelUrl(url) {
  return /tail13799b\.ts\.net/i.test(String(url ?? ''));
}

function readInitialBaseUrl() {
  try {
    const saved = sanitizePiBaseUrl(localStorage.getItem(PI_URL_STORAGE_KEY));
    if (saved && !isLegacyFunnelUrl(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }

  const envHost = String(import.meta.env.VITE_PI_HOST ?? '').trim();
  const envPort = String(import.meta.env.VITE_PI_PORT ?? '').trim();
  if (envHost && !isLegacyFunnelUrl(envHost)) {
    const cleanHost = envHost.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const scheme = /^https:\/\//i.test(envHost) ? 'https' : 'http';
    const portSuffix = envPort && !cleanHost.includes(':') ? `:${envPort}` : '';
    return sanitizePiBaseUrl(`${scheme}://${cleanHost}${portSuffix}`);
  }

  return DEFAULT_PI_BASE_URL;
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
  if (!next || next === currentBaseUrl) return currentBaseUrl;
  currentBaseUrl = next;
  try {
    localStorage.setItem(PI_URL_STORAGE_KEY, next);
  } catch {
    // Ignore storage errors
  }
  const snap = getPiConnectionSnapshot();
  listeners.forEach((fn) => fn(snap));
  return currentBaseUrl;
}

export function subscribePiConnection(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

