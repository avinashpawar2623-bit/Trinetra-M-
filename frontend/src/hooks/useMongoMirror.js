import { useEffect, useRef } from 'react';
import { saveLocalGas, saveLocalTelemetry } from '../services/localMongo';

const MIN_INTERVAL_MS = 2_000;

/**
 * Mirrors live sensor & gas snapshots to local MongoDB (throttled every 2s, or
 * immediately when flame/gas alarm state changes).
 */
export function useMongoMirror(sensors, linkMode) {
  const lastSentAtRef = useRef(0);
  const lastAlarmKeyRef = useRef('');

  useEffect(() => {
    if (!sensors) return;
    const alarmKey = `${sensors.flame === true}-${sensors.mq2 === true}-${sensors.mq5 === true}-${sensors.mq6 === true}-${sensors.mq7 === true}-${sensors.mq9 === true}-${sensors.mq135 === true}`;
    const now = Date.now();
    const alarmChanged = alarmKey !== lastAlarmKeyRef.current;

    if (!alarmChanged && now - lastSentAtRef.current < MIN_INTERVAL_MS) return;

    lastSentAtRef.current = now;
    lastAlarmKeyRef.current = alarmKey;
    saveLocalTelemetry(sensors, linkMode);

    if (
      sensors.mq2V != null ||
      sensors.mq6V != null ||
      sensors.mq7V != null ||
      sensors.mq135V != null ||
      sensors.gasAlert != null
    ) {
      saveLocalGas({
        cycle_id: sensors.cycleId ?? null,
        source: linkMode === 'LORA' ? 'lora' : 'wifi',
        timestamp: sensors.updatedAt || now,
        rssi: sensors.loraRssi ?? null,
        snr: sensors.loraSnr ?? null,
        mq2_v: sensors.mq2V ?? null,
        mq6_v: sensors.mq6V ?? null,
        mq7_v: sensors.mq7V ?? null,
        mq135_v: sensors.mq135V ?? null,
        gas_alert: sensors.gasAlert ?? false,
        mq2: sensors.mq2 ?? null,
        mq6: sensors.mq6 ?? null,
        mq5: sensors.mq5 ?? null,
        mq9: sensors.mq9 ?? null,
      });
    }
  }, [sensors, linkMode]);
}
