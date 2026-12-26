import { useEffect, useMemo, useRef, useState } from 'react';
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

import { isValidGpsCoord } from '../../lib/normalize';

const GOOGLE_MAPS_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
let googleMapsLoaderPromise = null;

function loadGoogleMapsScript(apiKey) {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (googleMapsLoaderPromise) return googleMapsLoaderPromise;
  googleMapsLoaderPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-trinetra-gmaps="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google.maps), { once: true });
      existing.addEventListener('error', () => reject(new Error('Google Maps failed to load')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`;
    script.async = true;
    script.defer = true;
    script.dataset.trinetraGmaps = 'true';
    script.onload = () => (window.google?.maps ? resolve(window.google.maps) : reject(new Error('Google Maps unavailable')));
    script.onerror = () => reject(new Error('Google Maps failed to load'));
    document.head.appendChild(script);
  });
  return googleMapsLoaderPromise;
}

function GoogleMapCanvas({ center, roverPos, hasFix, trail, home, focusPoint, layers, follow, theme }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const roverMarkerRef = useRef(null);
  const homeMarkerRef = useRef(null);
  const focusMarkerRef = useRef(null);
  const polylineRef = useRef(null);
  const circleRef = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    loadGoogleMapsScript(GOOGLE_MAPS_KEY)
      .then((gmaps) => {
        if (!active || !containerRef.current || mapRef.current) return;
        mapRef.current = new gmaps.Map(containerRef.current, {
          center: { lat: center[0], lng: center[1] },
          zoom: 18,
          mapTypeId: 'roadmap',
          streetViewControl: false,
          fullscreenControl: false,
          mapTypeControl: true,
        });
        setReady(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!ready || !mapRef.current || !window.google?.maps) return;
    const gmaps = window.google.maps;
    const map = mapRef.current;
    const accentHex = theme === 'light' ? '#0B749E' : '#4FB3D9';

    if (follow && roverPos && isValidGpsCoord(roverPos.lat, roverPos.lon)) {
      map.panTo({ lat: roverPos.lat, lng: roverPos.lon });
    }

    if (roverPos && isValidGpsCoord(roverPos.lat, roverPos.lon)) {
      const pos = { lat: roverPos.lat, lng: roverPos.lon };
      if (!roverMarkerRef.current) {
        roverMarkerRef.current = new gmaps.Marker({
          position: pos,
          map,
          title: 'TRINETRA-M Rover',
          icon: {
            path: gmaps.SymbolPath.FORWARD_CLOSED_ARROW,
            scale: 5,
            rotation: roverPos.heading ?? 0,
            fillColor: hasFix ? accentHex : '#7B8794',
            fillOpacity: 1,
            strokeColor: theme === 'light' ? '#FFFFFF' : '#0A0C0E',
            strokeWeight: 1.5,
          },
        });
      } else {
        roverMarkerRef.current.setPosition(pos);
        roverMarkerRef.current.setIcon({
          path: gmaps.SymbolPath.FORWARD_CLOSED_ARROW,
          scale: 5,
          rotation: roverPos.heading ?? 0,
          fillColor: hasFix ? accentHex : '#7B8794',
          fillOpacity: 1,
          strokeColor: theme === 'light' ? '#FFFFFF' : '#0A0C0E',
          strokeWeight: 1.5,
        });
      }
    }

    const hdopRadiusM = roverPos?.hdop ? Math.max(2, roverPos.hdop * 5) : null;
    if (roverPos && isValidGpsCoord(roverPos.lat, roverPos.lon) && hdopRadiusM) {
      if (!circleRef.current) {
        circleRef.current = new gmaps.Circle({
          map,
          center: { lat: roverPos.lat, lng: roverPos.lon },
          radius: hdopRadiusM,
          strokeColor: hasFix ? accentHex : '#7B8794',
          strokeOpacity: 0.5,
          strokeWeight: 1,
          fillColor: hasFix ? accentHex : '#7B8794',
          fillOpacity: 0.1,
        });
      } else {
        circleRef.current.setCenter({ lat: roverPos.lat, lng: roverPos.lon });
        circleRef.current.setRadius(hdopRadiusM);
      }
    }

    if (home && isValidGpsCoord(home.lat, home.lon)) {
      if (!homeMarkerRef.current) {
        homeMarkerRef.current = new gmaps.Marker({
          position: { lat: home.lat, lng: home.lon },
          map,
          title: 'Home',
          label: 'H',
        });
      } else {
        homeMarkerRef.current.setPosition({ lat: home.lat, lng: home.lon });
      }
    }

    if (focusPoint && isValidGpsCoord(focusPoint.lat, focusPoint.lon)) {
      if (!focusMarkerRef.current) {
        focusMarkerRef.current = new gmaps.Marker({
          position: { lat: focusPoint.lat, lng: focusPoint.lon },
          map,
          title: 'Capture',
          label: 'C',
        });
      } else {
        focusMarkerRef.current.setPosition({ lat: focusPoint.lat, lng: focusPoint.lon });
      }
    }

    const path = layers.trail
      ? trail.filter((p) => isValidGpsCoord(p.lat, p.lon)).map((p) => ({ lat: p.lat, lng: p.lon }))
      : [];
    if (path.length >= 2) {
      if (!polylineRef.current) {
        polylineRef.current = new gmaps.Polyline({
          map,
          path,
          strokeColor: accentHex,
          strokeOpacity: 0.85,
          strokeWeight: 2,
        });
      } else {
        polylineRef.current.setPath(path);
      }
    } else if (polylineRef.current) {
      polylineRef.current.setPath([]);
    }
  }, [ready, roverPos, hasFix, trail, home, focusPoint, layers.trail, follow, theme]);

  return <div ref={containerRef} className="h-full w-full" />;
}

/**
 * Geographic map view: uses Google Maps when VITE_GOOGLE_MAPS_API_KEY is set,
 * otherwise falls back cleanly to Leaflet / OpenStreetMap (no paid key required).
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
  const [gmapsFailed, setGmapsFailed] = useState(false);

  useEffect(() => {
    if (!GOOGLE_MAPS_KEY) return undefined;
    let active = true;
    loadGoogleMapsScript(GOOGLE_MAPS_KEY).catch(() => {
      if (active) setGmapsFailed(true);
    });
    return () => { active = false; };
  }, []);

  const useGoogleMaps = Boolean(GOOGLE_MAPS_KEY) && !gmapsFailed;

  const tileUrl = theme === 'light' && !import.meta.env.VITE_MAP_TILE_URL
    ? MAP_TILE_URL_LIGHT
    : MAP_TILE_URL;
  const accentHex = theme === 'light' ? '#0B749E' : '#4FB3D9';
  const borderHex = theme === 'light' ? '#FFFFFF' : '#0A0C0E';

  const activePos = useMemo(() => {
    if (focusPoint && isValidGpsCoord(focusPoint.lat, focusPoint.lon)) return [focusPoint.lat, focusPoint.lon];
    if (pose && isValidGpsCoord(pose.lat, pose.lon)) return [pose.lat, pose.lon];
    if (lastKnown && isValidGpsCoord(lastKnown.lat, lastKnown.lon)) return [lastKnown.lat, lastKnown.lon];
    if (home && isValidGpsCoord(home.lat, home.lon)) return [home.lat, home.lon];
    return [19.0760, 72.8777];
  }, [focusPoint, pose, lastKnown, home]);

  const roverPos =
    pose && isValidGpsCoord(pose.lat, pose.lon)
      ? pose
      : (lastKnown && isValidGpsCoord(lastKnown.lat, lastKnown.lon) ? lastKnown : null);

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
      <style>{`
        .tm-osm-dark .leaflet-tile-pane {
          filter: invert(100%) hue-rotate(180deg) brightness(92%) contrast(90%);
        }
      `}</style>
      <span className="crosshair-tick crosshair-tl" aria-hidden="true" />
      <span className="crosshair-tick crosshair-tr" aria-hidden="true" />
      <span className="crosshair-tick crosshair-bl" aria-hidden="true" />
      <span className="crosshair-tick crosshair-br" aria-hidden="true" />

      <div className="pointer-events-none absolute left-2 bottom-2 z-[450] border border-[var(--line)] bg-[var(--panel)]/90 px-2 py-0.5 font-mono text-[10px] text-[var(--muted)]">
        {useGoogleMaps ? 'GOOGLE MAPS' : 'OSM / LEAFLET'}
      </div>

      {!useGoogleMaps && tileFailed && (
        <div className="pointer-events-none absolute right-2 top-2 z-[450] border border-[var(--line)] bg-[var(--panel)] px-2 py-1 font-mono text-[10px] text-[var(--muted)]">
          OFFLINE TILE FALLBACK
        </div>
      )}

      {useGoogleMaps ? (
        <GoogleMapCanvas
          center={activePos}
          roverPos={roverPos}
          hasFix={Boolean(pose?.fix)}
          trail={trail}
          home={home}
          focusPoint={focusPoint}
          layers={layers}
          follow={follow}
          theme={theme}
        />
      ) : (
      <MapContainer
        center={activePos}
        zoom={18}
        className={`h-full w-full ${theme === 'dark' ? 'tm-osm-dark' : ''}`}
        zoomControl={true}
      >
        {!tileFailed && (
          <TileLayer
            key={tileUrl}
            url={tileUrl}
            attribution="&copy; OpenStreetMap contributors"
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

        {home && isValidGpsCoord(home.lat, home.lon) && (
          <Marker position={[home.lat, home.lon]} icon={homeIcon} />
        )}

        {focusPoint && isValidGpsCoord(focusPoint.lat, focusPoint.lon) && (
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
      )}
    </div>
  );
}
