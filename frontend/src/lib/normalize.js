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
    // Gas digital channels (dashboard alerts only — no buzzer for gas)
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
    // Gas analog voltages (ADS1115 0x48) & combined alert
    mq2V: toNumber(raw.mq2_v),
    mq6V: toNumber(raw.mq6_v),
    mq7V: toNumber(raw.mq7_v),
    mq135V: toNumber(raw.mq135_v),
    ads1115Ok: optionalBool(raw, ['ads1115_ok']),
    gasAlert: optionalBool(raw, ['gas_alert']),

    // Safety & environment
    flame: optionalBool(raw, ['flame', 'fire', 'flame_detected', 'fire_detected', 'flameDetected', 'fireDetected']),
    pump: optionalBool(raw, ['pump', 'pump_on', 'pumpOn', 'water_pump']),
    pumpFault: optionalBool(raw, ['pump_fault', 'pumpFault']),
    pumpRuntimeS: optionalNumber(raw, ['pump_runtime_s', 'pumpRuntimeS']),
    temperature: piNum(raw.temp_c ?? raw.temperature),
    humidity: piNum(raw.humidity),
    tiltAlert: optionalBool(raw, ['tilt_alert']),

    // Distance: HC-SR04 + VL53L1X via TCA9548A
    distanceFront: piDist(raw.dist1_cm ?? raw.distanceFront),
    distanceRear: piDist(raw.dist2_cm ?? raw.distanceRear),
    tofFrontCm: piDist(raw.tof_front_cm),
    tofRearCm: piDist(raw.tof_rear_cm),
    tofOk: optionalBool(raw, ['tof_ok']),

    // Power (INA219 0x40)
    busV: toNumber(raw.bus_v),
    currentA: toNumber(raw.current_a),
    powerW: toNumber(raw.power_w),
    ina219Ok: optionalBool(raw, ['ina219_ok']),
    battery: piNum(raw.battery),

    // IMU (MPU6050 0x68)
    pitchDeg: toNumber(raw.pitch_deg),
    rollDeg: toNumber(raw.roll_deg),
    accelG: toNumber(raw.accel_g),
    gyroDps: toNumber(raw.gyro_dps),
    mpu6050Ok: optionalBool(raw, ['mpu6050_ok']),

    // GPS
    gpsFix: optionalBool(raw, ['gps_fix']),
    gpsLat: toNumber(raw.gps_lat),
    gpsLon: toNumber(raw.gps_lon),
    gpsSats: toNumber(raw.gps_sats),
    gpsSpeedKmh: toNumber(raw.gps_speed_kmh),
    gpsAltM: toNumber(raw.gps_alt_m),
    gpsHdop: toNumber(raw.gps_hdop ?? raw.hdop),
    gpsOk: optionalBool(raw, ['gps_ok']),
    nav: normalizeNav(raw.nav),

    // LoRa Ra-01H (433 MHz offline fail-safe)
    loraOk: optionalBool(raw, ['lora_ok']),
    loraRssi: toNumber(raw.lora_rssi),
    loraLastRx: raw.lora_last_rx ?? null,

    // Wheel encoder (optional, currently disabled on Pi)
    encoderOk: optionalBool(raw, ['encoder_ok']),
    encoderTicks: toNumber(raw.encoder_ticks),
    encoderSpeedMps: toNumber(raw.encoder_speed_mps),
    encoderDistM: toNumber(raw.encoder_dist_m),

    // Pi & camera health
    fps: toNumber(raw.fps),
    cameraMode: typeof raw.camera_mode === 'string' ? raw.camera_mode : null,
    lux: toNumber(raw.lux),
    piTempC: toNumber(raw.pi_temp_c),
    yoloPaused: optionalBool(raw, ['yolo_paused']),
    espConnected: optionalBool(raw, ['esp_connected']),

    // Rover modes (strict separation: remote_mode 0/1/2 vs lora_auto_mode 0/4/5)
    remoteMode: toNumber(raw.remote_mode),
    autoMode: normalizeAutoMode(raw.auto_mode ?? raw.lora_auto_mode),
    loraAutoMode:
      toNumber(raw.lora_auto_mode) ?? autoModeToLoraCode(normalizeAutoMode(raw.auto_mode)),
    autoState: typeof raw.auto_state === 'string' ? raw.auto_state : null,
    mode: typeof raw.mode === 'string' ? raw.mode : (toNumber(raw.mode) ?? null),
    modeReason: typeof raw.mode_reason === 'string' ? raw.mode_reason : null,
    hazardStep: raw.hazard_step ?? null,
    estopActive: optionalBool(raw, ['estop', 'estop_active']),
    patrolActive: optionalBool(raw, ['patrol_active', 'patrol_running']),

    // Phase 1-5 rich telemetry
    alerts: Array.isArray(raw.alerts) ? raw.alerts : [],
    gasLevels: raw.gas_levels && typeof raw.gas_levels === 'object' ? raw.gas_levels : null,
    fireScore: toNumber(raw.fire_score),
    fireLevel: typeof raw.fire_level === 'string' ? raw.fire_level : null,
    socPct: toNumber(raw.soc_pct),
    remainingMin: toNumber(raw.remaining_min),
    distFrontFused: raw.dist_front_fused && typeof raw.dist_front_fused === 'object'
      ? raw.dist_front_fused
      : null,
    distRearFused: raw.dist_rear_fused && typeof raw.dist_rear_fused === 'object'
      ? raw.dist_rear_fused
      : null,
    motion: raw.motion && typeof raw.motion === 'object' ? raw.motion : null,
    vision: raw.vision && typeof raw.vision === 'object' ? raw.vision : null,
    pendingConfirm: raw.pending_confirm && typeof raw.pending_confirm === 'object'
      ? raw.pending_confirm
      : null,

    deviceTimestamp: toNumber(raw.timestamp ?? raw.ts),
  };
}

function normalizeNav(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const homeRaw = raw.home;
  let home = null;
  if (homeRaw && typeof homeRaw === 'object') {
    const lat = toNumber(homeRaw.lat ?? homeRaw.gps_lat);
    const lon = toNumber(homeRaw.lon ?? homeRaw.lng ?? homeRaw.gps_lon);
    if (isValidGpsCoord(lat, lon)) {
      home = { lat, lon };
    }
  } else if (Array.isArray(homeRaw) && homeRaw.length >= 2) {
    const lat = toNumber(homeRaw[0]);
    const lon = toNumber(homeRaw[1]);
    if (isValidGpsCoord(lat, lon)) {
      home = { lat, lon };
    }
  }
  return { ...raw, home };
}

export function isValidGpsCoord(lat, lon) {
  if (typeof lat !== 'number' || typeof lon !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
  if (lat === 0 && lon === 0) return false;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return false;
  return true;
}

function normalizeAutoMode(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    if (value === 0) return 'off';
    if (value === 4) return 'assist';
    if (value === 5) return 'auto';
    return null;
  }
  if (typeof value !== 'string') return null;
  const v = value.trim().toLowerCase();
  if (v === 'off' || v === '0' || v === 'stop') return 'off';
  if (v === 'assist' || v === 'semi' || v === 'semi-auto' || v === '4') return 'assist';
  if (v === 'auto' || v === 'full' || v === 'full-auto' || v === '5') return 'auto';
  return null;
}

function autoModeToLoraCode(mode) {
  if (mode === 'off') return 0;
  if (mode === 'assist') return 4;
  if (mode === 'auto') return 5;
  return null;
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
