import { useMemo } from 'react';
import { RTDB_PATHS } from '../config/constants';
import { normalizeStatus } from '../lib/normalize';
import { usePiApi } from './usePiApi';
import { useRtdbValue } from './useRtdbValue';
import { useLinkMode } from './useLinkMode';
import { useLoraSerial } from './useLoraSerial';

/**
 * Rover connection status with seamless Pi WebSocket <-> RTDB (LoRa) handoff,
 * plus offline Base-Station LoRa USB Serial when link mode is LORA.
 */
export function useRoverStatus() {
  const { status: piStatus, link: piLink } = usePiApi();
  const rtdbStatus = useRtdbValue(RTDB_PATHS.status, normalizeStatus);
  const linkInfo = useLinkMode();
  const loraSerial = useLoraSerial();

  return useMemo(() => {
    if (linkInfo.mode === 'LORA') {
      return {
        data: {
          connected: loraSerial.connected,
          lastSeen: loraSerial.lastRxAt,
          link: 'LORA',
          rssi: loraSerial.rssi ?? rtdbStatus.data?.rssi ?? null,
          snr: loraSerial.snr ?? rtdbStatus.data?.snr ?? null,
          packetLoss: null,
          spreadingFactor: 7,
          bufferedImages: null,
          captureIntervalS: null,
        },
        loading: false,
        error: null,
      };
    }

    const piTs = piStatus.data?.lastSeen ?? 0;
    const rtdbTs = rtdbStatus.data?.lastSeen ?? 0;
    const useRtdbPrimary =
      Boolean(rtdbStatus.data) &&
      piLink !== 'live' &&
      (!piStatus.data || rtdbTs > piTs || piStatus.data.connected === false);

    if (useRtdbPrimary) {
      return {
        ...rtdbStatus,
        data: {
          ...(piStatus.data || {}),
          ...rtdbStatus.data,
        },
      };
    }

    if (piStatus.data) {
      return {
        ...piStatus,
        data: {
          ...(rtdbStatus.data || {}),
          ...piStatus.data,
          link: rtdbStatus.data?.link ?? piStatus.data.link ?? null,
          roverId: rtdbStatus.data?.roverId ?? null,
          rssi: rtdbStatus.data?.rssi ?? piStatus.data.rssi ?? null,
          snr: rtdbStatus.data?.snr ?? piStatus.data.snr ?? null,
          packetLoss: rtdbStatus.data?.packetLoss ?? piStatus.data.packetLoss ?? null,
          spreadingFactor: rtdbStatus.data?.spreadingFactor ?? piStatus.data.spreadingFactor ?? null,
          bufferedImages: rtdbStatus.data?.bufferedImages ?? piStatus.data.bufferedImages ?? null,
          captureIntervalS: rtdbStatus.data?.captureIntervalS ?? piStatus.data.captureIntervalS ?? null,
        },
      };
    }

    if (rtdbStatus.data || !piStatus.error) return rtdbStatus;
    return rtdbStatus.loading ? rtdbStatus : piStatus;
  }, [piStatus, piLink, rtdbStatus, linkInfo.mode, loraSerial.connected, loraSerial.lastRxAt, loraSerial.rssi, loraSerial.snr]);
}
