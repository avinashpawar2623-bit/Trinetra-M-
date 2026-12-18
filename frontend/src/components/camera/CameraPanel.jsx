import { memo, useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
  FlipHorizontal2,
  FlipVertical2,
  Maximize2,
  Minimize2,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { OVERLAY_MIN_CONFIDENCE } from '../../config/constants';
import { usePiApi } from '../../hooks/usePiApi';
import { useNow } from '../../hooks/useNow';
import { useFullscreen } from '../../hooks/useFullscreen';
import { useCameraConfig } from '../../hooks/useCameraConfig';
import { isDetectionFresh } from '../../lib/detections';
import { sendCameraModeCommand } from '../../lib/controlClient';
import CameraStream from './CameraStream';
import DetectionOverlay from './DetectionOverlay';
import DetectionSummary from './DetectionSummary';
import CameraOffline from './CameraOffline';
import StatusTag from '../ui/StatusTag';

const EMPTY = [];
const ROTATIONS = [0, 90, 180, 270];
const CAMERA_MODES = ['auto', 'day', 'night'];
const ORIENTATION_KEY = 'trinetra.cameraOrientation';

function readOrientation() {
  try {
    const raw = localStorage.getItem(ORIENTATION_KEY);
    if (!raw) return { rotation: 0, flipH: false, flipV: false, fitMode: 'contain' };
    const parsed = JSON.parse(raw);
    return {
      rotation: ROTATIONS.includes(parsed?.rotation) ? parsed.rotation : 0,
      flipH: Boolean(parsed?.flipH),
      flipV: Boolean(parsed?.flipV),
      fitMode: parsed?.fitMode === 'cover' ? 'cover' : 'contain',
    };
  } catch {
    return { rotation: 0, flipH: false, flipV: false, fitMode: 'contain' };
  }
}

const CameraHealthMeta = memo(function CameraHealthMeta() {
  const { sensors } = usePiApi();
  const s = sensors?.data;
  const fps = s?.fps ?? null;
  const mode = s?.cameraMode ?? null;
  const lux = s?.lux ?? null;
  if (fps === null && !mode && lux === null) return null;

  return (
    <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
      {fps !== null && <span className="text-[var(--ok)]">{fps.toFixed(1)} fps</span>}
      {mode && (
        <span className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--muted)]">
          {mode}
        </span>
      )}
      {lux !== null && <span className="text-[10px] text-[var(--muted)]">{Math.round(lux)} lx</span>}
    </div>
  );
});

const DetectionSection = memo(function DetectionSection({ detections, showOverlay, fitMode }) {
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
      fitMode={fitMode}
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
  const [retryToken, setRetryToken] = useState(0);
  const [camModePending, setCamModePending] = useState(false);
  const [orientation, setOrientation] = useState(readOrientation);
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });

  // Reset offline status when the user switches the backend URL.
  useEffect(() => {
    setOffline(false);
    setRetryToken(0);
  }, [streamUrl]);

  useEffect(() => {
    try {
      localStorage.setItem(ORIENTATION_KEY, JSON.stringify(orientation));
    } catch {
      // Ignore storage errors
    }
  }, [orientation]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      setViewportSize({ width: rect.width, height: rect.height });
    };
    measure();
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setViewportSize({ width, height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handleLoad = useCallback(() => setOffline(false), []);
  const handleError = useCallback(() => setOffline(true), []);
  const handleRetry = useCallback(() => {
    setOffline(false);
    setRetryToken((n) => n + 1);
  }, []);
  const toggleOverlay = useCallback(() => setShowOverlay((v) => !v), []);

  const setRotation = useCallback((deg) => {
    setOrientation((prev) => ({ ...prev, rotation: deg }));
  }, []);
  const toggleFlipH = useCallback(() => {
    setOrientation((prev) => ({ ...prev, flipH: !prev.flipH }));
  }, []);
  const toggleFlipV = useCallback(() => {
    setOrientation((prev) => ({ ...prev, flipV: !prev.flipV }));
  }, []);
  const toggleFitMode = useCallback(() => {
    setOrientation((prev) => ({
      ...prev,
      fitMode: prev.fitMode === 'cover' ? 'contain' : 'cover',
    }));
  }, []);
  const resetOrientation = useCallback(() => {
    setOrientation({ rotation: 0, flipH: false, flipV: false, fitMode: 'contain' });
  }, []);

  const handleCameraMode = useCallback(async (mode) => {
    setCamModePending(true);
    try {
      await sendCameraModeCommand(mode);
    } catch {
      // Ignore network error; UI reflects actual Pi state via /ws
    } finally {
      setCamModePending(false);
    }
  }, []);

  const { rotation, flipH, flipV, fitMode } = orientation;
  const isQuarterTurn = rotation === 90 || rotation === 270;
  const hasTransform = rotation !== 0 || flipH || flipV;

  // Swap width/height on 90°/270° so the rotated wrapper fills 100% of the
  // viewport container cleanly instead of shrinking into a small centered box.
  const hasSize = viewportSize.width > 0 && viewportSize.height > 0;
  const innerStyle = isQuarterTurn
    ? {
        position: 'absolute',
        left: '50%',
        top: '50%',
        width: hasSize ? `${viewportSize.height}px` : '75%',
        height: hasSize ? `${viewportSize.width}px` : '133.333%',
        transform: `translate(-50%, -50%) scale(${flipH ? -1 : 1}, ${flipV ? -1 : 1}) rotate(${rotation}deg)`,
        transformOrigin: 'center center',
      }
    : {
        position: 'absolute',
        inset: 0,
        transform: hasTransform
          ? `scale(${flipH ? -1 : 1}, ${flipV ? -1 : 1}) rotate(${rotation}deg)`
          : undefined,
        transformOrigin: 'center center',
      };

  // Append a cache-busting query param only when the user manually retries.
  const activeStreamUrl = useMemo(() => {
    if (!streamUrl) return null;
    if (retryToken === 0) return streamUrl;
    const sep = streamUrl.includes('?') ? '&' : '?';
    return `${streamUrl}${sep}r=${retryToken}`;
  }, [streamUrl, retryToken]);

  const streamLabel = mixedContentBlocked
    ? 'mixed-content blocked'
    : !streamUrl
      ? 'unconfigured'
      : offline
        ? 'offline'
        : `live (${source})`;

  const stableStatus = useMemo(
    () => ({ label: streamLabel, reconnects: retryToken, freshness: 'unknown' }),
    [streamLabel, retryToken],
  );
  const prevLabelRef = useRef('');
  if (prevLabelRef.current !== streamLabel) {
    prevLabelRef.current = streamLabel;
    onStreamStatus?.(stableStatus);
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusTag
            status={mixedContentBlocked || offline || !streamUrl ? 'warn' : 'nominal'}
            label={streamLabel}
          />
          <CameraHealthMeta />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Pi camera exposure mode: auto | day | night */}
          <div
            role="group"
            aria-label="Camera exposure mode"
            className="inline-flex rounded-[2px] border border-[var(--line)] bg-[var(--bg)] p-0.5"
          >
            {CAMERA_MODES.map((m) => (
              <button
                key={m}
                type="button"
                disabled={camModePending}
                onClick={() => handleCameraMode(m)}
                title={`Set Pi camera mode to ${m}`}
                className="rounded-[1px] border border-transparent px-1.5 py-0.5 font-mono text-[10px] uppercase text-[var(--muted)] hover:border-[var(--line)] hover:text-[var(--text)] disabled:opacity-50"
              >
                {m}
              </button>
            ))}
          </div>

          {/* Rotation selector */}
          <div
            role="group"
            aria-label="Camera rotation"
            className="inline-flex rounded-[2px] border border-[var(--line)] bg-[var(--bg)] p-0.5"
          >
            {ROTATIONS.map((deg) => (
              <button
                key={deg}
                type="button"
                aria-pressed={rotation === deg}
                onClick={() => setRotation(deg)}
                className={`rounded-[1px] px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                  rotation === deg
                    ? 'bg-[var(--panel-2)] text-[var(--accent)] border border-[var(--accent)]/50'
                    : 'border border-transparent text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                {deg}°
              </button>
            ))}
          </div>

          {/* Horizontal & Vertical flip */}
          <button
            type="button"
            onClick={toggleFlipH}
            aria-pressed={flipH}
            aria-label="Flip horizontal"
            title="Flip horizontal"
            className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-1 font-mono text-[11px] ${
              flipH
                ? 'border-[var(--accent)] bg-[var(--panel-2)] text-[var(--accent)]'
                : 'border-[var(--line)] bg-[var(--panel-2)] text-[var(--text)] hover:border-[var(--accent)]'
            }`}
          >
            <FlipHorizontal2 className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
            <span>H</span>
          </button>
          <button
            type="button"
            onClick={toggleFlipV}
            aria-pressed={flipV}
            aria-label="Flip vertical"
            title="Flip vertical"
            className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-1 font-mono text-[11px] ${
              flipV
                ? 'border-[var(--accent)] bg-[var(--panel-2)] text-[var(--accent)]'
                : 'border-[var(--line)] bg-[var(--panel-2)] text-[var(--text)] hover:border-[var(--accent)]'
            }`}
          >
            <FlipVertical2 className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
            <span>V</span>
          </button>

          {/* Contain vs Cover/Fill toggle */}
          <button
            type="button"
            onClick={toggleFitMode}
            aria-pressed={fitMode === 'cover'}
            title={fitMode === 'cover' ? 'Switch to Fit (contain)' : 'Switch to Fill (cover)'}
            className={`rounded-[2px] border px-2 py-1 font-mono text-[11px] ${
              fitMode === 'cover'
                ? 'border-[var(--accent)] bg-[var(--panel-2)] text-[var(--accent)]'
                : 'border-[var(--line)] bg-[var(--panel-2)] text-[var(--text)] hover:border-[var(--accent)]'
            }`}
          >
            {fitMode === 'cover' ? 'Fill' : 'Fit'}
          </button>

          {(hasTransform || fitMode !== 'contain') && (
            <button
              type="button"
              onClick={resetOrientation}
              aria-label="Reset camera orientation"
              title="Reset orientation"
              className="inline-flex items-center rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-1 text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
            >
              <RotateCcw className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}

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
              Use the top-bar URL switcher to pick an HTTPS endpoint, open the dashboard over HTTP on your LAN,
              or configure <code className="font-mono">VITE_FORCE_CAMERA_PROXY=true</code>.
            </p>
          </div>
        ) : !activeStreamUrl ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[var(--bg)] p-4 text-center">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
              No camera stream URL configured
            </p>
            <p className="max-w-sm text-[11px] text-[var(--muted)]">
              Pick a Pi backend URL from the top bar switcher (Local Wi-Fi or Tailscale), or switch to LORA mode.
            </p>
          </div>
        ) : offline ? (
          <CameraOffline url={activeStreamUrl} onRetry={handleRetry} />
        ) : (
          <div style={innerStyle}>
            <CameraStream
              url={activeStreamUrl}
              fitMode={fitMode}
              onLoad={handleLoad}
              onError={handleError}
            />
            <DetectionSection
              detections={detections}
              showOverlay={showOverlay}
              fitMode={fitMode}
            />
          </div>
        )}
      </div>

      <DetectionSummarySection detections={detections} />
    </div>
  );
});
