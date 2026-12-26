/**
 * Base-Station LoRa (NodeMCU ESP8266 USB Serial, 115200 baud) client.
 * Uses the browser Web Serial API (Chrome/Edge over HTTPS or localhost).
 * Supports synchronized 4-packet priority queue (cycle_id: 1.img, 2.gas, 3.flame, 4.dist)
 * as well as legacy `sens`, `stats`, `ready`, `event` packets.
 * Never blocks or breaks WIFI mode when no NodeMCU is connected.
 */
import { saveLocalGas, saveLocalImage } from '../services/localMongo';

const BAUD_RATE = 115200;
const MAX_EVENTS = 25;
const MAX_CYCLES = 20;
const MAX_PACKET_LOG = 50;

let port = null;
let reader = null;
let writer = null;
let readLoopActive = false;

const listeners = new Set();

let state = {
  supported: typeof navigator !== 'undefined' && 'serial' in navigator,
  connected: false,
  connecting: false,
  error: null,
  rssi: null,
  snr: null,
  lastRxAt: null,
  lastCycleId: null,
  cycles: {},
  packetCount: 0,
  packetCounts: { img: 0, gas: 0, flame: 0, dist: 0, sens: 0, stats: 0, ready: 0, event: 0 },
  sensors: null,
  latestImage: null,
  stats: null,
  ready: null,
  events: [],
  packetLog: [],
};

function emit() {
  listeners.forEach((fn) => fn(state));
}

function setState(patch) {
  state = { ...state, ...patch };
  emit();
}

export function getLoraSerialState() {
  return state;
}

export function subscribeLoraSerial(fn) {
  listeners.add(fn);
  fn(state);
  return () => listeners.delete(fn);
}

function numOrNull(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function mmToCm(mm) {
  const n = numOrNull(mm);
  return n !== null && n >= 0 ? n / 10 : null;
}

function appendPacketLog(entry) {
  return [entry, ...state.packetLog].slice(0, MAX_PACKET_LOG);
}

function recordCyclePacket(cycleId, order, type, data, now) {
  if (cycleId === null || cycleId === undefined) return state.cycles;
  const key = String(cycleId);
  const existing = state.cycles[key] || { cycleId, orders: [], packets: {}, updatedAt: now };
  const orders = existing.orders.includes(order)
    ? existing.orders
    : [...existing.orders, order].sort((a, b) => a - b);
  const nextCycles = {
    ...state.cycles,
    [key]: {
      ...existing,
      orders,
      packets: { ...existing.packets, [type]: data },
      updatedAt: now,
    },
  };
  const keys = Object.keys(nextCycles);
  if (keys.length > MAX_CYCLES) {
    keys
      .sort((a, b) => (nextCycles[a].updatedAt || 0) - (nextCycles[b].updatedAt || 0))
      .slice(0, keys.length - MAX_CYCLES)
      .forEach((k) => { delete nextCycles[k]; });
  }
  return nextCycles;
}

function handleJsonPacket(pkt) {
  if (!pkt || typeof pkt !== 'object' || typeof pkt.type !== 'string') return;

  const now = Date.now();
  const rssi = numOrNull(pkt.rssi) ?? state.rssi;
  const snr = numOrNull(pkt.snr) ?? state.snr;
  const cycleId = pkt.cycle_id ?? null;
  const nextCounts = {
    ...state.packetCounts,
    [pkt.type]: (state.packetCounts[pkt.type] || 0) + 1,
  };

  // 1. Priority 1: img
  if (pkt.type === 'img' && typeof pkt.jpg_b64 === 'string' && pkt.jpg_b64.length > 0) {
    const dataUrl = `data:image/jpeg;base64,${pkt.jpg_b64}`;
    const imgObj = {
      id: pkt.id ?? (cycleId != null ? `lora-${cycleId}` : `lora-${now}`),
      cycleId,
      order: pkt.order ?? 1,
      bytes: numOrNull(pkt.bytes),
      rssi,
      snr,
      jpg_b64: pkt.jpg_b64,
      dataUrl,
      source: 'lora',
      timestamp: now,
    };
    const nextCycles = recordCyclePacket(cycleId, imgObj.order, 'img', imgObj, now);
    setState({
      rssi,
      snr,
      lastRxAt: now,
      lastCycleId: cycleId ?? state.lastCycleId,
      cycles: nextCycles,
      packetCount: state.packetCount + 1,
      packetCounts: nextCounts,
      latestImage: imgObj,
      packetLog: appendPacketLog({
        timestamp: now,
        cycleId,
        type: 'img',
        order: imgObj.order,
        summary: `JPEG ${imgObj.bytes ?? Math.round((pkt.jpg_b64.length * 3) / 4)} B`,
        rssi,
        snr,
      }),
    });
    saveLocalImage({
      id: String(imgObj.id),
      cycle_id: cycleId,
      source: 'lora',
      timestamp: now,
      rssi,
      snr,
      jpg_b64: pkt.jpg_b64,
      width: 320,
      height: 240,
    });
    return;
  }

  // 2. Priority 2: gas
  if (pkt.type === 'gas') {
    const mq2V = numOrNull(pkt.mq2_v);
    const mq6V = numOrNull(pkt.mq6_v);
    const mq7V = numOrNull(pkt.mq7_v);
    const mq135V = numOrNull(pkt.mq135_v);
    const gasAlert = pkt.gas_alert === undefined ? (state.sensors?.gasAlert ?? null) : Boolean(pkt.gas_alert);
    const mq2 = pkt.mq2 === undefined ? (state.sensors?.mq2 ?? null) : Boolean(pkt.mq2);
    const mq6 = pkt.mq6 === undefined ? (state.sensors?.mq6 ?? null) : Boolean(pkt.mq6);
    const mq5 = pkt.mq5 === undefined ? (state.sensors?.mq5 ?? null) : Boolean(pkt.mq5);
    const mq9 = pkt.mq9 === undefined ? (state.sensors?.mq9 ?? null) : Boolean(pkt.mq9);

    const nextCycles = recordCyclePacket(cycleId, pkt.order ?? 2, 'gas', pkt, now);
    setState({
      rssi,
      snr,
      lastRxAt: now,
      lastCycleId: cycleId ?? state.lastCycleId,
      cycles: nextCycles,
      packetCount: state.packetCount + 1,
      packetCounts: nextCounts,
      packetLog: appendPacketLog({
        timestamp: now,
        cycleId,
        type: 'gas',
        order: pkt.order ?? 2,
        summary: `MQ2 ${mq2V != null ? mq2V.toFixed(2) : '--'}V · MQ6 ${mq6V != null ? mq6V.toFixed(2) : '--'}V · MQ7 ${mq7V != null ? mq7V.toFixed(2) : '--'}V · MQ135 ${mq135V != null ? mq135V.toFixed(2) : '--'}V${gasAlert ? ' [ALERT]' : ''}`,
        rssi,
        snr,
      }),
      sensors: {
        ...(state.sensors || {}),
        cycleId,
        mq2V: mq2V ?? state.sensors?.mq2V ?? null,
        mq6V: mq6V ?? state.sensors?.mq6V ?? null,
        mq7V: mq7V ?? state.sensors?.mq7V ?? null,
        mq135V: mq135V ?? state.sensors?.mq135V ?? null,
        ads1115Ok: mq2V !== null || mq6V !== null || mq7V !== null || mq135V !== null ? true : (state.sensors?.ads1115Ok ?? null),
        gasAlert,
        mq2,
        mq6,
        mq5,
        mq9,
        loraOk: true,
        loraRssi: rssi,
        loraSnr: snr,
        loraLastRx: new Date(now).toLocaleTimeString(),
        updatedAt: now,
      },
    });
    saveLocalGas({
      cycle_id: cycleId,
      source: 'lora',
      timestamp: now,
      rssi,
      snr,
      mq2_v: mq2V,
      mq6_v: mq6V,
      mq7_v: mq7V,
      mq135_v: mq135V,
      gas_alert: gasAlert,
      mq2,
      mq6,
      mq5,
      mq9,
    });
    return;
  }

  // 3. Priority 3: flame
  if (pkt.type === 'flame') {
    const nextCycles = recordCyclePacket(cycleId, pkt.order ?? 3, 'flame', pkt, now);
    setState({
      rssi,
      snr,
      lastRxAt: now,
      lastCycleId: cycleId ?? state.lastCycleId,
      cycles: nextCycles,
      packetCount: state.packetCount + 1,
      packetCounts: nextCounts,
      packetLog: appendPacketLog({
        timestamp: now,
        cycleId,
        type: 'flame',
        order: pkt.order ?? 3,
        summary: `flame=${pkt.flame ? 'YES' : 'NO'} · pump=${pkt.pump ? 'ON' : 'OFF'} · score=${numOrNull(pkt.fire_score) ?? '--'} · ${numOrNull(pkt.temp_c) != null ? `${numOrNull(pkt.temp_c).toFixed(1)}°C` : '--'} / ${numOrNull(pkt.humidity) != null ? `${numOrNull(pkt.humidity).toFixed(0)}%` : '--'}`,
        rssi,
        snr,
      }),
      sensors: {
        ...(state.sensors || {}),
        cycleId,
        flame: pkt.flame === undefined ? (state.sensors?.flame ?? null) : Boolean(pkt.flame),
        pump: pkt.pump === undefined ? (state.sensors?.pump ?? null) : Boolean(pkt.pump),
        fireScore: numOrNull(pkt.fire_score) ?? state.sensors?.fireScore ?? null,
        temperature: numOrNull(pkt.temp_c) ?? state.sensors?.temperature ?? null,
        humidity: numOrNull(pkt.humidity) ?? state.sensors?.humidity ?? null,
        loraOk: true,
        loraRssi: rssi,
        loraSnr: snr,
        loraLastRx: new Date(now).toLocaleTimeString(),
        updatedAt: now,
      },
    });
    return;
  }

  // 4. Priority 4: dist
  if (pkt.type === 'dist') {
    const frontCm = mmToCm(pkt.front_mm);
    const rearCm = mmToCm(pkt.rear_mm);
    const nextCycles = recordCyclePacket(cycleId, pkt.order ?? 4, 'dist', pkt, now);
    setState({
      rssi,
      snr,
      lastRxAt: now,
      lastCycleId: cycleId ?? state.lastCycleId,
      cycles: nextCycles,
      packetCount: state.packetCount + 1,
      packetCounts: nextCounts,
      packetLog: appendPacketLog({
        timestamp: now,
        cycleId,
        type: 'dist',
        order: pkt.order ?? 4,
        summary: `front=${numOrNull(pkt.front_mm) ?? '--'}mm · rear=${numOrNull(pkt.rear_mm) ?? '--'}mm`,
        rssi,
        snr,
      }),
      sensors: {
        ...(state.sensors || {}),
        cycleId,
        distanceFront: frontCm ?? state.sensors?.distanceFront ?? null,
        distanceRear: rearCm ?? state.sensors?.distanceRear ?? null,
        tofFrontCm: frontCm ?? state.sensors?.tofFrontCm ?? null,
        tofRearCm: rearCm ?? state.sensors?.tofRearCm ?? null,
        tofOk: frontCm !== null || rearCm !== null ? true : (state.sensors?.tofOk ?? null),
        loraOk: true,
        loraRssi: rssi,
        loraSnr: snr,
        loraLastRx: new Date(now).toLocaleTimeString(),
        updatedAt: now,
      },
    });
    return;
  }

  // Legacy combined `sens` packet (backwards compatibility)
  if (pkt.type === 'sens') {
    const gpsLat = numOrNull(pkt.gps_lat);
    const gpsLon = numOrNull(pkt.gps_lon);
    const gpsFix = pkt.gps_fix === undefined ? (state.sensors?.gpsFix ?? null) : Boolean(pkt.gps_fix);
    const mq5Or9 = pkt.mq5_or_9 === undefined ? null : Boolean(pkt.mq5_or_9);
    setState({
      rssi,
      snr,
      lastRxAt: now,
      packetCount: state.packetCount + 1,
      packetCounts: nextCounts,
      sensors: {
        ...(state.sensors || {}),
        gasVMax: numOrNull(pkt.gas_v_max) ?? state.sensors?.gasVMax ?? null,
        temperature: numOrNull(pkt.temp_c) ?? state.sensors?.temperature ?? null,
        humidity: numOrNull(pkt.humidity) ?? state.sensors?.humidity ?? null,
        busV: numOrNull(pkt.bus_v) ?? state.sensors?.busV ?? null,
        gasAlert: pkt.gas_alert === undefined ? (state.sensors?.gasAlert ?? null) : Boolean(pkt.gas_alert),
        flame: pkt.flame === undefined ? (state.sensors?.flame ?? null) : Boolean(pkt.flame),
        pump: pkt.pump === undefined ? (state.sensors?.pump ?? null) : Boolean(pkt.pump),
        tiltAlert: pkt.tilt_alert === undefined ? (state.sensors?.tiltAlert ?? null) : Boolean(pkt.tilt_alert),
        gpsFix,
        gpsLat: gpsLat ?? state.sensors?.gpsLat ?? null,
        gpsLon: gpsLon ?? state.sensors?.gpsLon ?? null,
        gpsOk: gpsFix === true || (gpsLat !== null && gpsLon !== null && (gpsLat !== 0 || gpsLon !== 0)),
        mq2: pkt.mq2 === undefined ? (state.sensors?.mq2 ?? null) : Boolean(pkt.mq2),
        mq6: pkt.mq6 === undefined ? (state.sensors?.mq6 ?? null) : Boolean(pkt.mq6),
        mq5: mq5Or9 !== null ? mq5Or9 : (state.sensors?.mq5 ?? null),
        mq9: mq5Or9 !== null ? mq5Or9 : (state.sensors?.mq9 ?? null),
        loraOk: true,
        loraRssi: rssi,
        loraSnr: snr,
        loraLastRx: new Date(now).toLocaleTimeString(),
        updatedAt: now,
      },
    });
    return;
  }

  if (pkt.type === 'stats') {
    setState({
      rssi,
      snr,
      lastRxAt: now,
      packetCount: state.packetCount + 1,
      packetCounts: nextCounts,
      stats: pkt,
    });
    return;
  }

  if (pkt.type === 'ready') {
    setState({
      lastRxAt: now,
      packetCount: state.packetCount + 1,
      packetCounts: nextCounts,
      ready: pkt,
    });
    return;
  }

  if (pkt.type === 'event') {
    setState({
      rssi,
      snr,
      lastRxAt: now,
      packetCount: state.packetCount + 1,
      packetCounts: nextCounts,
      events: [{ ...pkt, receivedAt: now }, ...state.events].slice(0, MAX_EVENTS),
    });
  }
}

async function startReadLoop(serialPort) {
  readLoopActive = true;
  const decoder = new TextDecoderStream();
  const pipeDone = serialPort.readable.pipeTo(decoder.writable).catch(() => {});
  reader = decoder.readable.getReader();
  let buffer = '';

  try {
    while (readLoopActive) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value) continue;
      buffer += value;
      let nl = buffer.indexOf('\n');
      while (nl !== -1) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (line.startsWith('{')) {
          try {
            handleJsonPacket(JSON.parse(line));
          } catch {
            // Ignore malformed or partial JSON lines
          }
        }
        nl = buffer.indexOf('\n');
      }
    }
  } catch (err) {
    if (readLoopActive) {
      setState({ error: err?.message || 'USB serial read interrupted' });
    }
  } finally {
    try { reader?.releaseLock(); } catch {}
    reader = null;
    await pipeDone;
  }
}

export async function connectLoraSerial() {
  if (!state.supported) {
    const msg = 'Web Serial is not supported in this browser. Please use Chrome or Edge.';
    setState({ error: msg });
    return false;
  }
  if (state.connected || state.connecting) return true;

  setState({ connecting: true, error: null });
  try {
    const selected = await navigator.serial.requestPort();
    await selected.open({ baudRate: BAUD_RATE });
    port = selected;
    writer = port.writable ? port.writable.getWriter() : null;

    port.addEventListener('disconnect', () => {
      disconnectLoraSerial('NodeMCU USB disconnected');
    }, { once: true });

    setState({
      connected: true,
      connecting: false,
      error: null,
    });

    void startReadLoop(port);
    return true;
  } catch (err) {
    const cancelled = err?.name === 'NotFoundError';
    setState({
      connected: false,
      connecting: false,
      error: cancelled ? null : (err?.message || 'Failed to open NodeMCU USB serial port'),
    });
    return false;
  }
}

export async function disconnectLoraSerial(reason = null) {
  readLoopActive = false;
  try {
    if (reader) await reader.cancel();
  } catch {}
  try {
    if (writer) {
      writer.releaseLock();
      writer = null;
    }
  } catch {}
  try {
    if (port) {
      await port.close();
      port = null;
    }
  } catch {
    port = null;
  }
  setState({
    connected: false,
    connecting: false,
    error: typeof reason === 'string' ? reason : null,
  });
}

export async function sendCommand(cmd) {
  const text = String(cmd || '').trim();
  if (!text) return false;
  if (!state.connected || !writer) {
    setState({ error: 'NodeMCU USB Serial is not connected' });
    return false;
  }
  try {
    const payload = new TextEncoder().encode(`${text}\n`);
    await writer.write(payload);
    setState({ error: null });
    return true;
  } catch (err) {
    setState({ error: err?.message || `Failed to send "${text}"` });
    return false;
  }
}
