import { useEffect, useMemo, useState } from 'react';
import { Circle, MapContainer, Marker, Polyline, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MAP_TILE_URL, MAP_TILE_URL_LIGHT } from '../../config/constants';
import { useTheme } from '../../hooks/useTheme';

function createRoverIcon(heading, hasFix, theme) {
  const angle = heading ?? 0;
  const fill = hasFix ? (theme === 'light' ? '#0B749E' : '#4FB3D9') : '#7B8794';
  const stroke = theme === 'light' ? '#FFFFFF' : '#0A0C0E';
  const html = `
    <div style="width:24px;height:24px;display:flex;align-items:center;justify-content:center;transform:rotate(${angle}deg);">
      <svg width="22" height="22" viewBox="0 0 24 24">
        <polygon points="12,2 20,20 12,16 4,20" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>
      </svg>
    </div>`;
  return L.divIcon({
    html,
    className: '',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

function createPinIcon(color, label, borderColor) {
  return L.divIcon({
    html: `<div style="display:flex;align-items:center;gap:4px;font-family:monospace;font-size:10px;color:${color};white-space:nowrap;font-weight:600;">
      <span style="display:inline-block;width:8px;height:8px;background:${color};border:1px solid ${borderColor};"></span>
      <span>${label}</span>
    </div>`,
    className: '',
    iconSize: [60, 14],
    iconAnchor: [4, 7],
  });
}

function MapFollower({ center, follow }) {
  const map = useMap();
  useEffect(() => {
    if (follow && center) {
      map.setView(center, map.getZoom(), { animate: false });
    }
  }, [center, follow, map]);
  return null;
}

/**
 * Leaflet geographic map with dark tile layer + flat-background offline fallback,
 * age-faded trail polyline segments, HDOP accuracy circle, and rotated rover arrow.
 */
export default function GeoMapView({
  pose,
  lastKnown,
  trail,
  home,
  layers,
  follow,
  focusPoint,
}) {
  const { theme } = useTheme();
  const [tileFailed, setTileFailed] = useState(false);

  const tileUrl = theme === 'light' && !import.meta.env.VITE_MAP_TILE_URL
    ? MAP_TILE_URL_LIGHT
    : MAP_TILE_URL;
  const accentHex = theme === 'light' ? '#0B749E' : '#4FB3D9';
  const borderHex = theme === 'light' ? '#FFFFFF' : '#0A0C0E';

  const activePos = useMemo(() => {
    if (focusPoint) return [focusPoint.lat, focusPoint.lon];
    if (pose?.lat !== null && pose?.lat !== undefined && pose?.lon !== null && pose?.lon !== undefined) {
      return [pose.lat, pose.lon];
    }
    if (lastKnown) return [lastKnown.lat, lastKnown.lon];
    if (home) return [home.lat, home.lon];
    return [19.0760, 72.8777];
  }, [focusPoint, pose, lastKnown, home]);

  const roverPos =
    pose?.lat !== null && pose?.lat !== undefined && pose?.lon !== null && pose?.lon !== undefined
      ? pose
      : lastKnown;

  // Group trail into 4 age buckets for crisp age-fading opacity
  const trailSegments = useMemo(() => {
    if (!layers.trail || trail.length < 2) return [];
    const buckets = 4;
    const chunk = Math.max(1, Math.floor(trail.length / buckets));
    const segments = [];
    for (let b = 0; b < buckets; b += 1) {
      const start = b * chunk;
      const end = b === buckets - 1 ? trail.length : Math.min(trail.length, (b + 1) * chunk + 1);
      const slice = trail.slice(start, end);
      if (slice.length >= 2) {
        segments.push({
          positions: slice.map((p) => [p.lat, p.lon]),
          opacity: 0.22 + (b / (buckets - 1)) * 0.68,
        });
      }
    }
    return segments;
  }, [trail, layers.trail]);

  const roverIcon = useMemo(
    () => createRoverIcon(roverPos?.heading ?? 0, Boolean(pose?.fix), theme),
    [roverPos?.heading, pose?.fix, theme],
  );
  const homeIcon = useMemo(() => createPinIcon(theme === 'light' ? '#177B4A' : '#3FBF7F', 'HOME', borderHex), [theme, borderHex]);
  const focusIcon = useMemo(() => createPinIcon(theme === 'light' ? '#A36100' : '#E0A030', 'CAPTURE', borderHex), [theme, borderHex]);

  // Approximate HDOP -> horizontal uncertainty radius in metres (HDOP * 5m)
  const hdopRadiusM = roverPos?.hdop ? Math.max(2, roverPos.hdop * 5) : null;

  return (
    <div className="crosshair-frame relative h-[440px] w-full overflow-hidden rounded-[2px] border border-[var(--line)] bg-[var(--bg)] sm:h-[520px]">
      <span className="crosshair-tick crosshair-tl" aria-hidden="true" />
      <span className="crosshair-tick crosshair-tr" aria-hidden="true" />
      <span className="crosshair-tick crosshair-bl" aria-hidden="true" />
      <span className="crosshair-tick crosshair-br" aria-hidden="true" />

      {tileFailed && (
        <div className="pointer-events-none absolute right-2 top-2 z-[450] border border-[var(--line)] bg-[var(--panel)] px-2 py-1 font-mono text-[10px] text-[var(--muted)]">
          OFFLINE TILE FALLBACK
        </div>
      )}

      <MapContainer
        center={activePos}
        zoom={18}
        className="h-full w-full"
        zoomControl={true}
      >
        {!tileFailed && (
          <TileLayer
            key={tileUrl}
            url={tileUrl}
            attribution="&copy; OpenStreetMap &copy; CARTO"
            eventHandlers={{
              tileerror: () => setTileFailed(true),
            }}
          />
        )}

        <MapFollower center={roverPos ? [roverPos.lat, roverPos.lon] : null} follow={follow} />

        {trailSegments.map((seg, i) => (
          <Polyline
            key={i}
            positions={seg.positions}
            pathOptions={{ color: accentHex, weight: 2, opacity: seg.opacity }}
          />
        ))}

        {home && (
          <Marker position={[home.lat, home.lon]} icon={homeIcon} />
        )}

        {focusPoint && (
          <Marker position={[focusPoint.lat, focusPoint.lon]} icon={focusIcon} />
        )}

        {roverPos && hdopRadiusM && (
          <Circle
            center={[roverPos.lat, roverPos.lon]}
            radius={hdopRadiusM}
            pathOptions={{
              color: pose?.fix ? accentHex : '#7B8794',
              weight: 1,
              opacity: 0.45,
              fillOpacity: 0.08,
            }}
          />
        )}

        {roverPos && (
          <Marker position={[roverPos.lat, roverPos.lon]} icon={roverIcon} />
        )}
      </MapContainer>
    </div>
  );
}
