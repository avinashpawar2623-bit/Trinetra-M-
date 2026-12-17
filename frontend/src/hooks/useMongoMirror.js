import { useEffect, useRef } from 'react';
import { saveLocalTelemetry } from '../services/localMongo';

const MIN_INTERVAL_MS = 2_000;

/**
 * Mirrors live sensor snapshots to local MongoDB (throttled every 2s, or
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
  }, [sensors, linkMode]);
}
