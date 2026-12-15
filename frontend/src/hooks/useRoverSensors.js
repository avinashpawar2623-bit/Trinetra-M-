import { RTDB_PATHS } from '../config/constants';
import { normalizeSensors } from '../lib/normalize';
import { usePiApi } from './usePiApi';
import { useRtdbValue } from './useRtdbValue';

/**
 * Live sensor readings with seamless Pi WebSocket <-> RTDB (LoRa) handoff.
 * Prefers Pi WebSocket while live or newer; automatically switches to RTDB
 * as soon as Pi drops and fresher LoRa packets arrive, keeping the last
 * known reading across the transition.
 */
export function useRoverSensors() {
  const { sensors: piSensors, link: piLink } = usePiApi();
  const rtdbSensors = useRtdbValue(RTDB_PATHS.sensors, normalizeSensors);

  const piTs = piSensors.data?.updatedAt ?? 0;
  const rtdbTs = rtdbSensors.data?.updatedAt ?? 0;

  if (piLink === 'live' && piSensors.data) return piSensors;

  if (rtdbSensors.data && (piLink !== 'live' || rtdbTs > piTs)) {
    // Preserve last known fields when a partial LoRa packet omits optional keys
    if (piSensors.data && piTs >= rtdbTs) return piSensors;
    return {
      ...rtdbSensors,
      data: {
        ...(piSensors.data || {}),
        ...Object.fromEntries(
          Object.entries(rtdbSensors.data).filter(([, v]) => v !== null && v !== undefined),
        ),
        updatedAt: rtdbTs || piTs || Date.now(),
      },
    };
  }

  if (piSensors.data) return piSensors;
  if (!piSensors.error) return rtdbSensors;
  return rtdbSensors.loading ? rtdbSensors : piSensors;
}
