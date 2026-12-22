/**
 * Central configuration for the TRINETRA-M ground control dashboard.
 * All thresholds, timeouts, and tunables live here so behavior can be
 * adjusted without hunting through components.
 */
import { normalizeBaseUrl, resolveApiUrl } from '../lib/apiConfig';
import {
  getPiBaseUrl,
  getPiSnapshotUrl,
  getPiStreamUrl,
  getPiWsUrl,
} from '../lib/piConnection';

export { resolveApiUrl };

export const APP_VERSION = import.meta.env.VITE_APP_VERSION || '2.1.0';
export const ROVER_ID_DEFAULT = import.meta.env.VITE_ROVER_ID || 'TRINETRA-M1';
export const USE_MOCK_DATA = import.meta.env.VITE_USE_MOCK_DATA === 'true';
/**
 * Toggle LoRa / autonomous driving controls in the dashboard UI.
 * Keep false while operating strictly in manual mode; set VITE_ENABLE_AUTONOMY=true
 * (or change default to true) to re-enable Mode 4 / Mode 5 controls.
 */
export const AUTONOMY_ENABLED = import.meta.env.VITE_ENABLE_AUTONOMY === 'true';

const API_BASE = normalizeBaseUrl(import.meta.env.VITE_API_BASE_URL || '');
export const API_BASE_URL = API_BASE;
/**
 * Absolute URL for the Express backend health endpoint, or null when
 * VITE_API_BASE_URL is not set. Components MUST check for null before fetching —
 * a relative '/api/health' would hit Vercel and return 404.
 */
export const API_HEALTH_URL = API_BASE ? resolveApiUrl('api/health', API_BASE) : null;

// ---- Raspberry Pi FastAPI backend (initial defaults; live URL via piConnection.js) ----
/** Base HTTP URL for the Pi FastAPI (GET /sensors, POST /control, etc.). */
export const PI_BASE_URL = getPiBaseUrl();
/** WebSocket URL for real-time push (/ws sends data every 500 ms). */
export const PI_WS_URL = getPiWsUrl();
/** MJPEG stream URL — used directly as <img src={...} />. */
export const PI_STREAM_URL = getPiStreamUrl();
/** Single-JPEG snapshot URL — polled at ~10 fps as low-latency alternative to MJPEG. */
export const PI_SNAPSHOT_URL = getPiSnapshotUrl();
export const PI_WS_RECONNECT_MS = Number(import.meta.env.VITE_WS_RECONNECT_MS || 500);
export const PI_WS_MAX_RECONNECT_MS = Number(import.meta.env.VITE_WS_MAX_RECONNECT_MS || 30_000);

// ---- RTDB paths -----------------------------------------------------------
export const RTDB_PATHS = {
  sensors: 'rover/sensors',
  status: 'rover/status',
  detections: 'rover/detections',
  camera: 'rover/camera',
  pose: 'rover/pose',
  history: 'rover/history',
  captureRequest: 'rover/commands/captureRequest',
};

// ---- Firestore ------------------------------------------------------------
export const EVENTS_COLLECTION = 'events';
export const EVENT_LOG_LIMIT = 25;
export const IMAGES_COLLECTION = 'images';
export const IMAGES_REALTIME_LIMIT = 50;

// ---- Connection / staleness ----------------------------------------------
/** Per-link-mode staleness threshold (ms). */
export const STALE_STATUS_MS_BY_MODE = {
  WIFI: 10_000,
  LORA: 45_000,
};
/** Default staleness threshold (WIFI). */
export const STALE_STATUS_MS = STALE_STATUS_MS_BY_MODE.WIFI;
/** Packet interval above this triggers automatic LoRa inference when link field is absent. */
export const LORA_INFER_INTERVAL_MS = 3_000;
/** Grace period before failing over from Pi WebSocket to LoRa mode on disconnect. */
export const LORA_FAILOVER_GRACE_MS = 2_500;
/** Default rover still-capture interval when operating in LoRa / offline buffer mode. */
export const LORA_CAPTURE_INTERVAL_MS = 5_000;
/** Detection payloads older than this are hidden (prevents ghost boxes). */
export const STALE_DETECTION_MS = 2_000;
/** How often time-based checks (banner, stale detections) re-evaluate. */
export const CLOCK_TICK_MS = 1_000;
/** Sparkline window in ms (60 s). */
export const SPARKLINE_WINDOW_MS = 60_000;

// ---- Temperature (°C) -----------------------------------------------------
export const TEMP_THRESHOLDS = {
  warning: 60,  // >= 60°C → amber warning
  danger:  75,  // >= 75°C → red danger
};

// ---- Humidity (%) ---------------------------------------------------------
export const HUMIDITY_THRESHOLDS = {
  criticalLow: 10,
  low: 20,
  high: 80,
  criticalHigh: 90,
};

// ---- Distance (HC-SR04) ---------------------------------------------------
export const NO_ECHO = 'no echo';
export const DISTANCE_MAX_CM = 400;
export const DISTANCE_THRESHOLDS = {
  danger: 30,   // < 30 cm → red
  warning: 50,  // < 50 cm → amber
};

// ---- Battery (%) ----------------------------------------------------------
export const BATTERY_THRESHOLDS = {
  danger: 15,
  warning: 30,
};

// ---- Gas concentration (%) ------------------------------------------------
export const GAS_THRESHOLDS = {
  warning: 30,
  danger: 60,
};

// ---- Camera ---------------------------------------------------------------
export const CAMERA_ASPECT_RATIO = '4/3';
/**
 * Backend proxy endpoint for the MJPEG stream.
 * Only resolved when VITE_API_BASE_URL is configured (or in dev where Vite proxies /api).
 * Never falls back to /api/camera/stream on Vercel production deployments.
 */
export const CAMERA_PROXY_PATH = API_BASE
  ? resolveApiUrl('api/camera/stream', API_BASE)
  : (import.meta.env.DEV ? '/api/camera/stream' : null);

export const FORCE_CAMERA_PROXY = import.meta.env.VITE_FORCE_CAMERA_PROXY === 'true';

// ---- Map ------------------------------------------------------------------
export const MAP_TILE_URL =
  import.meta.env.VITE_MAP_TILE_URL ||
  'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
export const MAP_TILE_URL_LIGHT =
  import.meta.env.VITE_MAP_TILE_URL_LIGHT ||
  'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
export const MAP_TRAIL_MAX_POINTS = 2000;

// ---- Detection overlay ----------------------------------------------------
export const DETECTION_COLORS = {
  person: '#E5534B',
  default: '#4FB3D9',
};
export const OVERLAY_MIN_CONFIDENCE = 0.3;

// ---- 3D rover view --------------------------------------------------------
export const ROVER3D = {
  cameraFovDeg: 60,
  defaultMarkerRange: 2.5,
  coneMaxLength: 4,
  autoRotate: true,
  maxPixelRatio: 2,
  defaultQuality: 'auto',
  trailLength: 20,
  particleCount: { high: 300, low: 75 },
  bloom: { strength: 0.75, radius: 0.45, threshold: 0.82 },
  presetTweenMs: 600,
  clearRadius: 3,
};

// ---- Detection logging ----------------------------------------------------
export const PRIORITY_CLASSES = ['person'];
export const DETECTION_LOG_MIN_CONFIDENCE = 0.6;
export const DETECTION_LOG_DEBOUNCE_MS = 10_000;
export const FRONTEND_EVENT_LOGGING_ENABLED =
  import.meta.env.VITE_FRONTEND_EVENT_LOGGING !== 'false';
