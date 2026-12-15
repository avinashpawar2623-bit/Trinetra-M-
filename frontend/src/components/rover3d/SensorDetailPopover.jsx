import { formatAge } from '../../lib/levels';
import { SENSOR_INFO } from './sensorInfo';

const LEVEL_COLOR = {
  normal: 'var(--ok)',
  warning: 'var(--warn)',
  danger: 'var(--danger)',
  unknown: 'var(--muted)',
};

export default function SensorDetailPopover({ selection, sensors, now, onClose }) {
  const { pick, x, y, width, height } = selection;
  const flipX = x > width / 2;
  const flipY = y > height / 2;

  let title;
  let rows;
  let description = null;
  let level = 'unknown';

  if (pick.type === 'sensor') {
    const info = SENSOR_INFO[pick.key];
    if (!info) return null;
    const reading = info.read(sensors || {});
    title = info.name;
    description = info.description;
    level = reading.level;
    rows = [
      ['Reading', reading.value],
      ['Threshold', info.threshold],
    ];
  } else {
    title = `Detection: ${pick.label}`;
    level = pick.label === 'person' ? 'danger' : 'warning';
    rows = [
      ['Confidence', `${Math.round(pick.confidence * 100)}%`],
      ['Bearing', `${pick.bearingDeg > 0 ? '+' : ''}${pick.bearingDeg}° from heading`],
      ['Seen', formatAge(now - pick.timestamp)],
    ];
    description = 'Bearing from camera frame; range from front ultrasonic sensor.';
  }

  return (
    <div
      role="dialog"
      aria-label={title}
      className="absolute z-20 w-64 max-w-[calc(100%-1rem)] rounded-[2px] border border-[var(--line)] bg-[var(--panel)] p-3 text-xs text-[var(--text)]"
      style={{
        left: x,
        top: y,
        transform: `translate(${flipX ? 'calc(-100% - 10px)' : '10px'}, ${flipY ? 'calc(-100% - 10px)' : '10px'})`,
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
    >
      <div className="mb-2 flex items-start justify-between gap-2 border-b border-[var(--line)] pb-1">
        <h3 className="font-mono text-xs font-semibold text-[var(--text)]">{title}</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-1 -mt-1 rounded-[2px] px-1.5 font-mono text-[var(--muted)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]"
        >
          ×
        </button>
      </div>
      <dl className="space-y-1">
        {rows.map(([k, v], i) => (
          <div key={k} className="flex justify-between gap-3">
            <dt className="text-[var(--muted)]">{k}</dt>
            <dd
              className="text-right font-mono tabular-nums"
              style={i === 0 ? { color: LEVEL_COLOR[level] || LEVEL_COLOR.unknown, fontWeight: 600 } : undefined}
            >
              {v}
            </dd>
          </div>
        ))}
      </dl>
      {description && <p className="mt-2 text-[11px] leading-snug text-[var(--muted)]">{description}</p>}
    </div>
  );
}
