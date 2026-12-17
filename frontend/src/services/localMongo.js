/**
 * Local MongoDB storage client (via the Express backend /api/storage/*).
 * Only sends requests when VITE_API_BASE_URL is configured or in Vite dev mode
 * (where /api proxies to localhost:3001). Never hits relative /api on Vercel.
 */
import { API_BASE_URL, resolveApiUrl } from '../config/constants';

function storageUrl(subpath) {
  if (!API_BASE_URL && !import.meta.env.DEV) return null;
  return resolveApiUrl(`api/storage/${subpath}`, API_BASE_URL);
}

async function postJson(subpath, body) {
  const url = storageUrl(subpath);
  if (!url) return null;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(3000),
    });
    return res.ok ? res.json() : null;
  } catch {
    return null;
  }
}

async function getJson(subpath) {
  const url = storageUrl(subpath);
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    return res.ok ? res.json() : null;
  } catch {
    return null;
  }
}

export function saveLocalTelemetry(sensors, linkMode) {
  if (!sensors) return Promise.resolve(null);
  return postJson('telemetry', {
    ...sensors,
    linkMode: linkMode || null,
    timestamp: sensors.updatedAt || Date.now(),
  });
}

export function saveLocalEvent(event) {
  return postJson('events', {
    ...event,
    timestamp: event.clientTs || event.timestamp || Date.now(),
  });
}

export async function fetchLocalEvents(limit = 25) {
  const data = await getJson(`events?limit=${encodeURIComponent(limit)}`);
  return Array.isArray(data?.items) ? data.items : [];
}

export function saveLocalImage(image) {
  if (!image) return Promise.resolve(null);
  return postJson('images', image);
}

export async function fetchLocalImages(limit = 50) {
  const data = await getJson(`images?limit=${encodeURIComponent(limit)}`);
  return Array.isArray(data?.items) ? data.items : [];
}

export function fetchLocalMongoStatus() {
  return getJson('status');
}
