import { useEffect, useRef, useState } from 'react';
import { NO_ECHO, SPARKLINE_WINDOW_MS } from '../config/constants';

const NUMERIC_METRICS = ['temperature', 'humidity', 'distanceFront', 'distanceRear', 'battery'];

function createEmpty() {
  return {
    temperature: [],
    humidity: [],
    distanceFront: [],
    distanceRear: [],
    battery: [],
    gas: [],
  };
}

/**
 * Maintains a rolling 60-second buffer of sensor samples for inline SVG sparklines
 * plus session min/max stats.
 */
export function useSensorHistory(sensors) {
  const historyRef = useRef(createEmpty());
  const statsRef = useRef({});
  const [snapshot, setSnapshot] = useState(() => ({
    series: createEmpty(),
    stats: {},
  }));

  useEffect(() => {
    if (!sensors) return;
    const now = Date.now();
    const cutoff = now - SPARKLINE_WINDOW_MS;
    let changed = false;

    for (const key of NUMERIC_METRICS) {
      const val = sensors[key];
      if (typeof val !== 'number' || !Number.isFinite(val) || val === NO_ECHO) continue;

      const list = historyRef.current[key];
      const pruned = list.filter((p) => p.t >= cutoff);
      pruned.push({ t: now, v: val });
      historyRef.current[key] = pruned;

      const prevStats = statsRef.current[key];
      statsRef.current[key] = {
        min: prevStats ? Math.min(prevStats.min, val) : val,
        max: prevStats ? Math.max(prevStats.max, val) : val,
      };
      changed = true;
    }

    const hasPct = typeof sensors.mq2Pct === 'number' || typeof sensors.mq6Pct === 'number';
    if (hasPct || (sensors.mq2 !== null && sensors.mq2 !== undefined) || (sensors.mq6 !== null && sensors.mq6 !== undefined)) {
      const gasVal = hasPct
        ? Math.max(sensors.mq2Pct ?? 0, sensors.mq6Pct ?? 0)
        : (sensors.mq2 === true || sensors.mq6 === true ? 100 : 0);
      const list = historyRef.current.gas;
      const pruned = list.filter((p) => p.t >= cutoff);
      pruned.push({ t: now, v: gasVal });
      historyRef.current.gas = pruned;
      changed = true;
    }

    if (changed) {
      setSnapshot({
        series: { ...historyRef.current },
        stats: { ...statsRef.current },
      });
    }
  }, [sensors]);

  return snapshot;
}
