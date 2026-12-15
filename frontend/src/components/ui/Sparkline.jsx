/**
 * Compact 60-second inline SVG sparkline with 1px stroke and optional threshold line.
 * samples: Array<{ t: number, v: number }>
 */
export default function Sparkline({
  samples = [],
  width = 112,
  height = 28,
  min,
  max,
  threshold,
  color = 'var(--accent)',
  thresholdColor = 'var(--warn)',
  label = '60s trend',
}) {
  if (!samples || samples.length < 2) {
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="shrink-0 overflow-visible"
        aria-label={`${label}: insufficient data`}
      >
        <line
          x1={0}
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="var(--line)"
          strokeWidth="1"
          strokeDasharray="2 2"
        />
      </svg>
    );
  }

  const values = samples.map((s) => s.v);
  let lo = min !== undefined ? min : Math.min(...values);
  let hi = max !== undefined ? max : Math.max(...values);
  if (threshold !== undefined && threshold !== null) {
    lo = Math.min(lo, threshold);
    hi = Math.max(hi, threshold);
  }
  if (hi - lo < 1e-6) {
    lo -= 1;
    hi += 1;
  }

  const t0 = samples[0].t;
  const t1 = samples[samples.length - 1].t;
  const span = Math.max(1, t1 - t0);
  const pad = 2;
  const innerH = height - pad * 2;

  const toX = (t) => ((t - t0) / span) * width;
  const toY = (v) => pad + innerH - ((v - lo) / (hi - lo)) * innerH;

  const points = samples.map((s) => `${toX(s.t).toFixed(1)},${toY(s.v).toFixed(1)}`).join(' ');
  const last = samples[samples.length - 1];
  const thresholdY =
    threshold !== undefined && threshold !== null ? toY(threshold).toFixed(1) : null;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 overflow-visible"
      aria-label={label}
    >
      {thresholdY !== null && (
        <line
          x1={0}
          y1={thresholdY}
          x2={width}
          y2={thresholdY}
          stroke={thresholdColor}
          strokeWidth="1"
          strokeDasharray="2 2"
          opacity="0.55"
        />
      )}
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.2"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={points}
      />
      <rect
        x={toX(last.t) - 1.5}
        y={toY(last.v) - 1.5}
        width="3"
        height="3"
        fill={color}
      />
    </svg>
  );
}
