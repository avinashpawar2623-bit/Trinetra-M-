import { useMemo } from 'react';
import { RTDB_PATHS } from '../config/constants';
import { normalizeSensors } from '../lib/normalize';
import { usePiApi } from './usePiApi';
import { useRtdbValue } from './useRtdbValue';
import { useLinkMode } from './useLinkMode';
import { useLoraSerial } from './useLoraSerial';

/**
 * Live sensor readings with seamless Pi WebSocket <-> RTDB (LoRa) handoff,
 * plus offline Base-Station LoRa USB Serial when link mode is LORA.
 */
export function useRoverSensors() {
  const { sensors: piSensors, link: piLink } = usePiApi();
  const rtdbSensors = useRtdbValue(RTDB_PATHS.sensors, normalizeSensors);
  const linkInfo = useLinkMode();
  const loraSerial = useLoraSerial();

  return useMemo(() => {
    if (linkInfo.mode === 'LORA') {
      return {
        data: loraSerial.sensors ?? rtdbSensors.data ?? null,
        loading: false,
        error: null,
      };
    }

    const piTs = piSensors.data?.updatedAt ?? 0;
    const rtdbTs = rtdbSensors.data?.updatedAt ?? 0;

    if (piLink === 'live' && piSensors.data) return piSensors;

    if (rtdbSensors.data && (piLink !== 'live' || rtdbTs > piTs)) {
      if (piSensors.data && piTs >= rtdbTs) return piSensors;
      return {
        ...rtdbSensors,
        data: {
          ...(piSensors.data || {}),
          ...Object.fromEntries(
            Object.entries(rtdbSensors.data).filter(([, v]) => v !== null && v !== undefined),
          ),
          updatedAt: rtdbTs || piTs || 0,
        },
      };
    }

    if (piSensors.data) return piSensors;
    if (!piSensors.error) return rtdbSensors;
    return rtdbSensors.loading ? rtdbSensors : piSensors;
  }, [piSensors, piLink, rtdbSensors, linkInfo.mode, loraSerial.sensors]);
}
