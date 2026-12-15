import { CAMERA_PRESETS } from '../../lib/three/interaction/cameraRig';
import { QUALITY_OPTIONS } from '../../lib/three/quality';

const btn =
  'rounded-[2px] border border-[var(--line)] bg-[var(--panel)] px-2 py-1 font-mono text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)]';

/** Camera presets, auto-rotate, quality, and screenshot controls over the 3D view. */
export default function Rover3DToolbar({
  preset,
  onPreset,
  autoRotate,
  autoRotateAvailable,
  onToggleAutoRotate,
  quality,
  resolvedQuality,
  onQuality,
  onScreenshot,
}) {
  return (
    <div className="absolute inset-x-2 top-2 z-10 flex flex-wrap items-start justify-between gap-1.5">
      <div
        role="group"
        aria-label="Camera preset"
        className="inline-flex rounded-[2px] border border-[var(--line)] bg-[var(--panel)] p-0.5"
      >
        {Object.entries(CAMERA_PRESETS).map(([id, p]) => (
          <button
            key={id}
            type="button"
            aria-pressed={preset === id}
            onClick={() => onPreset(id)}
            className={`rounded-[1px] px-2 py-0.5 font-mono text-[11px] font-medium ${
              preset === id
                ? 'bg-[var(--panel-2)] text-[var(--accent)] border border-[var(--accent)]/50'
                : 'border border-transparent text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap justify-end gap-1.5">
        {autoRotateAvailable && preset === 'orbit' && (
          <button type="button" className={btn} aria-pressed={autoRotate} onClick={onToggleAutoRotate}>
            {autoRotate ? 'Stop' : 'Rotate'}
            <span className="hidden sm:inline">{autoRotate ? ' rotate' : ''}</span>
          </button>
        )}
        <label className={`${btn} flex items-center gap-1`}>
          <span className="hidden text-[var(--muted)] sm:inline">Quality</span>
          <select
            value={quality}
            onChange={(e) => onQuality(e.target.value)}
            className="bg-transparent font-mono text-[var(--text)] outline-none [&>option]:bg-[var(--panel)]"
            aria-label="Rendering quality"
          >
            {QUALITY_OPTIONS.map((q) => (
              <option key={q} value={q}>
                {q === 'auto' ? `Auto (${resolvedQuality})` : q[0].toUpperCase() + q.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className={btn} onClick={() => onPreset('orbit')} aria-label="Reset view">
          Reset<span className="hidden sm:inline"> view</span>
        </button>
        <button type="button" className={btn} onClick={onScreenshot} aria-label="Screenshot">
          <span className="sm:hidden">PNG</span>
          <span className="hidden sm:inline">Screenshot</span>
        </button>
      </div>
    </div>
  );
}
