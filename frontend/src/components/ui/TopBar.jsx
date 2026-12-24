import { useEffect, useRef, useState } from 'react';
import { Moon, Plug, Server, Settings, Sun } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import { usePiConnection } from '../../hooks/usePiConnection';
import { useLoraSerial } from '../../hooks/useLoraSerial';
import { PI_URL_PRESETS } from '../../lib/piConnection';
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
  const loraSerial = useLoraSerial();
  const {
    baseUrl,
    presetId,
    source,
    rtdbUrl,
    rtdbStatus,
    rtdbError,
    setBaseUrl,
    setAutoMode,
  } = usePiConnection();
  const [urlMenuOpen, setUrlMenuOpen] = useState(false);
  const [customDraft, setCustomDraft] = useState(baseUrl);
  const urlMenuRef = useRef(null);

  useEffect(() => {
    setCustomDraft(baseUrl);
  }, [baseUrl]);

  useEffect(() => {
    if (!urlMenuOpen) return undefined;
    function onOutside(e) {
      if (urlMenuRef.current && !urlMenuRef.current.contains(e.target)) {
        setUrlMenuOpen(false);
      }
    }
    function onEsc(e) {
      if (e.key === 'Escape') setUrlMenuOpen(false);
    }
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [urlMenuOpen]);

  const activePresetLabel =
    presetId === 'public'
      ? (source === 'rtdb' ? 'AUTO' : 'PUBLIC')
      : presetId === 'wifi'
        ? 'LAN'
        : presetId === 'tailscale'
          ? 'TS'
          : 'CUSTOM';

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
                    title={m === 'LORA' ? 'LORA OFFLINE (NodeMCU USB Serial)' : 'WIFI (Pi HTTP/WS)'}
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
            {linkMode === 'LORA' && (
              <button
                type="button"
                onClick={() => (loraSerial.connected ? loraSerial.disconnect() : loraSerial.connect())}
                title={loraSerial.error || (loraSerial.connected ? 'Disconnect NodeMCU USB' : 'Connect NodeMCU USB (115200 baud)')}
                className={`inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                  loraSerial.connected
                    ? 'border-[var(--ok)]/50 bg-[var(--panel-2)] text-[var(--ok)]'
                    : 'border-[var(--line)] bg-[var(--bg)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
                }`}
              >
                <Plug className="h-2.5 w-2.5" strokeWidth={1.5} aria-hidden="true" />
                <span>{loraSerial.connected ? 'USB OK' : 'USB'}</span>
              </button>
            )}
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

          {/* Pi connection URL switcher */}
          <div ref={urlMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setUrlMenuOpen((v) => !v)}
              aria-expanded={urlMenuOpen}
              aria-label="Switch Raspberry Pi backend URL"
              title={`Pi endpoint: ${baseUrl}`}
              className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.06em] ${
                urlMenuOpen
                  ? 'border-[var(--accent)] bg-[var(--panel-2)] text-[var(--accent)]'
                  : 'border-[var(--line)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--accent)]'
              }`}
            >
              <Server className="h-3 w-3 text-[var(--accent)]" strokeWidth={1.5} aria-hidden="true" />
              <span>{activePresetLabel}</span>
            </button>

            {urlMenuOpen && (
              <div className="absolute left-0 top-full z-50 mt-1.5 w-72 rounded-[2px] border border-[var(--line)] bg-[var(--panel)] p-2.5 shadow-xl">
                <p className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
                  Pi Backend URL
                </p>
                <div className="space-y-1">
                  {PI_URL_PRESETS.map((preset) => {
                    const active = presetId === preset.id;
                    const displayUrl = preset.isAuto
                      ? (rtdbUrl || preset.url)
                      : preset.url;
                    const statusBadge = preset.isAuto
                      ? (active
                        ? (rtdbStatus === 'live' ? 'AUTO · RTDB' : 'AUTO')
                        : 'AUTO')
                      : (active ? 'ACTIVE' : preset.shortLabel);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          if (preset.isAuto) {
                            setAutoMode();
                          } else {
                            setBaseUrl(preset.url);
                          }
                          setUrlMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-[2px] border px-2 py-1.5 text-left ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--panel-2)] text-[var(--text)]'
                            : 'border-[var(--line)] bg-[var(--bg)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]'
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block font-mono text-[11px] font-semibold text-[var(--text)]">
                            {preset.label}
                          </span>
                          <span className="block truncate font-mono text-[10px] text-[var(--muted)]">
                            {displayUrl}
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[9px] uppercase text-[var(--accent)]">
                          {statusBadge}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {rtdbError && (
                  <p className="mt-1.5 rounded-[2px] border border-[var(--warn)]/40 bg-[var(--bg)] px-2 py-1 font-mono text-[10px] text-[var(--warn)]">
                    RTDB: {rtdbError}
                  </p>
                )}
                <form
                  className="mt-2 space-y-1.5 border-t border-[var(--line)] pt-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (customDraft.trim()) {
                      setBaseUrl(customDraft);
                      setUrlMenuOpen(false);
                    }
                  }}
                >
                  <label className="block font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--muted)]">
                    Custom URL
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={customDraft}
                      onChange={(e) => setCustomDraft(e.target.value)}
                      placeholder="http://192.168.1.50:8000"
                      className="min-w-0 flex-1 rounded-[2px] border border-[var(--line)] bg-[var(--bg)] px-2 py-1 font-mono text-[11px] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-[2px] border border-[var(--accent)] bg-[var(--panel-2)] px-2 py-1 font-mono text-[10px] font-semibold uppercase text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--bg)]"
                    >
                      Save
                    </button>
                  </div>
                </form>
              </div>
            )}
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
