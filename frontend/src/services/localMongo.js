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

function normalizeMongoImage(d) {
  if (!d || typeof d !== 'object') return null;
  const b64 = d.jpg_b64 || d.thumbB64 || null;
  const dataUri =
    typeof b64 === 'string' && b64.trim()
      ? (b64.startsWith('data:') ? b64 : `data:image/jpeg;base64,${b64}`)
      : null;
  return {
    ...d,
    id: d.id || d.externalId || String(d._id || d.timestamp || Date.now()),
    source: d.source === 'wifi' || d.source === 'pi-sync' ? d.source : 'lora',
    thumbUrl: d.thumbUrl || dataUri || d.url || null,
    url: d.url || dataUri || d.thumbUrl || null,
    width: Number(d.width) || 320,
    height: Number(d.height) || 240,
    detections: Array.isArray(d.detections) ? d.detections : [],
    timestamp: typeof d.timestamp === 'number' ? d.timestamp : Date.now(),
  };
}

export async function fetchLocalImages(limit = 50) {
  const data = await getJson(`images?limit=${encodeURIComponent(limit)}`);
  if (!Array.isArray(data?.items)) return [];
  return data.items.map(normalizeMongoImage).filter(Boolean);
}

export function saveLocalGas(gas) {
  if (!gas) return Promise.resolve(null);
  return postJson('gas', {
    ...gas,
    timestamp: gas.timestamp || Date.now(),
  });
}

export async function fetchLocalGas(limit = 100) {
  const data = await getJson(`gas?limit=${encodeURIComponent(limit)}`);
  return Array.isArray(data?.items) ? data.items : [];
}

export function fetchLocalMongoStatus() {
  return getJson('status');
}
