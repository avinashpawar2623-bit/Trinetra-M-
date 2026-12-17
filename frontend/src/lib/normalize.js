/**
 * Normalizers for raw RTDB and Pi WebSocket payloads.
 * They coerce types defensively so components can rely on:
 * boolean | null, number | null, or NO_ECHO.
 */
import { NO_ECHO } from '../config/constants';

export function toBool(value) {
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === '1' || value === 'true') return true;
  if (value === 0 || value === '0' || value === 'false') return false;
  return null;
}

export function toNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Distance is a number (cm), the NO_ECHO sentinel, or null when absent. */
export function toDistance(value) {
  if (typeof value === 'string' && value.trim().toLowerCase() === NO_ECHO) return NO_ECHO;
  return toNumber(value);
}

function toPct(value) {
  const n = toNumber(value);
  if (n === null) return null;
  return Math.max(0, Math.min(100, n));
}

function readMqPct(raw, name) {
  return toPct(
    raw[`${name}Pct`] ??
      raw[`${name}Percent`] ??
      raw[`${name}_pct`] ??
      raw[`${name}_percent`] ??
      raw[`${name}Level`] ??
      raw[`${name}_level`],
  );
}

export function normalizeSensors(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    mq2: toBool(raw.mq2),
    mq5: toBool(raw.mq5),
    mq6: toBool(raw.mq6),
    mq7: toBool(raw.mq7),
    mq9: toBool(raw.mq9),
    mq135: toBool(raw.mq135),
    mq2Pct: readMqPct(raw, 'mq2'),
    mq5Pct: readMqPct(raw, 'mq5'),
    mq6Pct: readMqPct(raw, 'mq6'),
    mq7Pct: readMqPct(raw, 'mq7'),
    mq9Pct: readMqPct(raw, 'mq9'),
    mq135Pct: readMqPct(raw, 'mq135'),
    flame: toBool(raw.flame),
    pump: toBool(raw.pump),
    pumpFault: toBool(raw.pumpFault),
    pumpRuntimeS: toNumber(raw.pumpRuntimeS),
    distanceFront: toDistance(raw.distanceFront),
    distanceRear: toDistance(raw.distanceRear),
    temperature: toNumber(raw.temperature),
    humidity: toNumber(raw.humidity),
    battery: toNumber(raw.battery),
    updatedAt: toNumber(raw.updatedAt),
  };
}

export function normalizeLinkMode(value) {
  if (typeof value !== 'string') return null;
  const upper = value.trim().toUpperCase();
  if (upper === 'WIFI' || upper === 'WI-FI') return 'WIFI';
  if (upper === 'LORA' || upper === 'LO-RA') return 'LORA';
  return null;
}

export function normalizeStatus(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    connected: toBool(raw.connected),
    lastSeen: toNumber(raw.lastSeen),
    link: normalizeLinkMode(raw.link),
    roverId: typeof raw.roverId === 'string' && raw.roverId.trim() ? raw.roverId.trim() : null,
    rssi: toNumber(raw.rssi),
    snr: toNumber(raw.snr),
    packetLoss: toNumber(raw.packetLoss),
    spreadingFactor: toNumber(raw.spreadingFactor ?? raw.sf),
    bufferedImages: toNumber(raw.bufferedImages ?? raw.buffered_images),
    captureIntervalS: toNumber(raw.captureIntervalS ?? raw.capture_interval_s),
  };
}

export function normalizePose(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const lat = toNumber(raw.lat);
  const lon = toNumber(raw.lon);
  const headingRaw = toNumber(raw.heading);
  const heading = headingRaw === null ? null : ((headingRaw % 360) + 360) % 360;
  const speed = toNumber(raw.speed);
  const sats = toNumber(raw.sats);
  const hdop = toNumber(raw.hdop);
  const timestamp = toNumber(raw.timestamp);

  let hasFix = false;
  let fixLabel = 'NO FIX';
  if (typeof raw.fix === 'boolean') {
    hasFix = raw.fix;
    fixLabel = raw.fix ? 'FIX' : 'NO FIX';
  } else if (typeof raw.fix === 'number') {
    hasFix = raw.fix > 0;
    fixLabel = raw.fix === 0 ? 'NO FIX' : raw.fix === 1 ? '2D FIX' : raw.fix === 2 ? '3D FIX' : raw.fix >= 3 ? 'RTK/DGPS' : 'FIX';
  } else if (typeof raw.fix === 'string') {
    const s = raw.fix.trim().toUpperCase();
    hasFix = Boolean(s && s !== '0' && s !== 'NONE' && s !== 'NO FIX' && s !== 'FALSE');
    fixLabel = s || (hasFix ? 'FIX' : 'NO FIX');
  } else if (lat !== null && lon !== null && (lat !== 0 || lon !== 0)) {
    hasFix = true;
    fixLabel = 'FIX';
  }

  return {
    lat,
    lon,
    heading,
    speed,
    fix: hasFix,
    fixLabel,
    rawFix: raw.fix ?? null,
    sats,
    hdop,
    timestamp,
  };
}

/**
 * RTDB stores arrays as objects when keys are sparse, so accept both.
 * Invalid objects (bad bbox, missing label) are dropped.
 */
export function normalizeDetections(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const list = Array.isArray(raw.objects) ? raw.objects : Object.values(raw.objects || {});

  const objects = list
    .map((obj) => {
      if (!obj || typeof obj.label !== 'string') return null;
      const bbox = Array.isArray(obj.bbox) ? obj.bbox : Object.values(obj.bbox || {});
      const nums = bbox.map(toNumber);
      if (nums.length !== 4 || nums.some((n) => n === null)) return null;
      return { label: obj.label, confidence: toNumber(obj.confidence) ?? 0, bbox: nums };
    })
    .filter(Boolean);

  return {
    timestamp: toNumber(raw.timestamp),
    frameWidth: toNumber(raw.frameWidth) || 640,
    frameHeight: toNumber(raw.frameHeight) || 480,
    objects,
  };
}

export function normalizeCamera(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const url = typeof raw.streamUrl === 'string' ? raw.streamUrl.trim() : '';
  return { streamUrl: url || null };
}

// ── Pi FastAPI normalizers ────────────────────────────────────────────────────

export function normalizePiSensors(raw) {
  if (!raw || typeof raw !== 'object') return null;

  function piDist(v) {
    const n = toNumber(v);
    if (n === null) return null;
    return n < 0 ? NO_ECHO : n;
  }

  function piNum(v) {
    const n = toNumber(v);
    return n === null || n < 0 ? null : n;
  }

  return {
    mq2: optionalBool(raw, ['mq2', 'mq2_alert', 'gas_mq2']),
    mq5: optionalBool(raw, ['mq5', 'mq5_alert', 'gas_mq5']),
    mq6: optionalBool(raw, ['mq6', 'mq6_alert', 'gas_mq6']),
    mq7: optionalBool(raw, ['mq7', 'mq7_alert', 'gas_mq7']),
    mq9: optionalBool(raw, ['mq9', 'mq9_alert', 'gas_mq9']),
    mq135: optionalBool(raw, ['mq135', 'mq135_alert', 'gas_mq135']),
    mq2Pct: readMqPct(raw, 'mq2'),
    mq5Pct: readMqPct(raw, 'mq5'),
    mq6Pct: readMqPct(raw, 'mq6'),
    mq7Pct: readMqPct(raw, 'mq7'),
    mq9Pct: readMqPct(raw, 'mq9'),
    mq135Pct: readMqPct(raw, 'mq135'),
    flame: optionalBool(raw, ['flame', 'fire', 'flame_detected', 'fire_detected', 'flameDetected', 'fireDetected']),
    pump: optionalBool(raw, ['pump', 'pump_on', 'pumpOn', 'water_pump']),
    pumpFault: optionalBool(raw, ['pump_fault', 'pumpFault']),
    pumpRuntimeS: optionalNumber(raw, ['pump_runtime_s', 'pumpRuntimeS']),
    distanceFront: piDist(raw.dist1_cm ?? raw.distanceFront),
    distanceRear: piDist(raw.dist2_cm ?? raw.distanceRear),
    temperature: piNum(raw.temp_c ?? raw.temperature),
    humidity: piNum(raw.humidity),
    fps: toNumber(raw.fps),
    battery: piNum(raw.battery),
    deviceTimestamp: toNumber(raw.timestamp ?? raw.ts),
  };
}

function optionalBool(raw, keys) {
  for (const key of keys) {
    if (raw[key] !== undefined && raw[key] !== null) return toBool(raw[key]);
  }
  return null;
}

function optionalNumber(raw, keys) {
  for (const key of keys) {
    if (raw[key] !== undefined && raw[key] !== null) {
      const n = toNumber(raw[key]);
      return n !== null && n >= 0 ? n : null;
    }
  }
  return undefined;
}

export function normalizePiStatus(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    connected: toBool(raw.esp_connected),
    lastSeen: Date.now(),
    link: normalizeLinkMode(raw.link),
    rssi: toNumber(raw.rssi),
    snr: toNumber(raw.snr),
    packetLoss: toNumber(raw.packetLoss ?? raw.packet_loss),
    spreadingFactor: toNumber(raw.spreadingFactor ?? raw.sf),
    bufferedImages: toNumber(raw.bufferedImages ?? raw.buffered_images),
    captureIntervalS: toNumber(raw.captureIntervalS ?? raw.capture_interval_s),
  };
}

export function normalizePiDetections(raw) {
  if (!raw) return null;
  const list = Array.isArray(raw) ? raw : (Array.isArray(raw?.objects) ? raw.objects : []);
  const objects = list
    .map((obj) => {
      const label = typeof obj?.class === 'string' ? obj.class : obj?.label;
      if (!obj || typeof label !== 'string') return null;
      const bbox = Array.isArray(obj.bbox) ? obj.bbox.map(toNumber) : [];
      const box = bbox.length === 4 && bbox.every((n) => n !== null) ? bbox : [0, 0, 0, 0];
      return {
        label,
        confidence: toNumber(obj.conf ?? obj.confidence) ?? 0,
        bbox: box,
      };
    })
    .filter(Boolean);

  return {
    timestamp: toNumber(raw.timestamp) || Date.now(),
    frameWidth: toNumber(raw.frameWidth) || 640,
    frameHeight: toNumber(raw.frameHeight) || 480,
    objects,
  };
}
