/**
 * Motion commands (drive, arm) go DIRECTLY to the Pi over Tailscale —
 * no Express proxy, no Firebase token, no cold-start latency.
 *
 * WHY DIRECT:
 *   The original path was: Browser → Vercel /api/control → Pi
 *   Vercel serverless has 200–500ms cold-start + 350ms gate timeout.
 *   At 200ms repeat interval, most commands timed out before reaching the Pi.
 *
 *   The Pi is behind Tailscale ACLs — only authorised nodes can reach it.
 *   Drive/arm endpoints on the Pi do NOT require a Firebase token.
 *   Sending directly cuts RTT from ~500ms to ~50–100ms.
 *
 * SETMODE still goes through the backend proxy (needs admin auth check).
 *
 * commandGate is kept for drive commands so the interval loop never builds
 * a queue — it coalesces while one is in-flight, same as before.
 */
import { API_BASE_URL, AUTONOMY_ENABLED, resolveApiUrl } from '../config/constants';
import { getPiBaseUrl } from './piConnection';
import { auth } from './firebase';
import { canControlRover } from './rbac';
import { createCommandGate } from './commandGate';
import { noteControlActivity } from './dashboardMode';

let role = 'viewer';
const listeners = new Set();

// ── Drive gate — direct to Pi, no auth header needed ─────────────────────────
const driveGate = createCommandGate({
  timeoutMs: 1500,                      // Tailscale RTT often exceeds 300ms; aborting early drops the move
  onUpdate: () => publish(),
  send: async (job, { signal }) => {
    const res = await fetch(`${getPiBaseUrl()}${job.path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(job.body),
      signal,
      priority: 'high',
    });
    return { ok: res.ok, status: res.status };
  },
});

// ── Arm gate — direct to Pi ───────────────────────────────────────────────────
const armGate = createCommandGate({
  timeoutMs: 1500,
  onUpdate: () => publish(),
  send: async (job, { signal }) => {
    const res = await fetch(`${getPiBaseUrl()}${job.path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(job.body),
      signal,
      priority: 'high',
    });
    return { ok: res.ok, status: res.status };
  },
});

let driveEpoch = 0;
let armEpoch = 0;

// Motion is ignored until the Pi is in ONLINE mode. Wait for that lock, but
// don't sit on it if setmode itself is slow — the hold repeat will send again.
function afterOnline(epoch, epochRef, submit) {
  Promise.race([
    Promise.resolve(noteControlActivity()).catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 400)),
  ]).then(() => {
    if (epoch !== epochRef()) return;
    submit();
    publish();
  });
}

// ── Privileged gate — through Express backend (needs Firebase admin role) ─────
const privilegedGate = createCommandGate({
  timeoutMs: 350,
  onUpdate: () => publish(),
  send: async (job, { signal }) => {
    const user = auth?.currentUser;
    if (!user) {
      const err = new Error('Not signed in');
      err.status = 401;
      throw err;
    }
    const token = await user.getIdToken();
    const response = await fetch(job.path, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(job.body),
      signal,
    });
    let payload = null;
    try { payload = await response.json(); } catch { payload = null; }
    return {
      ok: response.ok,
      status: response.status,
      error: payload?.error || null,
      upstreamRttMs: payload?.upstreamRttMs,
    };
  },
});

function publish() {
  const snapshot = getControlStats();
  listeners.forEach((fn) => fn(snapshot));
}

export function setControlRole(next) {
  role = next === 'admin' ? 'admin' : (next === 'device' ? 'device' : 'viewer');
}

export function getControlStats() {
  // Merge drive gate stats for the UI
  return { ...driveGate.stats, role };
}

export function subscribeControlStats(fn) {
  listeners.add(fn);
  fn(getControlStats());
  return () => listeners.delete(fn);
}

export function setCommandTimeoutMs(ms) {
  driveGate.setTimeoutMs(ms);
  publish();
}

export function sendDriveCommand({ speed = 0, steer = 0, estop = false } = {}) {
  if (!canControlRover(role)) {
    driveGate.stats.lastError = 'forbidden';
    publish();
    return;
  }
  const halt = estop === true || (Number(speed) === 0 && Number(steer) === 0);
  // E-stop aborts a move still on the wire. A normal release waits for that
  // move to land, then sends the stop — otherwise a tap never reaches the Pi.
  if (halt) {
    driveEpoch += 1;
    driveGate.submit({ path: '/control', body: { speed, steer, estop } }, { priority: true, abort: estop === true });
    publish();
    return;
  }
  const epoch = driveEpoch;
  afterOnline(epoch, () => driveEpoch, () => {
    driveGate.submit({ path: '/control', body: { speed, steer, estop: false } }, { priority: false, abort: false });
  });
}

export function sendArmCommand(command) {
  if (!canControlRover(role)) return;
  const stop = command?.base === 0 && command?.arm === 0 && command?.wrist === 0
    && command?.clawJ === 0 && command?.claw === 0 && command?.rot === 0;
  // Submit immediately so quick taps/clicks are never dropped while waiting on
  // /setmode; noteControlActivity() refreshes ONLINE mode in parallel.
  if (stop || command?.reset === true) {
    armEpoch += 1;
    armGate.submit(
      { path: '/arm_control', body: command },
      { priority: true, abort: false },
    );
    publish();
    return;
  }
  armEpoch += 1;
  void Promise.resolve(noteControlActivity()).catch(() => {});
  armGate.submit(
    { path: '/arm_control', body: command },
    { priority: false, abort: false },
  );
  publish();
}

export function sendModeCommand(mode) {
  // SETMODE goes through the privileged backend (admin role required)
  const endpoint = resolveApiUrl('api/setmode', API_BASE_URL);
  privilegedGate.submit({ path: endpoint, body: { mode } }, { priority: true });
  publish();
}

export async function sendCameraModeCommand(mode) {
  const valid = ['auto', 'day', 'night'];
  const next = valid.includes(mode) ? mode : 'auto';
  const res = await fetch(`${getPiBaseUrl()}/camera_mode`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ mode: next }),
  });
  return { ok: res.ok, status: res.status };
}

const LORA_MODE_MAP = {
  0: 0,
  '0': 0,
  off: 0,
  stop: 0,
  4: 4,
  '4': 4,
  assist: 4,
  semi: 4,
  5: 5,
  '5': 5,
  auto: 5,
  full: 5,
};

export async function sendLoraModeCommand(mode) {
  if (!AUTONOMY_ENABLED) {
    return { ok: false, status: 403, error: 'Autonomy controls are disabled' };
  }
  const key = typeof mode === 'string' ? mode.trim().toLowerCase() : mode;
  const next = LORA_MODE_MAP[key] ?? 0;
  const res = await fetch(`${getPiBaseUrl()}/lora_mode`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ mode: next }),
  });
  return { ok: res.ok, status: res.status };
}

export async function sendAutonomyCommand(mode) {
  return sendLoraModeCommand(mode);
}

export async function acknowledgeAlert(alertId) {
  const id = encodeURIComponent(String(alertId ?? '').trim());
  if (!id) return { ok: false, status: 400 };
  const res = await fetch(`${getPiBaseUrl()}/alerts/${id}/ack`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
  });
  return { ok: res.ok, status: res.status };
}

export async function sendConfirmResponse(action, answer) {
  const normalized = answer === 'YES' ? 'YES' : 'NO';
  const res = await fetch(`${getPiBaseUrl()}/confirm`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action, answer: normalized }),
  });
  return { ok: res.ok, status: res.status };
}

export async function releaseEstopCommand() {
  const res = await fetch(`${getPiBaseUrl()}/estop/release`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
  });
  return { ok: res.ok, status: res.status };
}

export async function setPatrolState(start) {
  const endpoint = start ? '/patrol/start' : '/patrol/stop';
  const res = await fetch(`${getPiBaseUrl()}${endpoint}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
  });
  return { ok: res.ok, status: res.status };
}

export function getPatrolLogCsvUrl() {
  return `${getPiBaseUrl()}/patrol/log.csv`;
}

export async function saveAlertSnapshotCommand() {
  const res = await fetch(`${getPiBaseUrl()}/snapshot/alert`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
  });
  return { ok: res.ok, status: res.status };
}

export async function fetchPiHealth() {
  const res = await fetch(`${getPiBaseUrl()}/health`, {
    signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
      ? AbortSignal.timeout(4000)
      : undefined,
  });
  if (!res.ok) return null;
  return res.json();
}

export async function revokeServerSession() {
  const user = auth?.currentUser;
  if (!user) return;
  const token = await user.getIdToken();
  const endpoint = resolveApiUrl('api/session/logout', API_BASE_URL);
  await fetch(endpoint, { method: 'POST', headers: { authorization: `Bearer ${token}` } });
}
