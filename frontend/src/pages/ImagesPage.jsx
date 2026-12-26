import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  ImageOff,
  MapPin,
  RefreshCw,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { IMAGES_REALTIME_LIMIT, RTDB_PATHS } from '../config/constants';
import {
  fetchOlderImages,
  requestCapture,
  subscribeLatestImages,
  subscribePiBufferedImages,
  syncBufferedCaptures,
} from '../services/images';
import { fetchLocalImagesPage } from '../services/localMongo';
import { useLoraSerial } from '../hooks/useLoraSerial';
import { useRtdbValue } from '../hooks/useRtdbValue';
import { useLinkMode } from '../hooks/useLinkMode';
import Panel from '../components/ui/Panel';
import StatusTag from '../components/ui/StatusTag';
import DetectionOverlay from '../components/camera/DetectionOverlay';

const TIME_RANGES = [
  { id: 'all', label: 'All time', ms: null },
  { id: '15m', label: '15m', ms: 15 * 60_000 },
  { id: '1h', label: '1h', ms: 60 * 60_000 },
  { id: '24h', label: '24h', ms: 24 * 60 * 60_000 },
];

function formatTs(ms) {
  if (!ms) return '--';
  const d = new Date(ms);
  return d.toLocaleTimeString([], { hour12: false });
}

function formatFullTs(ms) {
  if (!ms) return '--';
  return new Date(ms).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

function ImageThumb({ img, onSelect }) {
  const [broken, setBroken] = useState(false);
  const isPartial =
    typeof img.chunksReceived === 'number' &&
    typeof img.totalChunks === 'number' &&
    img.totalChunks > 0 &&
    img.chunksReceived < img.totalChunks;

  const pct = isPartial ? Math.round((img.chunksReceived / img.totalChunks) * 100) : 100;

  return (
    <button
      type="button"
      onClick={() => onSelect(img.id)}
      className="group flex flex-col overflow-hidden rounded-[2px] border border-[var(--line)] bg-[var(--panel)] text-left hover:border-[var(--accent)]"
    >
      <div className="relative aspect-square w-full overflow-hidden border-b border-[var(--line)] bg-[var(--viewport-bg)]">
        {!img.thumbUrl || broken ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-[var(--muted)]">
            <ImageOff className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
            <span className="font-mono text-[10px]">UNAVAILABLE</span>
          </div>
        ) : (
          <img
            src={img.thumbUrl}
            alt={`Capture ${img.id}`}
            loading="lazy"
            onError={() => setBroken(true)}
            className="h-full w-full object-cover"
          />
        )}

        {/* Source & detection micro tags */}
        <div className="pointer-events-none absolute inset-x-1.5 top-1.5 flex items-center justify-between gap-1 font-mono text-[10px]">
          <span className="border border-[var(--line)] bg-[var(--bg)]/90 px-1 py-0.5 uppercase text-[var(--text)]">
            {img.source}
          </span>
          {img.label && (
            <span
              className="border border-[var(--line)] bg-[var(--bg)]/90 px-1 py-0.5"
              style={{ color: img.label === 'person' ? 'var(--danger)' : 'var(--accent)' }}
            >
              {img.label} {img.confidence != null ? `${Math.round(img.confidence * 100)}%` : ''}
            </span>
          )}
        </div>

        {/* Progressive LoRa chunk bar */}
        {isPartial && (
          <div className="absolute inset-x-0 bottom-0 border-t border-[var(--line)] bg-[var(--bg)]/95 px-1.5 py-1">
            <div className="mb-0.5 flex justify-between font-mono text-[9px] text-[var(--warn)]">
              <span>receiving {img.chunksReceived} of {img.totalChunks} chunks</span>
              <span>{pct}%</span>
            </div>
            <div className="h-1 w-full bg-[var(--panel-2)]">
              <div className="h-full bg-[var(--warn)]" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 px-2 py-1.5 font-mono text-[10px] tabular-nums text-[var(--muted)]">
        <span className="truncate text-[var(--text)]">{formatTs(img.timestamp)}</span>
        <span className="shrink-0">{img.width}×{img.height}</span>
      </div>
    </button>
  );
}

function ImageViewer({ image, hasPrev, hasNext, onPrev, onNext, onClose }) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setBroken(false);
  }, [image.id]);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && hasPrev) onPrev();
      else if (e.key === 'ArrowRight' && hasNext) onNext();
      else if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(5, +(z + 0.5).toFixed(2)));
      else if (e.key === '-') setZoom((z) => Math.max(1, +(z - 0.5).toFixed(2)));
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, onPrev, onNext, hasPrev, hasNext]);

  const boxedDetections = useMemo(
    () => (image.detections || []).filter((d) => Array.isArray(d.bbox) && d.bbox.length === 4),
    [image.detections],
  );

  const isPartial =
    typeof image.chunksReceived === 'number' &&
    typeof image.totalChunks === 'number' &&
    image.totalChunks > 0 &&
    image.chunksReceived < image.totalChunks;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Image capture ${image.id}`}
      className="fixed inset-0 z-50 flex flex-col bg-[var(--bg)]/95 lg:flex-row"
    >
      {/* Main canvas viewport */}
      <div className="relative flex flex-1 flex-col overflow-hidden">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--panel)] px-3 py-2">
          <div className="flex items-center gap-2 font-mono text-xs">
            <span className="text-[var(--text)]">{image.id}</span>
            <span className="text-[var(--muted)]">{formatFullTs(image.timestamp)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, +(z - 0.5).toFixed(2)))}
              aria-label="Zoom out"
              className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-1 text-[var(--text)] hover:border-[var(--accent)]"
            >
              <ZoomOut className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
            <span className="min-w-[44px] text-center font-mono text-[11px] tabular-nums text-[var(--muted)]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(5, +(z + 0.5).toFixed(2)))}
              aria-label="Zoom in"
              className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-1 text-[var(--text)] hover:border-[var(--accent)]"
            >
              <ZoomIn className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}
              aria-label="Reset zoom"
              className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-1 text-[var(--text)] hover:border-[var(--accent)]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close viewer"
              className="ml-2 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-1 text-[var(--text)] hover:border-[var(--danger)]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Image + Pan/Zoom + Detection Boxes */}
        <div
          className="relative flex flex-1 items-center justify-center overflow-hidden bg-[var(--viewport-bg)]"
          style={{ cursor: zoom > 1 ? (dragging ? 'grabbing' : 'grab') : 'default' }}
          onWheel={(e) => {
            e.preventDefault();
            setZoom((z) => Math.max(1, Math.min(5, +(z + (e.deltaY < 0 ? 0.25 : -0.25)).toFixed(2))));
          }}
          onPointerDown={(e) => {
            if (zoom <= 1) return;
            setDragging(true);
            setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
          }}
          onPointerMove={(e) => {
            if (!dragging) return;
            setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
          }}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
        >
          {!image.url || broken ? (
            <div className="flex flex-col items-center gap-2 text-[var(--muted)]">
              <ImageOff className="h-8 w-8" strokeWidth={1.5} />
              <span className="font-mono text-xs">BROKEN OR MISSING IMAGE DATA</span>
            </div>
          ) : (
            <div
              className="relative flex h-full w-full items-center justify-center p-4"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: 'center center',
              }}
            >
              <div
                className="relative max-h-full max-w-full"
                style={{ aspectRatio: `${image.width} / ${image.height}` }}
              >
                <img
                  src={image.url}
                  alt={`Capture ${image.id}`}
                  onError={() => setBroken(true)}
                  draggable={false}
                  className="block h-full w-full object-contain"
                />
                {boxedDetections.length > 0 && (
                  <DetectionOverlay
                    objects={boxedDetections}
                    frameWidth={image.width}
                    frameHeight={image.height}
                  />
                )}
              </div>
            </div>
          )}

          {/* Previous / Next controls */}
          {hasPrev && (
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous image"
              className="absolute left-3 top-1/2 -translate-y-1/2 rounded-[2px] border border-[var(--line)] bg-[var(--panel)] p-2 text-[var(--text)] hover:border-[var(--accent)]"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
            </button>
          )}
          {hasNext && (
            <button
              type="button"
              onClick={onNext}
              aria-label="Next image"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-[2px] border border-[var(--line)] bg-[var(--panel)] p-2 text-[var(--text)] hover:border-[var(--accent)]"
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>

      {/* Metadata sidebar */}
      <aside className="w-full shrink-0 border-t border-[var(--line)] bg-[var(--panel)] p-3 lg:w-72 lg:border-l lg:border-t-0">
        <div className="space-y-3">
          <div className="border-b border-[var(--line)] pb-2">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
              Capture Metadata
            </p>
          </div>

          <dl className="space-y-2 font-mono text-xs">
            <MetaRow label="Timestamp" value={formatFullTs(image.timestamp)} />
            <MetaRow label="Source" value={image.source.toUpperCase()} />
            <MetaRow label="Dimensions" value={`${image.width} × ${image.height}`} />
            <MetaRow
              label="Detection"
              value={
                image.label
                  ? `${image.label} (${image.confidence != null ? `${Math.round(image.confidence * 100)}%` : '--'})`
                  : 'None'
              }
            />
            <MetaRow
              label="Coordinates"
              value={
                image.lat !== null && image.lon !== null
                  ? `${image.lat.toFixed(5)}, ${image.lon.toFixed(5)}`
                  : 'Unavailable'
              }
            />
            {image.note && <MetaRow label="Note" value={image.note} />}
          </dl>

          {isPartial && (
            <div className="border border-[var(--line)] bg-[var(--panel-2)] p-2 font-mono text-[11px]">
              <div className="mb-1 flex justify-between text-[var(--warn)]">
                <span>receiving {image.chunksReceived} of {image.totalChunks} chunks</span>
                <span>{Math.round((image.chunksReceived / image.totalChunks) * 100)}%</span>
              </div>
              <div className="h-1.5 w-full bg-[var(--bg)]">
                <div
                  className="h-full bg-[var(--warn)]"
                  style={{ width: `${(image.chunksReceived / image.totalChunks) * 100}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2 pt-2">
            {image.lat !== null && image.lon !== null && (
              <Link
                to={`/map?lat=${image.lat}&lon=${image.lon}&focus=${encodeURIComponent(image.id)}`}
                className="flex items-center justify-center gap-1.5 rounded-[2px] border border-[var(--accent)] bg-[var(--panel-2)] px-3 py-1.5 font-mono text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--bg)]"
              >
                <MapPin className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Show on map</span>
              </Link>
            )}

            {image.url && !broken && (
              <a
                href={image.url}
                download={`trinetra-${image.id}.png`}
                className="flex items-center justify-center gap-1.5 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-3 py-1.5 font-mono text-xs text-[var(--text)] hover:border-[var(--accent)]"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Download image</span>
              </a>
            )}
          </div>

          <p className="font-mono text-[10px] text-[var(--muted)]">
            Keys: ←/→ navigate · +/- zoom · Esc close
          </p>
        </div>
      </aside>
    </div>
  );
}

function MetaRow({ label, value }) {
  return (
    <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
      <dt className="text-[10px] uppercase tracking-[0.06em] text-[var(--muted)]">{label}</dt>
      <dd className="mt-0.5 break-words text-[11px] text-[var(--text)]">{value}</dd>
    </div>
  );
}

export default function ImagesPage() {
  const [liveState, setLiveState] = useState({
    images: [],
    lastDoc: null,
    mongoNextBefore: null,
    mongoNextSkip: null,
    hasMore: false,
    loading: true,
    error: null,
  });
  const [mongoState, setMongoState] = useState({
    items: [],
    nextBefore: null,
    nextSkip: null,
    hasMore: false,
    loading: true,
    error: null,
  });
  const [olderImages, setOlderImages] = useState([]);
  const [piBufferedImages, setPiBufferedImages] = useState([]);
  const [olderCursor, setOlderCursor] = useState(null);
  const [olderMongoCursor, setOlderMongoCursor] = useState({ before: null, skip: null });
  const [olderHasMore, setOlderHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const lora = useLoraSerial();

  const [timeRange, setTimeRange] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [classFilter, setClassFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('newest');
  const [density, setDensity] = useState('standard');
  const [selectedId, setSelectedId] = useState(null);

  const [reqBusy, setReqBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [reqError, setReqError] = useState(null);
  const { data: captureReq } = useRtdbValue(RTDB_PATHS.captureRequest);
  const linkInfo = useLinkMode();

  useEffect(() => {
    let active = true;
    fetchLocalImagesPage({ limit: IMAGES_REALTIME_LIMIT }).then((res) => {
      if (!active) return;
      setMongoState({
        items: res.items,
        nextBefore: res.nextBefore,
        nextSkip: res.nextSkip,
        hasMore: res.hasMore,
        loading: false,
        error: res.error,
      });
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    return subscribeLatestImages(IMAGES_REALTIME_LIMIT, (state) => {
      setLiveState(state);
    });
  }, []);

  useEffect(() => {
    return subscribePiBufferedImages(setPiBufferedImages);
  }, []);

  // Collect live LoRa `img` packets received via USB Serial so they appear immediately
  const loraLiveImages = useMemo(() => {
    const out = [];
    const seen = new Set();
    const push = (imgObj) => {
      if (!imgObj || typeof imgObj !== 'object') return;
      const src = imgObj.dataUrl || (imgObj.jpg_b64 ? `data:image/jpeg;base64,${imgObj.jpg_b64}` : null);
      if (!src) return;
      const id = String(imgObj.id || (imgObj.cycleId != null ? `lora-${imgObj.cycleId}` : `lora-${imgObj.timestamp || Date.now()}`));
      if (seen.has(id)) return;
      seen.add(id);
      out.push({
        id,
        timestamp: typeof imgObj.timestamp === 'number' ? imgObj.timestamp : Date.now(),
        uploadedAt: typeof imgObj.timestamp === 'number' ? imgObj.timestamp : Date.now(),
        url: src,
        thumbUrl: src,
        width: 320,
        height: 240,
        source: 'lora',
        buffered: false,
        label: null,
        confidence: null,
        detections: [],
        lat: null,
        lon: null,
        note: imgObj.cycleId != null ? `LoRa cycle #${imgObj.cycleId}` : null,
        chunksReceived: null,
        totalChunks: null,
      });
    };
    if (lora.latestImage) push(lora.latestImage);
    if (lora.cycles && typeof lora.cycles === 'object') {
      for (const cyc of Object.values(lora.cycles)) {
        if (cyc?.packets?.img) push(cyc.packets.img);
      }
    }
    return out;
  }, [lora.latestImage, lora.cycles]);

  const allImages = useMemo(() => {
    const map = new Map();
    for (const img of loraLiveImages) map.set(img.id, img);
    for (const img of piBufferedImages) {
      if (!map.has(img.id)) map.set(img.id, img);
    }
    for (const img of mongoState.items) {
      if (!map.has(img.id)) map.set(img.id, img);
    }
    for (const img of liveState.images) {
      if (!map.has(img.id)) map.set(img.id, img);
    }
    for (const img of olderImages) {
      if (!map.has(img.id)) map.set(img.id, img);
    }
    return [...map.values()];
  }, [loraLiveImages, piBufferedImages, mongoState.items, liveState.images, olderImages]);

  const classOptions = useMemo(() => {
    const set = new Set();
    for (const img of allImages) {
      if (img.label) set.add(img.label);
      for (const d of img.detections || []) {
        if (d.label) set.add(d.label);
      }
    }
    return [...set].sort();
  }, [allImages]);

  const filtered = useMemo(() => {
    const now = Date.now();
    const rangeDef = TIME_RANGES.find((r) => r.id === timeRange);
    const minTs = rangeDef?.ms ? now - rangeDef.ms : 0;

    return allImages
      .filter((img) => {
        if (minTs && img.timestamp < minTs) return false;
        if (sourceFilter !== 'all' && img.source !== sourceFilter) return false;
        if (classFilter !== 'all') {
          const hasLabel =
            img.label === classFilter ||
            (img.detections || []).some((d) => d.label === classFilter);
          if (!hasLabel) return false;
        }
        return true;
      })
      .sort((a, b) => (sortOrder === 'newest' ? b.timestamp - a.timestamp : a.timestamp - b.timestamp));
  }, [allImages, timeRange, sourceFilter, classFilter, sortOrder]);

  const selectedIndex = filtered.findIndex((i) => i.id === selectedId);
  const selectedImage = selectedIndex >= 0 ? filtered[selectedIndex] : null;

  const handleLoadMore = useCallback(async () => {
    if (loadingMore) return;
    const mongoBefore = olderMongoCursor.before ?? liveState.mongoNextBefore ?? mongoState.nextBefore;
    const mongoSkip = olderMongoCursor.skip ?? liveState.mongoNextSkip ?? mongoState.nextSkip;
    const cursor = olderCursor || liveState.lastDoc;
    if (!mongoBefore && !mongoSkip && !cursor) return;

    setLoadingMore(true);
    try {
      const nextItems = [];
      let moreMongo = false;
      let moreFs = false;

      if (mongoBefore || mongoSkip) {
        const mRes = await fetchLocalImagesPage({
          limit: IMAGES_REALTIME_LIMIT,
          before: mongoBefore,
          skip: mongoBefore ? 0 : mongoSkip,
        });
        if (mRes.error) {
          setMongoState((prev) => ({ ...prev, error: mRes.error }));
        } else {
          nextItems.push(...mRes.items);
          setOlderMongoCursor({ before: mRes.nextBefore, skip: mRes.nextSkip });
          moreMongo = mRes.hasMore;
        }
      }

      if (cursor) {
        const res = await fetchOlderImages(cursor, IMAGES_REALTIME_LIMIT);
        nextItems.push(...res.images);
        setOlderCursor(res.lastDoc);
        moreFs = res.hasMore;
      }

      if (nextItems.length > 0) {
        setOlderImages((prev) => {
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...nextItems.filter((x) => !seen.has(x.id))];
        });
      }
      setOlderHasMore(moreMongo || moreFs);
    } finally {
      setLoadingMore(false);
    }
  }, [olderCursor, olderMongoCursor, liveState.lastDoc, liveState.mongoNextBefore, liveState.mongoNextSkip, mongoState.nextBefore, mongoState.nextSkip, loadingMore]);

  async function handleRequestCapture() {
    setReqBusy(true);
    setReqError(null);
    try {
      await requestCapture();
    } catch (err) {
      setReqError(err?.message || 'Failed to send capture request');
    } finally {
      setReqBusy(false);
    }
  }

  async function handleSyncPi() {
    setSyncBusy(true);
    try {
      await syncBufferedCaptures();
    } finally {
      setSyncBusy(false);
    }
  }

  const gridClass =
    density === 'compact'
      ? 'grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6'
      : 'grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-4';

  const isLoading = mongoState.loading && liveState.loading && allImages.length === 0;
  const apiError = mongoState.error || liveState.error;
  const canLoadMore = (olderCursor || olderMongoCursor.before || olderMongoCursor.skip)
    ? olderHasMore
    : (mongoState.hasMore || liveState.hasMore);

  return (
    <div className="space-y-3">
      <Panel
        title="Still Capture Archive"
        meta={
          <div className="flex items-center gap-3">
            {linkInfo.mode === 'LORA' && (
              <StatusTag
                status="accent"
                label={`${Math.round(linkInfo.captureIntervalMs / 1000)}S CADENCE`}
              />
            )}
            <span>{filtered.length} SHOWN</span>
            {captureReq?.status && (
              <StatusTag
                status={
                  captureReq.status === 'done'
                    ? 'nominal'
                    : captureReq.status === 'failed'
                      ? 'alarm'
                      : 'warn'
                }
                label={`REQ: ${captureReq.status.toUpperCase()}`}
              />
            )}
          </div>
        }
      >
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Time range */}
            <div className="inline-flex rounded-[2px] border border-[var(--line)] bg-[var(--bg)] p-0.5">
              {TIME_RANGES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setTimeRange(r.id)}
                  className={`rounded-[1px] px-2 py-0.5 font-mono text-[11px] ${
                    timeRange === r.id
                      ? 'bg-[var(--panel-2)] text-[var(--accent)]'
                      : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            {/* Source */}
            <select
              aria-label="Filter by source"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="rounded-[2px] border border-[var(--line)] bg-[var(--bg)] px-2 py-1 font-mono text-[11px] text-[var(--text)]"
            >
              <option value="all">Source: ALL</option>
              <option value="lora">Source: LORA</option>
              <option value="wifi">Source: WIFI</option>
              <option value="pi-sync">Source: PI-SYNC</option>
            </select>

            {/* Class */}
            <select
              aria-label="Filter by detected class"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="rounded-[2px] border border-[var(--line)] bg-[var(--bg)] px-2 py-1 font-mono text-[11px] text-[var(--text)]"
            >
              <option value="all">Class: ALL</option>
              {classOptions.map((c) => (
                <option key={c} value={c}>
                  Class: {c}
                </option>
              ))}
            </select>

            {/* Sort */}
            <select
              aria-label="Sort order"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="rounded-[2px] border border-[var(--line)] bg-[var(--bg)] px-2 py-1 font-mono text-[11px] text-[var(--text)]"
            >
              <option value="newest">Sort: Newest</option>
              <option value="oldest">Sort: Oldest</option>
            </select>

            {/* Density */}
            <div className="inline-flex rounded-[2px] border border-[var(--line)] bg-[var(--bg)] p-0.5">
              {['standard', 'compact'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDensity(d)}
                  className={`rounded-[1px] px-2 py-0.5 font-mono text-[11px] uppercase ${
                    density === d
                      ? 'bg-[var(--panel-2)] text-[var(--accent)]'
                      : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {linkInfo.piLink === 'live' && (
              <button
                type="button"
                onClick={handleSyncPi}
                disabled={syncBusy}
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1 font-mono text-[11px] text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                <span>{syncBusy ? 'Syncing…' : 'Sync Pi buffer'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleRequestCapture}
              disabled={reqBusy}
              className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--accent)] bg-[var(--panel-2)] px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--bg)] disabled:opacity-50"
            >
              <Camera className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              <span>{reqBusy ? 'Requesting…' : 'Request capture'}</span>
            </button>
          </div>
        </div>

        {reqError && (
          <p role="alert" className="mt-2 font-mono text-xs text-[var(--danger)]">
            {reqError}
          </p>
        )}
        {apiError && (
          <div
            role="alert"
            className="mt-2 rounded-[2px] border border-[var(--danger)]/60 bg-[var(--alert-bg)] px-3 py-2 font-mono text-xs text-[var(--alert-text)]"
          >
            {apiError}
          </div>
        )}
      </Panel>

      {/* Gallery body */}
      {isLoading ? (
        <div className={gridClass} aria-label="Loading captures">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="aspect-square rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)]"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Panel>
          <p className="py-10 text-center font-mono text-xs text-[var(--muted)]">
            No captures received yet
          </p>
        </Panel>
      ) : (
        <>
          <div className={gridClass}>
            {filtered.map((img) => (
              <ImageThumb key={img.id} img={img} onSelect={setSelectedId} />
            ))}
          </div>

          {canLoadMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="rounded-[2px] border border-[var(--line)] bg-[var(--panel)] px-4 py-1.5 font-mono text-xs text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-50"
              >
                {loadingMore ? 'Loading older…' : 'Load older captures'}
              </button>
            </div>
          )}
        </>
      )}

      {selectedImage && (
        <ImageViewer
          image={selectedImage}
          hasPrev={selectedIndex > 0}
          hasNext={selectedIndex < filtered.length - 1}
          onPrev={() => setSelectedId(filtered[selectedIndex - 1].id)}
          onNext={() => setSelectedId(filtered[selectedIndex + 1].id)}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  );
}
