import { useEffect, useState } from 'react';
import { API_HEALTH_URL } from '../../config/constants';
import { useFirebaseConnection } from '../../hooks/useFirebaseConnection';
import { useControlStats } from '../../hooks/useControlStats';
import { usePiConnection } from '../../hooks/usePiConnection';
import { auth } from '../../lib/firebase';
import { fetchLocalMongoStatus } from '../../services/localMongo';
import Panel from '../ui/Panel';

export default function SystemHealth({ link, diagnostics, camera, linkInfo }) {
  const firebase = useFirebaseConnection();
  const stats = useControlStats();
  const { baseUrl, presetId } = usePiConnection();
  const [backendMs, setBackendMs] = useState(null);
  const [mongo, setMongo] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function probeMongo() {
      const res = await fetchLocalMongoStatus();
      if (!cancelled) setMongo(res);
    }
    probeMongo();
    const timer = setInterval(probeMongo, 15_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!API_HEALTH_URL) return;

    let cancelled = false;
    async function probe() {
      const started = performance.now();
      try {
        const response = await fetch(API_HEALTH_URL);
        if (!cancelled) setBackendMs(response.ok ? Math.round(performance.now() - started) : null);
      } catch {
        if (!cancelled) setBackendMs(null);
      }
    }
    probe();
    const timer = setInterval(probe, 15_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const age = diagnostics.lastMessageAt
    ? `${Math.max(0, Date.now() - diagnostics.lastMessageAt)} ms`
    : '--';
  const q = linkInfo?.quality || {};

  return (
    <Panel id="health" title="System & Link Diagnostics" aria-label="System health">
      <dl className="grid gap-1.5 text-xs sm:grid-cols-2">
        <Row label="Link mode" value={linkInfo ? `${linkInfo.mode} (${linkInfo.source})` : '--'} />
        <Row label="Pi backend" value={`${presetId.toUpperCase()} · ${baseUrl}`} />
        <Row label="Sensor WS" value={link} />
        <Row label="Sensor age" value={age} />
        <Row label="Packet interval" value={q.packetIntervalMs ? `${q.packetIntervalMs} ms` : '--'} />
        <Row label="RSSI / SNR" value={q.rssi != null || q.snr != null ? `${q.rssi ?? '--'} dBm / ${q.snr ?? '--'} dB` : '--'} />
        <Row label="Loss / SF" value={q.packetLoss != null || q.spreadingFactor != null ? `${q.packetLoss ?? '--'}% / SF${q.spreadingFactor ?? '--'}` : '--'} />
        <Row label="WS reconnects" value={String(diagnostics.reconnects)} />
        <Row label="Invalid frames" value={String(diagnostics.invalidCount)} />
        <Row label="Firebase RTDB" value={firebase} />
        <Row
          label="Local MongoDB"
          value={
            mongo?.connected
              ? `connected (${(mongo.collections?.telemetry || 0) + (mongo.collections?.events || 0) + (mongo.collections?.images || 0)} docs)`
              : 'offline'
          }
        />
        <Row label="Backend health" value={!API_HEALTH_URL ? 'not configured' : backendMs === null ? 'unavailable' : `${backendMs} ms`} />
        <Row label="Command RTT" value={stats.lastRttMs === null ? '--' : `${stats.lastRttMs} ms`} />
        <Row label="Camera" value={camera?.label || '--'} />
        <Row label="Operator auth" value={auth?.currentUser ? 'signed in' : 'signed out'} />
      </dl>
    </Panel>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2 py-1">
      <dt className="text-[11px] text-[var(--muted)]">{label}</dt>
      <dd className="font-mono text-[11px] tabular-nums text-[var(--text)]">{value}</dd>
    </div>
  );
}
