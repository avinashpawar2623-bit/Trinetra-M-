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

    const mqBoolKeys = ['mq2', 'mq5', 'mq6', 'mq7', 'mq9', 'mq135'];
    const mqPctKeys = ['mq2Pct', 'mq5Pct', 'mq6Pct', 'mq7Pct', 'mq9Pct', 'mq135Pct'];
    const pctVals = mqPctKeys.map((k) => sensors[k]).filter((v) => typeof v === 'number');
    const hasBool = mqBoolKeys.some((k) => sensors[k] !== null && sensors[k] !== undefined);
    if (pctVals.length > 0 || hasBool) {
      const gasVal = pctVals.length > 0
        ? Math.max(...pctVals)
        : (mqBoolKeys.some((k) => sensors[k] === true) ? 100 : 0);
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
