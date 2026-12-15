/**
 * Localisation & Pose service:
 * Subscribes to /rover/pose and /rover/history ONLY while mounted.
 * Provides WGS84 <-> local ENU metre projection, trail decimation, GeoJSON export,
 * and a simulated rover path behind VITE_USE_MOCK_DATA=true.
 */
import { limitToLast, onValue, orderByChild, query, ref } from 'firebase/database';
import { MAP_TRAIL_MAX_POINTS, RTDB_PATHS, USE_MOCK_DATA } from '../config/constants';
import { rtdb, firebaseConfigError } from '../lib/firebase';
import { normalizePose } from '../lib/normalize';

const EARTH_R_M = 6_371_000;

export function haversineMeters(lat1, lon1, lat2, lon2) {
  if ([lat1, lon1, lat2, lon2].some((v) => typeof v !== 'number' || !Number.isFinite(v))) {
    return 0;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_R_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Equirectangular local ENU projection in metres relative to `home`.
 * +x = East, +y = North.
 */
export function latLonToLocalMeters(lat, lon, homeLat, homeLon) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const x = toRad(lon - homeLon) * Math.cos(toRad(homeLat)) * EARTH_R_M;
  const y = toRad(lat - homeLat) * EARTH_R_M;
  return { x, y };
}

export function totalTrailMeters(points) {
  if (!points || points.length < 2) return 0;
  let sum = 0;
  for (let i = 1; i < points.length; i += 1) {
    sum += haversineMeters(points[i - 1].lat, points[i - 1].lon, points[i].lat, points[i].lon);
  }
  return sum;
}

/**
 * Cap trail length at `maxPoints`, keeping the newest tail at full resolution
 * and decimating older points uniformly.
 */
export function decimateTrail(points, maxPoints = MAP_TRAIL_MAX_POINTS) {
  if (!points || points.length <= maxPoints) return points || [];
  const tailKeep = Math.floor(maxPoints * 0.4);
  const headBudget = maxPoints - tailKeep;
  const head = points.slice(0, points.length - tailKeep);
  const tail = points.slice(points.length - tailKeep);

  const step = Math.max(1, head.length / headBudget);
  const sampled = [];
  for (let i = 0; i < head.length; i += step) {
    sampled.push(head[Math.floor(i)]);
  }
  return [...sampled, ...tail];
}

export function trailToGeoJson(points, pose, home) {
  const features = [];
  if (points.length >= 2) {
    features.push({
      type: 'Feature',
      properties: { kind: 'trail', pointCount: points.length },
      geometry: {
        type: 'LineString',
        coordinates: points.map((p) => [p.lon, p.lat]),
      },
    });
  }
  if (home) {
    features.push({
      type: 'Feature',
      properties: { kind: 'home' },
      geometry: { type: 'Point', coordinates: [home.lon, home.lat] },
    });
  }
  if (pose && pose.lat !== null && pose.lon !== null) {
    features.push({
      type: 'Feature',
      properties: {
        kind: 'rover',
        heading: pose.heading,
        speed: pose.speed,
        fix: pose.fixLabel,
        timestamp: pose.timestamp,
      },
      geometry: { type: 'Point', coordinates: [pose.lon, pose.lat] },
    });
  }
  return {
    type: 'FeatureCollection',
    features,
  };
}

/**
 * Subscribe to live /rover/pose and /rover/history (or mock simulator).
 * Only active while the MapPage component is mounted.
 */
export function subscribePoseAndTrail({ onPose, onHistory, onError }) {
  if (USE_MOCK_DATA) {
    const centerLat = 19.0760;
    const centerLon = 72.8777;
    const now = Date.now();
    let step = 30;

    function pointAt(tIdx) {
      const theta = tIdx * 0.14;
      const rx = 0.00024 * Math.cos(theta);
      const ry = 0.00018 * Math.sin(theta * 2) * 0.6 + 0.00012 * Math.sin(theta);
      const lat = centerLat + ry;
      const lon = centerLon + rx;
      const heading = ((Math.atan2(Math.cos(theta), Math.sin(theta)) * 180) / Math.PI + 360) % 360;
      return {
        lat,
        lon,
        heading: Math.round(heading * 10) / 10,
        speed: 0.42,
        fix: true,
        fixLabel: '3D FIX',
        sats: 11,
        hdop: 1.1,
        timestamp: now - (step - tIdx) * 1200,
      };
    }

    const seed = [];
    for (let i = 0; i <= step; i += 1) seed.push(pointAt(i));
    onHistory(seed);
    onPose(seed[seed.length - 1]);

    const timer = setInterval(() => {
      step += 1;
      const pt = pointAt(step);
      pt.timestamp = Date.now();
      onPose(pt);
    }, 1200);

    return () => clearInterval(timer);
  }

  if (!rtdb) {
    onError?.(firebaseConfigError || 'Realtime Database is not configured');
    return () => {};
  }

  const unsubPose = onValue(
    ref(rtdb, RTDB_PATHS.pose),
    (snapshot) => {
      const raw = snapshot.exists() ? snapshot.val() : null;
      onPose(normalizePose(raw));
    },
    (err) => onError?.(err?.message || 'Failed to subscribe to /rover/pose'),
  );

  const histQuery = query(
    ref(rtdb, RTDB_PATHS.history),
    orderByChild('timestamp'),
    limitToLast(MAP_TRAIL_MAX_POINTS),
  );
  const unsubHistory = onValue(
    histQuery,
    (snapshot) => {
      if (!snapshot.exists()) {
        onHistory([]);
        return;
      }
      const raw = snapshot.val();
      const entries = Object.values(raw || {})
        .map((item) => normalizePose(item))
        .filter((p) => p && p.lat !== null && p.lon !== null)
        .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
      onHistory(decimateTrail(entries, MAP_TRAIL_MAX_POINTS));
    },
    () => {
      // History is optional; ignore errors silently if absent
    },
  );

  return () => {
    unsubPose();
    unsubHistory();
  };
}
