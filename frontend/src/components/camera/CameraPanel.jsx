import { memo, useState, useRef, useCallback, useMemo } from 'react';
import { Maximize2, Minimize2, ShieldAlert } from 'lucide-react';
import { OVERLAY_MIN_CONFIDENCE } from '../../config/constants';
import { usePiApi } from '../../hooks/usePiApi';
import { useNow } from '../../hooks/useNow';
import { useFullscreen } from '../../hooks/useFullscreen';
import { useCameraConfig } from '../../hooks/useCameraConfig';
import { isDetectionFresh } from '../../lib/detections';
import CameraStream from './CameraStream';
import DetectionOverlay from './DetectionOverlay';
import DetectionSummary from './DetectionSummary';
import CameraOffline from './CameraOffline';
import StatusTag from '../ui/StatusTag';

const EMPTY = [];

const FpsDisplay = memo(function FpsDisplay() {
  const { sensors } = usePiApi();
  const fps = sensors?.data?.fps ?? null;
  if (fps === null) return null;
  return (
    <span className="font-mono text-[11px] tabular-nums text-[var(--ok)]">
      {fps.toFixed(1)} fps
    </span>
  );
});

const DetectionSection = memo(function DetectionSection({ detections, showOverlay }) {
  const now = useNow();
  const payload = detections?.data;
  const fresh = isDetectionFresh(payload, now);
  const visibleObjects = useMemo(
    () =>
      fresh && payload
        ? payload.objects.filter((o) => o.confidence >= OVERLAY_MIN_CONFIDENCE)
        : EMPTY,
    [fresh, payload],
  );

  return showOverlay ? (
    <DetectionOverlay
      objects={visibleObjects}
      frameWidth={payload?.frameWidth}
      frameHeight={payload?.frameHeight}
    />
  ) : null;
});

const DetectionSummarySection = memo(function DetectionSummarySection({ detections }) {
  const now = useNow();
  const payload = detections?.data;
  const fresh = isDetectionFresh(payload, now);
  const visibleObjects = useMemo(
    () =>
      fresh && payload
        ? payload.objects.filter((o) => o.confidence >= OVERLAY_MIN_CONFIDENCE)
        : EMPTY,
    [fresh, payload],
  );
  return (
    <DetectionSummary
      objects={visibleObjects}
      fresh={fresh}
      hasPayload={Boolean(payload)}
      error={detections?.error}
    />
  );
});

export default memo(function CameraPanel({ detections, onStreamStatus }) {
  const containerRef = useRef(null);
  const { isFullscreen, toggle: toggleFullscreen, supported: fullscreenSupported } = useFullscreen(containerRef);
  const { streamUrl, source, mixedContentBlocked } = useCameraConfig();

  const [showOverlay, setShowOverlay] = useState(true);
  const [offline, setOffline] = useState(false);

  const handleLoad = useCallback(() => setOffline(false), []);
  const handleError = useCallback(() => setOffline(true), []);
  const handleRetry = useCallback(() => setOffline(false), []);
  const toggleOverlay = useCallback(() => setShowOverlay((v) => !v), []);

  const streamLabel = mixedContentBlocked
    ? 'mixed-content blocked'
    : !streamUrl
      ? 'unconfigured'
      : offline
        ? 'offline'
        : `live (${source})`;

  const stableStatus = useMemo(
    () => ({ label: streamLabel, reconnects: 0, freshness: 'unknown' }),
    [streamLabel],
  );
  const prevLabelRef = useRef('');
  if (prevLabelRef.current !== streamLabel) {
    prevLabelRef.current = streamLabel;
    onStreamStatus?.(stableStatus);
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <StatusTag
            status={mixedContentBlocked || offline || !streamUrl ? 'warn' : 'nominal'}
            label={streamLabel}
          />
          <FpsDisplay />
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={toggleOverlay}
            aria-pressed={showOverlay}
            className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2 py-1 font-mono text-[11px] text-[var(--text)] hover:border-[var(--accent)]"
          >
            {showOverlay ? 'Boxes: ON' : 'Boxes: OFF'}
          </button>
          {fullscreenSupported && (
            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2 py-1 font-mono text-[11px] text-[var(--text)] hover:border-[var(--accent)]"
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="h-3 w-3" strokeWidth={1.5} /> Exit
                </>
              ) : (
                <>
                  <Maximize2 className="h-3 w-3" strokeWidth={1.5} /> Full
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Camera viewport with corner crosshair ticks */}
      <div
        ref={containerRef}
        className="crosshair-frame relative w-full overflow-hidden rounded-[2px] border border-[var(--line)] bg-[var(--viewport-bg)]"
        style={isFullscreen ? { width: '100%', height: '100%' } : { aspectRatio: '4/3' }}
      >
        <span className="crosshair-tick crosshair-tl" aria-hidden="true" />
        <span className="crosshair-tick crosshair-tr" aria-hidden="true" />
        <span className="crosshair-tick crosshair-bl" aria-hidden="true" />
        <span className="crosshair-tick crosshair-br" aria-hidden="true" />

        {mixedContentBlocked ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[var(--bg)] p-4 text-center">
            <ShieldAlert className="h-6 w-6 text-[var(--warn)]" strokeWidth={1.5} aria-hidden="true" />
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-[var(--warn)]">
              Mixed content blocked
            </p>
            <p className="max-w-md text-xs text-[var(--text)]">
              This page is served over HTTPS, so the browser blocked the insecure stream{' '}
              <code className="font-mono text-[11px] text-[var(--accent)]">{streamUrl}</code>.
            </p>
            <p className="max-w-md text-[11px] leading-relaxed text-[var(--muted)]">
              Options: expose the camera via an HTTPS tunnel (Cloudflare Tunnel or ngrok) and update{' '}
              <code className="font-mono">/rover/camera/streamUrl</code>, or deploy{' '}
              <code className="font-mono">backend/</code> on Render/Railway and set{' '}
              <code className="font-mono">VITE_API_BASE_URL</code> +{' '}
              <code className="font-mono">VITE_FORCE_CAMERA_PROXY=true</code>.
            </p>
          </div>
        ) : !streamUrl ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[var(--bg)] p-4 text-center">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
              No camera stream URL configured
            </p>
            <p className="max-w-sm text-[11px] text-[var(--muted)]">
              Set <code className="font-mono text-[var(--text)]">/rover/camera/streamUrl</code> in RTDB or{' '}
              <code className="font-mono text-[var(--text)]">VITE_CAMERA_STREAM_URL</code>, or switch to LORA mode.
            </p>
          </div>
        ) : offline ? (
          <CameraOffline url={streamUrl} onRetry={handleRetry} />
        ) : (
          <>
            <CameraStream url={streamUrl} onLoad={handleLoad} onError={handleError} />
            <DetectionSection detections={detections} showOverlay={showOverlay} />
          </>
        )}
      </div>

      <DetectionSummarySection detections={detections} />
    </div>
  );
});
