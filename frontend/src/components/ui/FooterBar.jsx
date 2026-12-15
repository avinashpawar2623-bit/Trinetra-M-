import { APP_VERSION, USE_MOCK_DATA } from '../../config/constants';

/**
 * Engineered monospace footer line: build version, Firebase connection state, ping, and key hints.
 */
export default function FooterBar({ firebaseState, pingMs }) {
  const fbColor =
    firebaseState === 'connected'
      ? 'var(--ok)'
      : firebaseState === 'unconfigured'
        ? 'var(--warn)'
        : 'var(--muted)';

  return (
    <footer className="border-t border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 font-mono text-[10px] tabular-nums text-[var(--muted)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>TRINETRA-M v{APP_VERSION}</span>
          <span>
            FB:{' '}
            <span style={{ color: fbColor }}>
              {String(firebaseState || 'unknown').toUpperCase()}
            </span>
          </span>
          <span>
            PING: {pingMs !== null && pingMs !== undefined ? `${pingMs}ms` : '--'}
          </span>
          {USE_MOCK_DATA && <span className="text-[var(--warn)]">MOCK-DATA</span>}
        </div>
        <div className="hidden sm:block">
          SHORTCUTS: [G→D] DASHBOARD · [G→I] IMAGES · [G→M] MAP · [G→E] LOGS
        </div>
      </div>
    </footer>
  );
}
