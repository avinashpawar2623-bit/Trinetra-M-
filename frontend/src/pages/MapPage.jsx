import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Crosshair, Download, Flag, RotateCcw, Trash2 } from 'lucide-react';
import { MAP_TRAIL_MAX_POINTS, NO_ECHO } from '../config/constants';
import { useRoverSensors } from '../hooks/useRoverSensors';
import { useDetections } from '../hooks/useDetections';
import { useNow } from '../hooks/useNow';
import { formatAge } from '../lib/levels';
import { isValidGpsCoord } from '../lib/normalize';
import {
  decimateTrail,
  haversineMeters,
  subscribePoseAndTrail,
  totalTrailMeters,
  trailToGeoJson,
} from '../services/pose';
import Panel from '../components/ui/Panel';
import StatusTag from '../components/ui/StatusTag';
import Readout from '../components/ui/Readout';
import GeoMapView from '../components/map/GeoMapView';
import LocalGridView from '../components/map/LocalGridView';

const EARTH_R = 6_371_000;

function projectOffset(lat, lon, headingDeg, distMeters) {
  const rad = ((headingDeg ?? 0) * Math.PI) / 180;
  const dLat = (Math.cos(rad) * distMeters) / EARTH_R;
  const dLon = (Math.sin(rad) * distMeters) / (EARTH_R * Math.cos((lat * Math.PI) / 180));
  return {
    lat: lat + (dLat * 180) / Math.PI,
    lon: lon + (dLon * 180) / Math.PI,
  };
}

export default function MapPage() {
  const [searchParams] = useSearchParams();
  const focusLat = Number(searchParams.get('lat'));
  const focusLon = Number(searchParams.get('lon'));
  const focusPoint =
    Number.isFinite(focusLat) && Number.isFinite(focusLon) && searchParams.has('lat')
      ? { lat: focusLat, lon: focusLon }
      : null;

  const [mode, setMode] = useState('geo');
  const [pose, setPose] = useState(null);
  const [lastKnown, setLastKnown] = useState(null);
  const [trail, setTrail] = useState([]);
  const [home, setHome] = useState(null);
  const [obstacles, setObstacles] = useState([]);
  const [alarms, setAlarms] = useState([]);
  const [poseError, setPoseError] = useState(null);
  const [follow, setFollow] = useState(true);
  const [layers, setLayers] = useState({
    trail: true,
    obstacles: true,
    detections: true,
    alarms: true,
  });

  const localRef = useRef(null);
  const sensors = useRoverSensors();
  const detections = useDetections();
  const now = useNow();

  // Subscribe to /rover/pose and /rover/history ONLY while MapPage is mounted
  useEffect(() => {
    return subscribePoseAndTrail({
      onPose: (next) => {
        setPose(next);
        if (next && isValidGpsCoord(next.lat, next.lon) && next.fix) {
          setLastKnown(next);
          setHome((prevHome) => prevHome || { lat: next.lat, lon: next.lon });
          setTrail((prev) => {
            const last = prev[prev.length - 1];
            if (last && last.lat === next.lat && last.lon === next.lon && last.timestamp === next.timestamp) {
              return prev;
            }
            return decimateTrail([...prev, next], MAP_TRAIL_MAX_POINTS);
          });
        }
      },
      onHistory: (pts) => {
        if (!pts.length) return;
        setTrail((prev) => decimateTrail(prev.length ? prev : pts, MAP_TRAIL_MAX_POINTS));
        const first = pts[0];
        if (first) setHome((prevHome) => prevHome || { lat: first.lat, lon: first.lon });
      },
      onError: (msg) => setPoseError(msg),
    });
  }, []);

  // Feed live Pi NEO-6M GPS telemetry from /ws and /sensors into MapPage pose, home & trail
  const sData = sensors.data;
  useEffect(() => {
    if (!sData) return;
    if (sData.nav?.home && isValidGpsCoord(sData.nav.home.lat, sData.nav.home.lon)) {
      setHome((prevHome) => prevHome || sData.nav.home);
    }
    if (sData.gpsOk === null && sData.gpsLat === null && sData.gpsLon === null) return;
    const validCoord = isValidGpsCoord(sData.gpsLat, sData.gpsLon);
    const hasValidFix = sData.gpsFix === true && validCoord;
    const next = {
      gpsOk: sData.gpsOk,
      lat: validCoord ? sData.gpsLat : null,
      lon: validCoord ? sData.gpsLon : null,
      heading: null,
      speed: sData.gpsSpeedKmh != null ? sData.gpsSpeedKmh / 3.6 : null,
      fix: hasValidFix,
      fixLabel: hasValidFix ? 'GPS Locked' : (sData.gpsOk === false ? 'GPS Offline' : 'Acquiring Satellites'),
      sats: sData.gpsSats ?? null,
      hdop: sData.gpsHdop ?? null,
      alt: sData.gpsAltM ?? null,
      timestamp: sData.updatedAt || sData.deviceTimestamp || Date.now(),
    };
    setPose(next);
    setPoseError(null);
    if (hasValidFix) {
      setLastKnown(next);
      setHome((prevHome) => prevHome || { lat: next.lat, lon: next.lon });
      setTrail((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.lat === next.lat && last.lon === next.lon) return prev;
        return decimateTrail([...prev, next], MAP_TRAIL_MAX_POINTS);
      });
    }
  }, [sData]);

  // Plot front ultrasonic obstacle points along rover heading
  const frontDist = sensors.data?.distanceFront;
  useEffect(() => {
    if (!lastKnown || typeof frontDist !== 'number' || frontDist === NO_ECHO || frontDist <= 0 || frontDist > 400) {
      return;
    }
    const pt = projectOffset(lastKnown.lat, lastKnown.lon, lastKnown.heading ?? 0, frontDist / 100);
    setObstacles((prev) => [...prev.slice(-299), { ...pt, t: Date.now() }]);
  }, [lastKnown, frontDist]);

  // Record alarm markers where flame/gas triggered
  const alarmKey = `${sensors.data?.flame === true}-${sensors.data?.mq2 === true}-${sensors.data?.mq6 === true}`;
  useEffect(() => {
    if (!lastKnown) return;
    const s = sensors.data;
    if (!s) return;
    const activeLabels = [];
    if (s.flame === true) activeLabels.push('FLAME');
    if (s.mq2 === true) activeLabels.push('MQ-2');
    if (s.mq6 === true) activeLabels.push('MQ-6');
    if (!activeLabels.length) return;
    setAlarms((prev) => [
      ...prev.slice(-99),
      { lat: lastKnown.lat, lon: lastKnown.lon, label: activeLabels.join('+'), t: Date.now() },
    ]);
  }, [alarmKey, lastKnown, sensors.data]);

  const activePose = pose && isValidGpsCoord(pose.lat, pose.lon) ? pose : lastKnown;
  const hasFix = Boolean(pose?.fix && isValidGpsCoord(pose?.lat, pose?.lon));
  const gpsStatusLabel = hasFix
    ? 'GPS Locked'
    : pose?.gpsOk === true || sData?.gpsOk === true
      ? 'Acquiring Satellites'
      : 'GPS Offline';
  const gpsStatusTone = hasFix ? 'nominal' : (gpsStatusLabel === 'Acquiring Satellites' ? 'warn' : 'offline');

  const distFromHome = useMemo(() => {
    if (!activePose || !home) return null;
    return haversineMeters(home.lat, home.lon, activePose.lat, activePose.lon);
  }, [activePose, home]);

  const trailLengthM = useMemo(() => totalTrailMeters(trail), [trail]);

  function handleSetHome() {
    if (activePose) setHome({ lat: activePose.lat, lon: activePose.lon });
  }

  function handleClearTrail() {
    setTrail([]);
    setObstacles([]);
    setAlarms([]);
  }

  function handleExportGeoJson() {
    const geo = trailToGeoJson(trail, activePose, home);
    const blob = new Blob([JSON.stringify(geo, null, 2)], { type: 'application/geo+json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trinetra-trail-${new Date().toISOString().replace(/[:.]/g, '-')}.geojson`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportPng() {
    const url = localRef.current?.exportPng();
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `trinetra-local-grid-${new Date().toISOString().replace(/[:.]/g, '-')}.png`;
    a.click();
  }

  function toggleLayer(key) {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <div className="space-y-3">
      {/* Control header */}
      <Panel
        title="Localisation & Navigation Plot"
        meta={
          <div className="flex items-center gap-3">
            <StatusTag
              status={gpsStatusTone}
              label={gpsStatusLabel}
            />
            <div
              role="group"
              aria-label="Map mode"
              className="inline-flex rounded-[2px] border border-[var(--line)] bg-[var(--bg)] p-0.5"
            >
              {[
                { id: 'geo', label: 'GEO' },
                { id: 'local', label: 'LOCAL GRID' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`rounded-[1px] px-2 py-0.5 font-mono text-[10px] font-semibold ${
                    mode === m.id
                      ? 'bg-[var(--panel-2)] text-[var(--accent)]'
                      : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Layer toggles */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              ['trail', 'Trail'],
              ['obstacles', 'Obstacles'],
              ['detections', 'Detections'],
              ['alarms', 'Alarms'],
            ].map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={layers[k]}
                onClick={() => toggleLayer(k)}
                className={`rounded-[2px] border px-2 py-1 font-mono text-[11px] ${
                  layers[k]
                    ? 'border-[var(--accent)]/60 bg-[var(--panel-2)] text-[var(--text)]'
                    : 'border-[var(--line)] bg-[var(--bg)] text-[var(--muted)]'
                }`}
              >
                {label}: {layers[k] ? 'ON' : 'OFF'}
              </button>
            ))}
          </div>

          {/* Action tools */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFollow((f) => !f)}
              aria-pressed={follow}
              className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-1 font-mono text-[11px] ${
                follow
                  ? 'border-[var(--accent)] bg-[var(--panel-2)] text-[var(--accent)]'
                  : 'border-[var(--line)] bg-[var(--bg)] text-[var(--muted)]'
              }`}
            >
              <Crosshair className="h-3 w-3" strokeWidth={1.5} />
              <span>Follow</span>
            </button>

            {mode === 'local' && (
              <button
                type="button"
                onClick={() => localRef.current?.resetView()}
                className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2 py-1 font-mono text-[11px] text-[var(--text)] hover:border-[var(--accent)]"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                <span>Reset view</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleSetHome}
              disabled={!activePose}
              className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2 py-1 font-mono text-[11px] text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40"
            >
              <Flag className="h-3 w-3" strokeWidth={1.5} />
              <span>Set home</span>
            </button>

            <button
              type="button"
              onClick={handleClearTrail}
              className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2 py-1 font-mono text-[11px] text-[var(--text)] hover:border-[var(--danger)]"
            >
              <Trash2 className="h-3 w-3" strokeWidth={1.5} />
              <span>Clear trail</span>
            </button>

            <button
              type="button"
              onClick={handleExportGeoJson}
              className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2 py-1 font-mono text-[11px] text-[var(--text)] hover:border-[var(--accent)]"
            >
              <Download className="h-3 w-3" strokeWidth={1.5} />
              <span>GeoJSON</span>
            </button>

            {mode === 'local' && (
              <button
                type="button"
                onClick={handleExportPng}
                className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2 py-1 font-mono text-[11px] text-[var(--text)] hover:border-[var(--accent)]"
              >
                <Download className="h-3 w-3" strokeWidth={1.5} />
                <span>PNG</span>
              </button>
            )}
          </div>
        </div>
        {poseError && (
          <p role="alert" className="mt-2 font-mono text-xs text-[var(--danger)]">
            {poseError}
          </p>
        )}
      </Panel>

      {/* Main 12-column asymmetric layout: 8 cols map / 4 cols telemetry side panel */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="lg:col-span-8">
          {mode === 'geo' ? (
            <GeoMapView
              pose={pose}
              lastKnown={lastKnown}
              trail={trail}
              home={home}
              layers={layers}
              follow={follow}
              focusPoint={focusPoint}
            />
          ) : (
            <LocalGridView
              ref={localRef}
              pose={pose}
              lastKnown={lastKnown}
              trail={trail}
              home={home}
              obstacles={obstacles}
              detections={detections.data}
              alarms={alarms}
              layers={layers}
              follow={follow}
              focusPoint={focusPoint}
            />
          )}
        </div>

        <div className="space-y-3 lg:col-span-4">
          <Panel
            title="Pose & Fix Telemetry"
            alert={!hasFix && gpsStatusLabel === 'GPS Offline'}
            meta={<StatusTag status={gpsStatusTone} label={gpsStatusLabel} />}
          >
            <div className="space-y-2.5">
              {!hasFix && (
                <div className="border border-[var(--line)] border-l-2 border-l-[var(--warn)] bg-[var(--panel-2)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--muted)]">
                  {gpsStatusLabel === 'Acquiring Satellites'
                    ? 'NEO-6M is online and searching for satellites (move outdoors for a fix). Invalid (0, 0) coordinates are filtered.'
                    : 'GPS Offline — no live NEO-6M telemetry received yet.'}
                </div>
              )}

              <div className={`grid grid-cols-2 gap-2 ${!hasFix ? 'opacity-65' : ''}`}>
                <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
                  <Readout
                    label="Latitude"
                    size="sm"
                    value={activePose?.lat != null ? activePose.lat.toFixed(6) : '--'}
                    unit="°"
                  />
                </div>
                <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
                  <Readout
                    label="Longitude"
                    size="sm"
                    value={activePose?.lon != null ? activePose.lon.toFixed(6) : '--'}
                    unit="°"
                  />
                </div>
                <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
                  <Readout
                    label="Heading"
                    size="sm"
                    value={activePose?.heading != null ? activePose.heading.toFixed(1) : '--'}
                    unit="°"
                  />
                </div>
                <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
                  <Readout
                    label="Speed"
                    size="sm"
                    value={activePose?.speed != null ? activePose.speed.toFixed(2) : '--'}
                    unit="m/s"
                  />
                </div>
                <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
                  <Readout
                    label="GPS fix state"
                    size="sm"
                    value={gpsStatusLabel}
                    tone={hasFix ? 'ok' : (gpsStatusLabel === 'Acquiring Satellites' ? 'warn' : 'danger')}
                  />
                </div>
                <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
                  <Readout
                    label="Altitude"
                    size="sm"
                    value={activePose?.alt != null ? activePose.alt.toFixed(1) : '--'}
                    unit="m"
                  />
                </div>
                <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
                  <Readout
                    label="Satellites"
                    size="sm"
                    value={activePose?.sats != null ? activePose.sats : '--'}
                  />
                </div>
                <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
                  <Readout
                    label="HDOP"
                    size="sm"
                    value={activePose?.hdop != null ? activePose.hdop.toFixed(2) : '--'}
                  />
                </div>
                <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
                  <Readout
                    label="Dist from home"
                    size="sm"
                    value={distFromHome != null ? distFromHome.toFixed(1) : '--'}
                    unit="m"
                  />
                </div>
                <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
                  <Readout
                    label="Trail length"
                    size="sm"
                    value={trailLengthM.toFixed(1)}
                    unit="m"
                    sub={`${trail.length} pts`}
                  />
                </div>
                <div className="border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-1.5">
                  <Readout
                    label="Since last fix"
                    size="sm"
                    value={activePose?.timestamp ? formatAge(now - activePose.timestamp) : '--'}
                  />
                </div>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
