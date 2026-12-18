import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LORA_CAPTURE_INTERVAL_MS,
  LORA_FAILOVER_GRACE_MS,
  LORA_INFER_INTERVAL_MS,
  ROVER_ID_DEFAULT,
  RTDB_PATHS,
  STALE_STATUS_MS_BY_MODE,
} from '../config/constants';
import { normalizeCamera, normalizeLinkMode, normalizeStatus } from '../lib/normalize';
import { usePiApi } from './usePiApi';
import { usePiConnection } from './usePiConnection';
import { useRtdbValue } from './useRtdbValue';
import { useNow } from './useNow';

const OVERRIDE_KEY = 'trinetra.linkModeOverride';
const listeners = new Set();

function readOverride() {
  try {
    const val = localStorage.getItem(OVERRIDE_KEY);
    return val === 'WIFI' || val === 'LORA' ? val : null;
  } catch {
    return null;
  }
}

function writeOverride(val) {
  try {
    if (val === 'WIFI' || val === 'LORA') localStorage.setItem(OVERRIDE_KEY, val);
    else localStorage.removeItem(OVERRIDE_KEY);
  } catch {
    // Ignore storage errors
  }
  listeners.forEach((fn) => fn(val));
}

/**
 * Resolves the active telemetry link mode ("WIFI" or "LORA") with automatic
 * failover when the Raspberry Pi network link drops and recovery when it returns.
 */
export function useLinkMode() {
  const [override, setOverrideState] = useState(readOverride);
  const { wsUrl: activeWsUrl, streamUrl: activeStreamUrl } = usePiConnection();
  const { diagnostics, status: piStatus, link: piLink } = usePiApi();
  const { data: rtdbStatus } = useRtdbValue(RTDB_PATHS.status, normalizeStatus);
  const { data: rtdbCamera, loading: cameraLoading } = useRtdbValue(RTDB_PATHS.camera, normalizeCamera);
  const now = useNow();

  // Track when Pi WebSocket dropped so brief reconnects don't flicker into LORA
  const piDropAtRef = useRef(null);
  if (activeWsUrl) {
    if (piLink === 'live') {
      piDropAtRef.current = null;
    } else if ((piLink === 'disconnected' || piLink === 'stale') && piDropAtRef.current === null) {
      piDropAtRef.current = Date.now();
    }
  }

  // Track RTDB packet interval when Pi WS isn't driving intervalMs
  const lastRtdbSeenRef = useRef(null);
  const rtdbIntervalRef = useRef(null);
  if (rtdbStatus?.lastSeen && rtdbStatus.lastSeen !== lastRtdbSeenRef.current) {
    if (lastRtdbSeenRef.current !== null) {
      const diff = rtdbStatus.lastSeen - lastRtdbSeenRef.current;
      if (diff > 0) rtdbIntervalRef.current = diff;
    }
    lastRtdbSeenRef.current = rtdbStatus.lastSeen;
  }

  useEffect(() => {
    listeners.add(setOverrideState);
    return () => listeners.delete(setOverrideState);
  }, []);

  const setOverride = useCallback((next) => {
    const normalized = next === 'AUTO' ? null : normalizeLinkMode(next);
    writeOverride(normalized);
  }, []);

  const packetIntervalMs =
    piLink === 'live' ? diagnostics.intervalMs : (rtdbIntervalRef.current ?? diagnostics.intervalMs);

  const rtdbLinkFresh =
    rtdbStatus?.link &&
    (!rtdbStatus.lastSeen || now - rtdbStatus.lastSeen <= STALE_STATUS_MS_BY_MODE.LORA);

  const piUnavailablePastGrace =
    Boolean(activeWsUrl) &&
    piLink !== 'live' &&
    piDropAtRef.current !== null &&
    now - piDropAtRef.current >= LORA_FAILOVER_GRACE_MS;

  const hasAnyStreamUrl = Boolean(
    rtdbCamera?.streamUrl || import.meta.env.VITE_CAMERA_STREAM_URL || activeStreamUrl,
  );

  let mode = 'WIFI';
  let source = 'default';

  if (override) {
    mode = override;
    source = 'override';
  } else if (piLink === 'live') {
    mode = 'WIFI';
    source = 'pi-ws';
  } else if (rtdbLinkFresh) {
    mode = rtdbStatus.link;
    source = 'rtdb';
  } else if (
    piUnavailablePastGrace ||
    (packetIntervalMs !== null && packetIntervalMs > LORA_INFER_INTERVAL_MS) ||
    (!cameraLoading && !rtdbCamera?.streamUrl && !hasAnyStreamUrl)
  ) {
    mode = 'LORA';
    source = piUnavailablePastGrace ? 'failover' : 'inferred';
  }

  // Track recent mode transitions so UI can render a smooth transition notice
  const prevModeRef = useRef(mode);
  const [transition, setTransition] = useState(null);
  useEffect(() => {
    if (prevModeRef.current !== mode) {
      const from = prevModeRef.current;
      prevModeRef.current = mode;
      setTransition({
        from,
        to: mode,
        at: Date.now(),
        reason:
          mode === 'LORA'
            ? 'Network unavailable — switched to LoRa telemetry (5s still capture)'
            : 'Network restored — returning to Pi live telemetry',
      });
      const timer = setTimeout(() => setTransition(null), 6000);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [mode]);

  const quality = {
    rssi: rtdbStatus?.rssi ?? piStatus.data?.rssi ?? null,
    snr: rtdbStatus?.snr ?? piStatus.data?.snr ?? null,
    packetLoss: rtdbStatus?.packetLoss ?? piStatus.data?.packetLoss ?? null,
    spreadingFactor: rtdbStatus?.spreadingFactor ?? piStatus.data?.spreadingFactor ?? null,
    packetIntervalMs,
  };

  const captureIntervalMs = rtdbStatus?.captureIntervalS
    ? rtdbStatus.captureIntervalS * 1000
    : LORA_CAPTURE_INTERVAL_MS;

  return {
    mode,
    source,
    override,
    setOverride,
    piLink,
    transition,
    staleStatusMs: STALE_STATUS_MS_BY_MODE[mode] ?? STALE_STATUS_MS_BY_MODE.WIFI,
    roverId: rtdbStatus?.roverId || ROVER_ID_DEFAULT,
    bufferedImages: rtdbStatus?.bufferedImages ?? piStatus.data?.bufferedImages ?? null,
    captureIntervalMs,
    quality,
  };
}
