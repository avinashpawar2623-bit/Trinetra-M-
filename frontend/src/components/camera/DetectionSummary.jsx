import { colorForLabel } from '../../lib/detections';

/**
 * Clean monospace detection list below the viewport.
 */
export default function DetectionSummary({ objects, fresh, hasPayload, error }) {
  if (error) return <p className="font-mono text-[11px] text-[var(--danger)]">Detection error: {error}</p>;
  if (!hasPayload) return <p className="font-mono text-[11px] text-[var(--muted)]">Awaiting detector telemetry.</p>;
  if (!fresh) return <p className="font-mono text-[11px] text-[var(--muted)]">Detections stale — waiting for companion.</p>;
  if (!objects.length) return <p className="font-mono text-[11px] text-[var(--muted)]">No objects detected.</p>;

  return (
    <ul className="detection-list" aria-label="Detected objects">
      {objects.map((obj, i) => {
        const color = colorForLabel(obj.label);
        const pct = Math.round(obj.confidence * 100);
        return (
          <li key={`${obj.label}-${i}`} className="detection-list-item">
            <span
              className="detection-dot"
              style={{ backgroundColor: color }}
              aria-hidden="true"
            />
            <span className="detection-class">{obj.label}</span>
            <span className="detection-conf" style={{ color }}>
              {pct}%
            </span>
          </li>
        );
      })}
    </ul>
  );
}
