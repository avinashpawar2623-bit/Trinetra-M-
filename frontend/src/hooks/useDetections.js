import { useMemo } from 'react';
import { RTDB_PATHS } from '../config/constants';
import { normalizeDetections } from '../lib/normalize';
import { usePiApi } from './usePiApi';
import { useRtdbValue } from './useRtdbValue';

/**
 * YOLO detection results: prefers Pi WebSocket (/ws) when live or newer,
 * otherwise falls back to Firebase RTDB (/rover/detections).
 */
export function useDetections() {
  const { detections: piDetections, link: piLink } = usePiApi();
  const rtdbDetections = useRtdbValue(RTDB_PATHS.detections, normalizeDetections);

  return useMemo(() => {
    const piTs = piDetections.data?.timestamp ?? 0;
    const rtdbTs = rtdbDetections.data?.timestamp ?? 0;

    if (piLink === 'live' && piDetections.data) return piDetections;
    if (rtdbDetections.data && rtdbTs >= piTs) return rtdbDetections;
    if (piDetections.data) return piDetections;
    if (!piDetections.error) return rtdbDetections;
    return rtdbDetections.loading ? rtdbDetections : piDetections;
  }, [piDetections, piLink, rtdbDetections]);
}
