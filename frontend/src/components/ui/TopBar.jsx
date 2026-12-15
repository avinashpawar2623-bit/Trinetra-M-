import { Moon, Settings, Sun } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import StatusTag from './StatusTag';
import LogoutButton from '../auth/LogoutButton';

function formatUtcClock(ms) {
  const d = new Date(ms);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss} UTC`;
}

function formatPacketAge(lastSeen, now) {
  if (!lastSeen) return '--';
  const sec = Math.max(0, (now - lastSeen) / 1000);
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const m = Math.floor(sec / 60);
  return `${m}m ${Math.floor(sec % 60)}s`;
}

/**
 * Slim mission-control top status bar:
 * Rover ID, Link mode toggle (WIFI/LORA), Last packet age, UTC clock, Battery, Role & Actions.
 */
export default function TopBar({
  roverId,
  online,
  linkMode,
  linkOverride,
  onToggleLinkMode,
  lastSeen,
  now,
  battery,
  role,
  userEmail,
  onOpenSettings,
}) {
  const { theme, toggleTheme } = useTheme();
  const batText = battery !== null && battery !== undefined ? `${Math.round(battery)}%` : '--%';
  const batColor =
    battery === null || battery === undefined
      ? 'var(--muted)'
      : battery <= 15
        ? 'var(--danger)'
        : battery <= 30
          ? 'var(--warn)'
          : 'var(--ok)';

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[var(--panel)] px-3 py-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        {/* Left telemetry group */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <div className="flex items-center gap-2">
            <StatusTag
              status={online ? 'nominal' : 'offline'}
              label={roverId || 'TRINETRA-M1'}
            />
          </div>

          <span className="hidden h-3 w-px bg-[var(--line)] sm:inline-block" aria-hidden="true" />

          {/* Link mode toggle: WIFI | LORA */}
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] uppercase tracking-[0.08em] text-[var(--muted)]">Link</span>
            <div
              role="group"
              aria-label="Telemetry link mode"
              className="inline-flex rounded-[2px] border border-[var(--line)] bg-[var(--bg)] p-0.5"
            >
              {['WIFI', 'LORA'].map((m) => {
                const active = linkMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onToggleLinkMode(m)}
                    aria-pressed={active}
                    className={`rounded-[1px] px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-[0.06em] ${
                      active
                        ? 'bg-[var(--panel-2)] text-[var(--accent)] border border-[var(--accent)]/50'
                        : 'border border-transparent text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
            {linkOverride && (
              <button
                type="button"
                onClick={() => onToggleLinkMode('AUTO')}
                title="Click to return to automatic link detection"
                className="font-mono text-[10px] text-[var(--warn)] hover:underline"
              >
                OVR
              </button>
            )}
          </div>

          <span className="hidden h-3 w-px bg-[var(--line)] sm:inline-block" aria-hidden="true" />

          {/* Packet age */}
          <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
            <span className="text-[10px] uppercase tracking-[0.08em] text-[var(--muted)]">Pkt</span>
            <span className={online ? 'text-[var(--text)]' : 'text-[var(--muted)]'}>
              {formatPacketAge(lastSeen, now)}
            </span>
          </div>

          <span className="hidden h-3 w-px bg-[var(--line)] md:inline-block" aria-hidden="true" />

          {/* Battery */}
          <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
            <span className="text-[10px] uppercase tracking-[0.08em] text-[var(--muted)]">Bat</span>
            <span style={{ color: batColor }}>{batText}</span>
          </div>
        </div>

        {/* Right group: UTC clock, role, settings, logout */}
        <div className="flex items-center gap-2.5">
          <time
            className="hidden font-mono text-[11px] tabular-nums text-[var(--muted)] sm:inline"
            dateTime={new Date(now).toISOString()}
          >
            {formatUtcClock(now)}
          </time>

          {role && (
            <span className="border border-[var(--line)] bg-[var(--panel-2)] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--muted)]">
              {role}
            </span>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2 py-1 font-mono text-[11px] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
          >
            {theme === 'dark' ? (
              <Sun className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <Moon className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            )}
            <span className="hidden lg:inline">{theme === 'dark' ? 'LIGHT' : 'DARK'}</span>
          </button>

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Open keybinding settings"
              title="Keybinding settings"
              className="hidden items-center gap-1 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2 py-1 text-[11px] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)] md:inline-flex"
            >
              <Settings className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span className="hidden lg:inline">Keys</span>
            </button>
          )}

          <LogoutButton email={userEmail} />
        </div>
      </div>
    </header>
  );
}
