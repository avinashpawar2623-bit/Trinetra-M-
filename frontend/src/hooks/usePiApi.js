/**
 * One Pi WebSocket for the whole dashboard.
 *
 * Several components call this hook. The socket itself is ref-counted so
 * those callers share a single connection. A short teardown delay absorbs
 * React StrictMode's mount/unmount/remount cycle.
 *
 * A dropped socket keeps the last good sample and marks the link disconnected.
 * It does not delete the last reading.
 *
 * link values: 'connecting' | 'live' | 'stale' | 'invalid' | 'disconnected'
 *   • 'live'         — message received within SENSOR_LIVE_MS (2 s)
 *   • 'stale'        — connected but no fresh message for up to SENSOR_STALE_MS (10 s)
 *   • 'disconnected' — socket closed or no message for > SENSOR_STALE_MS
 *
 * This replaces all HTTP /api/health polling — staleness is detected purely
 * from WebSocket message timing via classifyLink() + the 1 s clockTimer.
 *
 * Reconnect uses exponential backoff capped at PI_WS_MAX_RECONNECT_MS so a
 * fast TCP-refuse (Pi offline / Tailscale tunnel down) cannot produce a storm.
 */
import { useEffect, useState } from 'react';
import { PI_WS_MAX_RECONNECT_MS, PI_WS_RECONNECT_MS } from '../config/constants';
import { getPiWsUrl, subscribePiConnection } from '../lib/piConnection';
import { normalizePiDetections, normalizePiSensors, normalizePiStatus } from '../lib/normalize';
import { classifyLink } from '../lib/telemetry';

export {
  sendArmCommand,
  sendAutonomyCommand,
  sendCameraModeCommand,
  sendDriveCommand,
  sendLoraModeCommand,
  sendModeCommand,
} from '../lib/controlClient';

function blankState(wsUrl = getPiWsUrl()) {
  const configured = Boolean(wsUrl);
  const error = configured ? null : 'Pi host is not configured';
  return {
    sensors: { data: null, loading: configured, error },
    status: { data: null, loading: configured, error },
    detections: { data: null, loading: configured, error },
    link: configured ? 'connecting' : 'disconnected',
    diagnostics: {
      lastMessageAt: null,
      intervalMs: null,
      reconnects: 0,
      invalidCount: 0,
      wsOpen: false,
      lastRaw: null,
      wsUrl,
    },
  };
}

let activeWsUrl = getPiWsUrl();
let shared = blankState(activeWsUrl);
const listeners = new Set();
let subscribers = 0;
let ws = null;
let reconnectTimer = null;
let teardownTimer = null;
let clockTimer = null;
let attempt = 0;
let lastGoodAt = null;
let wsOpen = false;
let lastInvalid = false;

function closeSocket() {
  clearTimeout(reconnectTimer);
  reconnectTimer = null;
  if (ws) {
    ws.onopen = null;
    ws.onmessage = null;
    ws.onerror = null;
    ws.onclose = null;
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
      ws.close();
    }
    ws = null;
  }
  wsOpen = false;
}

subscribePiConnection((conn) => {
  if (conn.wsUrl === activeWsUrl) return;
  activeWsUrl = conn.wsUrl;
  closeSocket();
  lastGoodAt = null;
  lastInvalid = false;
  attempt = 0;
  shared = blankState(activeWsUrl);
  publish(true);
  if (subscribers > 0 && activeWsUrl) {
    connect();
  }
});

function currentLink(now = Date.now()) {
  return classifyLink({ wsOpen, lastGoodAt, now, lastMessageInvalid: lastInvalid });
}

function publish(force) {
  const link = currentLink();
  if (!force && link === shared.link) return;
  shared = { ...shared, link };
  listeners.forEach((fn) => fn(shared));
}

function failClosed(message) {
  wsOpen = false;
  shared = {
    ...shared,
    sensors: { ...shared.sensors, loading: false, error: shared.sensors.data ? null : message },
    status: {
      data: shared.status.data ? { ...shared.status.data, connected: false } : null,
      loading: false,
      error: shared.status.data ? null : message,
    },
    detections: { ...shared.detections, loading: false, error: shared.detections.data ? null : message },
    diagnostics: { ...shared.diagnostics, wsOpen: false },
  };
  publish(true);
}

function connect() {
  if (subscribers <= 0) return;
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
  const targetUrl = activeWsUrl;
  if (!targetUrl) {
    wsOpen = false;
    shared = { ...shared, diagnostics: { ...shared.diagnostics, wsOpen: false, wsUrl: '' } };
    publish(true);
    return;
  }
  clearTimeout(reconnectTimer);
  reconnectTimer = null;
  try {
    ws = new WebSocket(targetUrl);
  } catch {
    scheduleReconnect();
    return;
  }

  const socket = ws;

  socket.onopen = () => {
    if (socket !== ws) return;
    wsOpen = true;
    attempt = 0;
    shared = { ...shared, diagnostics: { ...shared.diagnostics, wsOpen: true, wsUrl: targetUrl } };
    publish(true);
  };

  socket.onmessage = (event) => {
    if (socket !== ws) return;
    let data;
    try {
      data = JSON.parse(event.data);
    } catch {
      lastInvalid = true;
      shared = {
        ...shared,
        diagnostics: { ...shared.diagnostics, invalidCount: shared.diagnostics.invalidCount + 1, wsOpen: true },
      };
      publish(true);
      return;
    }

    // Silently handle keepalive ping frames from pi_api.py ({"ping": true}).
    if (data && (data.ping === true || data.type === 'ping')) {
      wsOpen = true;
      lastGoodAt = Date.now();
      lastInvalid = false;
      return;
    }

    // Dev-mode: log every raw Pi message so field names are visible in console.
    if (import.meta.env.DEV) {
      console.debug('[Pi /ws raw]', data);
    }

    const sensors = normalizePiSensors(data);
    if (!sensors) {
      lastInvalid = true;
      shared = {
        ...shared,
        diagnostics: { ...shared.diagnostics, invalidCount: shared.diagnostics.invalidCount + 1, wsOpen: true },
      };
      publish(true);
      return;
    }

    const now = Date.now();
    const intervalMs = lastGoodAt ? now - lastGoodAt : shared.diagnostics.intervalMs;
    lastGoodAt = now;
    lastInvalid = false;
    sensors.updatedAt = now;
    shared = {
      sensors: { data: sensors, loading: false, error: null },
      status: { data: normalizePiStatus(data), loading: false, error: null },
      detections: {
        data: normalizePiDetections(data.detections ?? null),
        loading: false,
        error: null,
      },
      link: 'live',
      diagnostics: {
        lastMessageAt: now,
        intervalMs,
        reconnects: shared.diagnostics.reconnects,
        invalidCount: shared.diagnostics.invalidCount,
        wsOpen: true,
        lastRaw: data,
        wsUrl: targetUrl,
      },
    };
    publish(true);
  };

  socket.onerror = () => {
    // onclose owns reconnect. Keep the last sample.
  };

  socket.onclose = () => {
    if (socket !== ws) return;
    ws = null;
    shared = {
      ...shared,
      diagnostics: { ...shared.diagnostics, reconnects: shared.diagnostics.reconnects + 1, wsOpen: false },
    };
    failClosed(`Cannot reach Pi at ${targetUrl}`);
    scheduleReconnect();
  };
}

function scheduleReconnect() {
  if (subscribers <= 0 || !activeWsUrl) return;
  const delay = Math.min(PI_WS_MAX_RECONNECT_MS, PI_WS_RECONNECT_MS * (2 ** Math.min(attempt, 6)));
  attempt += 1;
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => {
    if (subscribers > 0) connect();
  }, delay);
}

function teardown() {
  clearInterval(clockTimer);
  clockTimer = null;
  closeSocket();
  lastGoodAt = null;
  lastInvalid = false;
  attempt = 0;
  shared = blankState(activeWsUrl);
  publish(true);
}

function acquire(setState) {
  listeners.add(setState);
  setState(shared);
  clearTimeout(teardownTimer);
  subscribers += 1;
  if (activeWsUrl && !ws && !reconnectTimer) connect();
  if (!clockTimer) clockTimer = setInterval(() => publish(false), 1000);
  return () => {
    listeners.delete(setState);
    subscribers -= 1;
    if (subscribers <= 0) {
      subscribers = 0;
      teardownTimer = setTimeout(teardown, 400);
    }
  };
}

export function usePiApi() {
  const [state, setState] = useState(shared);
  useEffect(() => acquire(setState), []);
  return state;
}
