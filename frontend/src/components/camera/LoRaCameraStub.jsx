import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Camera, HardDrive, Radio } from 'lucide-react';
import { LORA_CAPTURE_INTERVAL_MS } from '../../config/constants';
import { subscribeLatestImages, subscribePiBufferedImages } from '../../services/images';
import { fetchLocalImages } from '../../services/localMongo';
import { useLoraSerial } from '../../hooks/useLoraSerial';
import { formatAge } from '../../lib/levels';
import Readout from '../ui/Readout';

/**
 * Compact replacement for the live MJPEG stream when the telemetry link is in LORA mode.
 * Never mounts an MJPEG <img> connection. Immediately shows incoming USB LoRa JPEG
 * snapshots and falls back to the latest saved MongoDB / Firestore / Pi buffer image.
 */
export default function LoRaCameraStub({ linkInfo, now }) {
  const [latestFirestore, setLatestFirestore] = useState(null);
  const [latestMongo, setLatestMongo] = useState(null);
  const [piBuffered, setPiBuffered] = useState([]);
  const [loading, setLoading] = useState(true);
  const loraSerial = useLoraSerial();

  useEffect(() => {
    let cancelled = false;
    fetchLocalImages(1).then((items) => {
      if (!cancelled) {
        if (items[0]) setLatestMongo(items[0]);
        setLoading(false);
      }
    });
    const unsub = subscribeLatestImages(1, ({ images }) => {
      if (!cancelled) {
        setLatestFirestore(images[0] || null);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  useEffect(() => {
    return subscribePiBufferedImages(setPiBuffered);
  }, []);

  const serialImg = loraSerial.latestImage?.dataUrl
    ? {
        thumbUrl: loraSerial.latestImage.dataUrl,
        timestamp: loraSerial.latestImage.timestamp,
        source: 'lora',
        width: 320,
        height: 240,
      }
    : null;

  const storedCandidates = [piBuffered[0], latestMongo, latestFirestore].filter(Boolean);
  const remoteLatest = storedCandidates.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))[0] || null;

  const latest =
    serialImg && (!remoteLatest || serialImg.timestamp >= (remoteLatest.timestamp || 0))
      ? serialImg
      : remoteLatest;

  const q = {
    ...(linkInfo?.quality || {}),
    rssi: loraSerial.rssi ?? linkInfo?.quality?.rssi ?? null,
    snr: loraSerial.snr ?? linkInfo?.quality?.snr ?? null,
  };
  const cadenceMs = linkInfo?.captureIntervalMs || LORA_CAPTURE_INTERVAL_MS;
  const elapsedMs = latest?.timestamp ? Math.max(0, now - latest.timestamp) : null;
  const cycleMs = elapsedMs !== null ? elapsedMs % cadenceMs : 0;
  const nextInSec = elapsedMs !== null ? Math.max(0.1, (cadenceMs - cycleMs) / 1000) : cadenceMs / 1000;
  const cyclePct = elapsedMs !== null ? Math.min(100, (cycleMs / cadenceMs) * 100) : 0;

  return (
    <div className="space-y-3 transition-opacity duration-150">
      <div className="flex flex-wrap items-center justify-between gap-2 border border-[var(--line)] bg-[var(--panel-2)] px-3 py-2">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.5} aria-hidden="true" />
          <div>
            <p className="text-xs font-semibold text-[var(--text)]">
              Camera feed unavailable on LoRa link
            </p>
            <p className="font-mono text-[11px] text-[var(--muted)]">
              {Math.round(cadenceMs / 1000)}s auto-capture active · sent via LoRa or buffered on Pi until Wi-Fi returns
            </p>
          </div>
        </div>
        <Link
          to="/images"
          className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--accent)]/60 bg-[var(--panel)] px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--panel-2)]"
        >
          <span>Open Images</span>
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
        </Link>
      </div>

      {/* 5-second still capture cadence bar + Pi buffer count */}
      <div className="space-y-1 border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] tabular-nums">
          <span className="text-[var(--muted)]">
            CAPTURE CADENCE ({Math.round(cadenceMs / 1000)}s) · NEXT ~{nextInSec.toFixed(1)}s
          </span>
          {linkInfo?.bufferedImages !== null && linkInfo?.bufferedImages !== undefined && (
            <span className="inline-flex items-center gap-1 text-[var(--warn)]">
              <HardDrive className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
              PI BUFFER QUEUE: {linkInfo.bufferedImages}
            </span>
          )}
        </div>
        <div className="h-1 w-full bg-[var(--panel-2)]">
          <div className="h-full bg-[var(--accent)]" style={{ width: `${cyclePct}%` }} />
        </div>
      </div>

      {/* Latest still thumbnail */}
      <div className="grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)]">
        <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-[2px] border border-[var(--line)] bg-[var(--viewport-bg)]">
          {latest?.thumbUrl ? (
            <img
              src={latest.thumbUrl}
              alt="Latest rover still capture"
              className="h-full w-full object-contain"
            />
          ) : loading ? (
            <span className="font-mono text-[10px] text-[var(--muted)]">LOADING…</span>
          ) : (
            <div className="flex flex-col items-center gap-1 text-[var(--muted)]">
              <Camera className="h-5 w-5" strokeWidth={1.5} />
              <span className="font-mono text-[10px]">NO CAPTURES YET</span>
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between gap-2">
          <div className="grid grid-cols-2 gap-2">
            <Readout
              label="Last capture"
              size="sm"
              value={latest?.timestamp ? new Date(latest.timestamp).toLocaleTimeString() : '--'}
              sub={latest?.timestamp ? formatAge(now - latest.timestamp) : 'none received'}
            />
            <Readout
              label="Source / Size"
              size="sm"
              value={latest ? `${latest.source.toUpperCase()} · ${latest.width}×${latest.height}` : '--'}
              sub={latest?.label ? `${latest.label} (${Math.round((latest.confidence || 0) * 100)}%)` : 'no detection tag'}
            />
          </div>

          {/* Optional LoRa link-quality readouts */}
          <div className="grid grid-cols-2 gap-2 border-t border-[var(--line)] pt-2 sm:grid-cols-4">
            <Readout label="RSSI" size="sm" value={q.rssi !== null && q.rssi !== undefined ? q.rssi : '--'} unit="dBm" />
            <Readout label="SNR" size="sm" value={q.snr !== null && q.snr !== undefined ? q.snr : '--'} unit="dB" />
            <Readout label="Loss" size="sm" value={q.packetLoss !== null && q.packetLoss !== undefined ? q.packetLoss : '--'} unit="%" />
            <Readout
              label="SF / Pkt"
              size="sm"
              value={q.spreadingFactor ? `SF${q.spreadingFactor}` : '--'}
              sub={q.packetIntervalMs ? `${(q.packetIntervalMs / 1000).toFixed(1)}s int` : undefined}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
