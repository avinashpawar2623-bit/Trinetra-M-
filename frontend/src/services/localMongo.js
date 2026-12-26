/**
 * MongoDB storage client (via /api/storage/* — same-origin Vercel serverless
 * in production, Vite /api proxy in dev, or VITE_API_BASE_URL when set).
 */
import { API_BASE_URL, resolveApiUrl } from '../config/constants';

function storageUrl(subpath) {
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

function toTimestampMs(d) {
  for (const val of [d.timestamp, d.capturedAt, d.createdAt, d.savedAt]) {
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string') {
      const parsed = Date.parse(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return Date.now();
}

function normalizeMongoImage(d) {
  if (!d || typeof d !== 'object') return null;
  const b64 = d.jpg_b64 || d.thumbB64 || d.data || null;
  const dataUri =
    typeof b64 === 'string' && b64.trim()
      ? (b64.startsWith('data:') ? b64 : `data:image/jpeg;base64,${b64}`)
      : null;
  const directUrl = d.image_url || d.imageUrl || d.url || d.thumbUrl || d.dataUrl || null;
  return {
    ...d,
    id: d.id || d.externalId || String(d._id || d.timestamp || Date.now()),
    source: d.source === 'wifi' || d.source === 'pi-sync' ? d.source : 'lora',
    thumbUrl: d.thumbUrl || dataUri || directUrl || null,
    url: directUrl || dataUri || d.thumbUrl || null,
    width: Number(d.width) || 320,
    height: Number(d.height) || 240,
    detections: Array.isArray(d.detections) ? d.detections : [],
    timestamp: toTimestampMs(d),
  };
}

export async function fetchLocalImagesPage({ limit = 24, before = null, skip = 0 } = {}) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (typeof before === 'number' && Number.isFinite(before) && before > 0) {
    params.set('before', String(before));
  } else if (typeof skip === 'number' && skip > 0) {
    params.set('skip', String(skip));
  }
  const url = storageUrl(`images?${params.toString()}`);
  if (!url) {
    return { items: [], hasMore: false, nextBefore: null, nextSkip: null, error: 'Storage API URL is not configured' };
  }
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    if (!res.ok) {
      let detail = '';
      try {
        const body = await res.json();
        detail = body?.error || '';
      } catch {
        detail = '';
      }
      return {
        items: [],
        hasMore: false,
        nextBefore: null,
        nextSkip: null,
        error: `MongoDB images API returned HTTP ${res.status}${detail ? `: ${detail}` : ''}`,
      };
    }
    const data = await res.json();
    const rawItems = Array.isArray(data?.items) ? data.items : (Array.isArray(data) ? data : []);
    return {
      items: rawItems.map(normalizeMongoImage).filter(Boolean),
      hasMore: Boolean(data?.hasMore),
      nextBefore: typeof data?.nextBefore === 'number' ? data.nextBefore : null,
      nextSkip: typeof data?.nextSkip === 'number' ? data.nextSkip : null,
      error: null,
    };
  } catch (err) {
    return {
      items: [],
      hasMore: false,
      nextBefore: null,
      nextSkip: null,
      error: `Failed to fetch MongoDB images: ${err?.message || 'request timed out'}`,
    };
  }
}

export async function fetchLocalImages(limit = 24) {
  const res = await fetchLocalImagesPage({ limit });
  return res.items;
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
