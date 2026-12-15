import Panel from '../ui/Panel';

/**
 * SensorDebugPanel — shows raw Pi WebSocket payload keys + normalized sensor values.
 * Rendered in development or with ?debug=1.
 */
export default function SensorDebugPanel({ sensors, diagnostics }) {
  const show =
    import.meta.env.DEV ||
    (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('debug') === '1');

  if (!show) return null;

  const raw = diagnostics?.lastRaw;
  const rawKeys = raw ? Object.keys(raw) : [];

  return (
    <Panel
      title="Sensor Payload Inspector"
      meta={import.meta.env.DEV ? 'DEV' : '?debug=1'}
    >
      <div className="space-y-2.5">
        <div>
          <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--muted)]">
            Normalized telemetry
          </p>
          {sensors ? (
            <div className="grid grid-cols-2 gap-1">
              {Object.entries(sensors)
                .filter(([k]) => k !== 'updatedAt')
                .map(([k, v]) => (
                  <div
                    key={k}
                    className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2 py-1 font-mono text-[11px]"
                  >
                    <span className="text-[var(--muted)]">{k}=</span>
                    <span
                      style={{
                        color:
                          v === true
                            ? 'var(--danger)'
                            : v === false
                              ? 'var(--ok)'
                              : 'var(--text)',
                      }}
                    >
                      {v === null || v === undefined ? 'null' : String(v)}
                    </span>
                  </div>
                ))}
            </div>
          ) : (
            <p className="font-mono text-xs text-[var(--muted)]">No sensor data yet.</p>
          )}
        </div>

        {raw ? (
          <div>
            <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--muted)]">
              Raw keys ({rawKeys.length})
            </p>
            <p className="break-all font-mono text-[11px] text-[var(--text)]">
              {rawKeys.join(', ')}
            </p>
          </div>
        ) : (
          <p className="font-mono text-xs text-[var(--muted)]">Waiting for WebSocket message…</p>
        )}
      </div>
    </Panel>
  );
}
