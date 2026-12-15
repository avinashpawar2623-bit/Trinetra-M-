import { RTDB_PATHS } from '../config/constants';
import { normalizeStatus } from '../lib/normalize';
import { usePiApi } from './usePiApi';
import { useRtdbValue } from './useRtdbValue';

/**
 * Rover connection status with seamless Pi WebSocket <-> RTDB (LoRa) handoff.
 * When the Pi WebSocket is disconnected/stale and RTDB /rover/status is fresher,
 * RTDB drives `connected` and `lastSeen` so LoRa telemetry stays online.
 */
export function useRoverStatus() {
  const { status: piStatus, link: piLink } = usePiApi();
  const rtdbStatus = useRtdbValue(RTDB_PATHS.status, normalizeStatus);

  const piTs = piStatus.data?.lastSeen ?? 0;
  const rtdbTs = rtdbStatus.data?.lastSeen ?? 0;
  const useRtdbPrimary =
    Boolean(rtdbStatus.data) &&
    (piLink !== 'live') &&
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
}
