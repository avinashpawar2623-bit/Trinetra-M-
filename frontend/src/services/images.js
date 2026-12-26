/**
 * Images data adapter.
 * Abstracts Firestore `images` collection + RTDB captureRequest command
 * behind a clean interface so the storage backend can be swapped without
 * changing UI components.
 *
 * Supports VITE_USE_MOCK_DATA=true for offline UI development and verification.
 */
import {
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
} from 'firebase/firestore';
import { ref, set } from 'firebase/database';
import {
  API_BASE_URL,
  IMAGES_COLLECTION,
  IMAGES_REALTIME_LIMIT,
  PI_BASE_URL,
  RTDB_PATHS,
  USE_MOCK_DATA,
  resolveApiUrl,
} from '../config/constants';
import { firestore, rtdb, firebaseConfigError } from '../lib/firebase';
import { fetchLocalImagesPage, saveLocalImage } from './localMongo';

function toMillis(val) {
  if (!val) return null;
  if (typeof val.toMillis === 'function') return val.toMillis();
  if (typeof val === 'number') return val;
  return null;
}

function normalizeImageDoc(id, d) {
  if (!d || typeof d !== 'object') return null;
  const srcUrl = typeof d.url === 'string' && d.url.trim() ? d.url.trim() : null;
  const rawB64 = typeof d.thumbB64 === 'string' && d.thumbB64.trim()
    ? d.thumbB64
    : (typeof d.jpg_b64 === 'string' && d.jpg_b64.trim() ? d.jpg_b64 : null);
  const thumb = rawB64
    ? (rawB64.startsWith('data:') ? rawB64 : `data:image/jpeg;base64,${rawB64}`)
    : null;

  // Support single-object fields (label, confidence, bbox) or array `detections`
  let detections = Array.isArray(d.detections) ? d.detections : [];
  if (!detections.length && d.label) {
    detections = [
      {
        label: d.label,
        confidence: typeof d.confidence === 'number' ? d.confidence : 0,
        bbox: Array.isArray(d.bbox) && d.bbox.length === 4 ? d.bbox : null,
      },
    ];
  }

  const validSource =
    d.source === 'wifi' || d.source === 'pi-sync' ? d.source : 'lora';

  return {
    id,
    timestamp: toMillis(d.capturedAt) ?? toMillis(d.timestamp) ?? Date.now(),
    uploadedAt: toMillis(d.uploadedAt) ?? toMillis(d.timestamp) ?? null,
    url: srcUrl || thumb || null,
    thumbUrl: thumb || srcUrl || null,
    width: Number(d.width) || 320,
    height: Number(d.height) || 240,
    source: validSource,
    buffered: Boolean(d.buffered || validSource === 'pi-sync'),
    label: d.label || detections[0]?.label || null,
    confidence: typeof d.confidence === 'number' ? d.confidence : detections[0]?.confidence ?? null,
    detections,
    lat: typeof d.lat === 'number' ? d.lat : null,
    lon: typeof d.lon === 'number' ? d.lon : null,
    note: typeof d.note === 'string' ? d.note : null,
    chunksReceived: typeof d.chunksReceived === 'number' ? d.chunksReceived : null,
    totalChunks: typeof d.totalChunks === 'number' ? d.totalChunks : null,
  };
}

// ── Mock generator for VITE_USE_MOCK_DATA=true ───────────────────────────────
function makeMockSvgDataUri(title, subtitle, accent = '#4FB3D9', partial = false) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">
    <rect width="640" height="480" fill="#0d1115"/>
    <g stroke="#232B33" stroke-width="1">
      <line x1="0" y1="120" x2="640" y2="120"/>
      <line x1="0" y1="240" x2="640" y2="240"/>
      <line x1="0" y1="360" x2="640" y2="360"/>
      <line x1="160" y1="0" x2="160" y2="480"/>
      <line x1="320" y1="0" x2="320" y2="480"/>
      <line x1="480" y1="0" x2="480" y2="480"/>
    </g>
    <rect x="180" y="140" width="120" height="210" fill="none" stroke="${accent}" stroke-width="1.5" stroke-dasharray="4 3"/>
    <line x1="310" y1="240" x2="330" y2="240" stroke="#4FB3D9" stroke-width="1"/>
    <line x1="320" y1="230" x2="320" y2="250" stroke="#4FB3D9" stroke-width="1"/>
    ${partial ? '<rect x="0" y="300" width="640" height="180" fill="#0A0C0E" fill-opacity="0.88"/>' : ''}
    <text x="20" y="36" fill="#D5DCE3" font-family="monospace" font-size="16">${title}</text>
    <text x="20" y="60" fill="#7B8794" font-family="monospace" font-size="13">${subtitle}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

let mockImagesCache = null;
const mockListeners = new Set();

function getMockImages() {
  if (mockImagesCache) return mockImagesCache;
  const baseTs = Date.now() - 120_000;
  mockImagesCache = [
    {
      id: 'mock-cap-05',
      timestamp: baseTs + 110_000,
      url: makeMockSvgDataUri('LORA RX // IN PROGRESS', 'CHUNKS 9/12 · 320x240', '#E0A030', true),
      thumbUrl: makeMockSvgDataUri('LORA RX // IN PROGRESS', 'CHUNKS 9/12 · 320x240', '#E0A030', true),
      width: 640,
      height: 480,
      source: 'lora',
      label: 'person',
      confidence: 0.87,
      detections: [{ label: 'person', confidence: 0.87, bbox: [180, 140, 120, 210] }],
      lat: 19.07621,
      lon: 72.87792,
      note: 'Sector B corridor thermal sweep',
      chunksReceived: 9,
      totalChunks: 12,
    },
    {
      id: 'mock-cap-04',
      timestamp: baseTs + 75_000,
      url: makeMockSvgDataUri('CAM-01 // LORA STILL', 'PERSON 0.92 · SECTOR B', '#E5534B', false),
      thumbUrl: makeMockSvgDataUri('CAM-01 // LORA STILL', 'PERSON 0.92 · SECTOR B', '#E5534B', false),
      width: 640,
      height: 480,
      source: 'lora',
      label: 'person',
      confidence: 0.92,
      detections: [{ label: 'person', confidence: 0.92, bbox: [180, 140, 120, 210] }],
      lat: 19.07614,
      lon: 72.87781,
      note: 'Detected near collapsed stairwell',
      chunksReceived: null,
      totalChunks: null,
    },
    {
      id: 'mock-cap-03',
      timestamp: baseTs + 40_000,
      url: makeMockSvgDataUri('PI BUFFER // SYNCED', '5S OFFLINE CAPTURE · 640x480', '#3FBF7F', false),
      thumbUrl: makeMockSvgDataUri('PI BUFFER // SYNCED', '5S OFFLINE CAPTURE · 640x480', '#3FBF7F', false),
      width: 640,
      height: 480,
      source: 'pi-sync',
      buffered: true,
      label: null,
      confidence: null,
      detections: [],
      lat: 19.07605,
      lon: 72.87771,
      note: 'Captured on Pi during network outage, synced on reconnect',
      chunksReceived: null,
      totalChunks: null,
    },
    {
      id: 'mock-cap-02',
      timestamp: baseTs + 15_000,
      url: makeMockSvgDataUri('CAM-01 // LORA STILL', 'BOTTLE 0.64 · DEBRIS FIELD', '#4FB3D9', false),
      thumbUrl: makeMockSvgDataUri('CAM-01 // LORA STILL', 'BOTTLE 0.64 · DEBRIS FIELD', '#4FB3D9', false),
      width: 640,
      height: 480,
      source: 'lora',
      label: 'bottle',
      confidence: 0.64,
      detections: [{ label: 'bottle', confidence: 0.64, bbox: [380, 270, 56, 95] }],
      lat: 19.07598,
      lon: 72.87764,
      note: null,
      chunksReceived: null,
      totalChunks: null,
    },
    {
      id: 'mock-cap-01',
      timestamp: baseTs,
      url: makeMockSvgDataUri('CAM-01 // HOME BASE', 'INITIAL CALIBRATION FRAME', '#4FB3D9', false),
      thumbUrl: makeMockSvgDataUri('CAM-01 // HOME BASE', 'INITIAL CALIBRATION FRAME', '#4FB3D9', false),
      width: 640,
      height: 480,
      source: 'wifi',
      label: null,
      confidence: null,
      detections: [],
      lat: 19.0759,
      lon: 72.87758,
      note: 'Home origin established',
      chunksReceived: null,
      totalChunks: null,
    },
  ];
  return mockImagesCache;
}

/**
 * Subscribe to the latest `max` images from Firestore, newest first.
 * Calls `onData({ images, lastDoc, hasMore, loading, error })`.
 */
export function subscribeLatestImages(max = IMAGES_REALTIME_LIMIT, onData) {
  if (USE_MOCK_DATA) {
    const publishMock = () => {
      const list = getMockImages().slice(0, max);
      onData({ images: list, lastDoc: null, hasMore: false, loading: false, error: null });
    };
    publishMock();
    mockListeners.add(publishMock);
    return () => mockListeners.delete(publishMock);
  }

  if (!firestore) {
    fetchLocalImagesPage({ limit: max }).then((mongoRes) => {
      onData({
        images: mongoRes.items,
        lastDoc: null,
        mongoNextBefore: mongoRes.nextBefore,
        mongoNextSkip: mongoRes.nextSkip,
        hasMore: mongoRes.hasMore,
        loading: false,
        error: mongoRes.items.length ? null : (mongoRes.error || firebaseConfigError || 'Firestore unavailable'),
      });
    });
    return () => {};
  }

  const q = query(
    collection(firestore, IMAGES_COLLECTION),
    orderBy('timestamp', 'desc'),
    limit(max),
  );

  return onSnapshot(
    q,
    async (snapshot) => {
      const images = snapshot.docs
        .map((doc) => normalizeImageDoc(doc.id, doc.data({ serverTimestamps: 'estimate' })))
        .filter(Boolean);
      for (const img of images) saveLocalImage(img);
      const lastDoc = snapshot.docs.length ? snapshot.docs[snapshot.docs.length - 1] : null;
      const mongoRes = await fetchLocalImagesPage({ limit: max });
      const mergedMap = new Map();
      for (const img of [...images, ...mongoRes.items]) {
        if (!mergedMap.has(img.id)) mergedMap.set(img.id, img);
      }
      const merged = [...mergedMap.values()]
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      onData({
        images: merged,
        lastDoc,
        mongoNextBefore: mongoRes.nextBefore,
        mongoNextSkip: mongoRes.nextSkip,
        hasMore: snapshot.docs.length >= max || mongoRes.hasMore,
        loading: false,
        error: merged.length ? null : mongoRes.error,
      });
    },
    async (err) => {
      const mongoRes = await fetchLocalImagesPage({ limit: max });
      onData({
        images: mongoRes.items,
        lastDoc: null,
        mongoNextBefore: mongoRes.nextBefore,
        mongoNextSkip: mongoRes.nextSkip,
        hasMore: mongoRes.hasMore,
        loading: false,
        error: mongoRes.items.length ? null : (mongoRes.error || err?.message || 'Failed to load images'),
      });
    },
  );
}

/**
 * Fetch an older page of images after `cursorDoc`.
 */
export async function fetchOlderImages(cursorDoc, pageSize = IMAGES_REALTIME_LIMIT) {
  if (USE_MOCK_DATA || !firestore || !cursorDoc) {
    return { images: [], lastDoc: null, hasMore: false };
  }
  const q = query(
    collection(firestore, IMAGES_COLLECTION),
    orderBy('timestamp', 'desc'),
    startAfter(cursorDoc),
    limit(pageSize),
  );
  const snapshot = await getDocs(q);
  const images = snapshot.docs
    .map((doc) => normalizeImageDoc(doc.id, doc.data({ serverTimestamps: 'estimate' })))
    .filter(Boolean);
  const lastDoc = snapshot.docs.length ? snapshot.docs[snapshot.docs.length - 1] : null;
  return {
    images,
    lastDoc,
    hasMore: snapshot.docs.length >= pageSize,
  };
}

let piBufferedCache = [];
const piBufferedListeners = new Set();

export function subscribePiBufferedImages(onList) {
  onList(piBufferedCache);
  piBufferedListeners.add(onList);
  return () => piBufferedListeners.delete(onList);
}

let pendingCapturesSupported = import.meta.env.VITE_ENABLE_PENDING_CAPTURES === 'true';

/**
 * Pull captures stored on the Raspberry Pi during an offline period once
 * network returns. Disabled by default so /captures/pending does not spam
 * 404 logs on pi_api.py deployments that do not expose that endpoint.
 */
export async function syncBufferedCaptures() {
  if (USE_MOCK_DATA || !pendingCapturesSupported) return { synced: 0 };

  const endpoint = PI_BASE_URL
    ? `${PI_BASE_URL}/captures/pending`
    : API_BASE_URL
      ? resolveApiUrl('api/captures/pending', API_BASE_URL)
      : null;

  if (!endpoint) return { synced: 0 };

  try {
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(4000) });
    if (res.status === 404) {
      pendingCapturesSupported = false;
      return { synced: 0 };
    }
    if (!res.ok) return { synced: 0 };
    const payload = await res.json();
    const list = Array.isArray(payload) ? payload : Array.isArray(payload?.images) ? payload.images : [];
    const normalized = list
      .map((item, idx) =>
        normalizeImageDoc(item.id || `pi-buf-${item.timestamp || Date.now()}-${idx}`, {
          ...item,
          source: 'pi-sync',
          buffered: true,
        }),
      )
      .filter(Boolean);

    if (normalized.length > 0) {
      for (const img of normalized) saveLocalImage(img);
      const merged = new Map();
      for (const img of [...normalized, ...piBufferedCache]) {
        merged.set(img.id, img);
      }
      piBufferedCache = [...merged.values()].sort((a, b) => b.timestamp - a.timestamp);
      piBufferedListeners.forEach((fn) => fn(piBufferedCache));
    }
    return { synced: normalized.length };
  } catch {
    return { synced: 0 };
  }
}

/**
 * Request a fresh still capture from the rover over RTDB.
 * Writes { requestedAt, status: 'pending' } to /rover/commands/captureRequest.
 */
export async function requestCapture() {
  const payload = { requestedAt: Date.now(), status: 'pending' };

  if (USE_MOCK_DATA) {
    const current = getMockImages();
    const id = `mock-cap-${Date.now()}`;
    const next = {
      id,
      timestamp: payload.requestedAt,
      url: makeMockSvgDataUri('CAM-01 // OPERATOR REQUEST', 'LORA STILL CAPTURED · 320x240', '#4FB3D9', false),
      thumbUrl: makeMockSvgDataUri('CAM-01 // OPERATOR REQUEST', 'LORA STILL CAPTURED · 320x240', '#4FB3D9', false),
      width: 640,
      height: 480,
      source: 'lora',
      label: null,
      confidence: null,
      detections: [],
      lat: 19.07625,
      lon: 72.87796,
      note: 'Manual capture request',
      chunksReceived: null,
      totalChunks: null,
    };
    mockImagesCache = [next, ...current];
    mockListeners.forEach((fn) => fn());
    return payload;
  }

  if (!rtdb) {
    throw new Error(firebaseConfigError || 'Realtime Database is not configured');
  }

  await set(ref(rtdb, RTDB_PATHS.captureRequest), payload);
  return payload;
}
