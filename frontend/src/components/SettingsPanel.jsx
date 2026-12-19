/**
 * SettingsPanel — Side drawer for PC keyboard remapping and console info.
 */
import { useState, useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useKeybindings, ACTION_LABELS, DEFAULT_BINDINGS, formatKey } from '../hooks/useKeybindings';
import { usePiConnection } from '../hooks/usePiConnection';
import { PI_URL_PRESETS } from '../lib/piConnection';
import { APP_VERSION } from '../config/constants';

const isMobile = typeof navigator !== 'undefined' && /Mobi|Android/i.test(navigator.userAgent);

const REMAP_ACTIONS = [
  'driveForward', 'driveBack', 'driveLeft', 'driveRight', 'eStop',
  'baseCW', 'baseCCW',
  'shoulderUp', 'shoulderDown',
  'elbowUp', 'elbowDown',
  'wristUp', 'wristDown',
  'gripperOpen', 'gripperClose',
  'pumpToggle',
];

export default function SettingsPanel({ open = false, onClose }) {
  const [tab, setTab] = useState('keys');
  const [listeningFor, setListeningFor] = useState(null);
  const { bindings, setBinding } = useKeybindings();
  const {
    baseUrl,
    wsUrl,
    streamUrl,
    presetId,
    source,
    firestoreUrl,
    firestoreUpdatedAt,
    firestoreStatus,
    firestoreError,
    setBaseUrl,
    setAutoMode,
  } = usePiConnection();
  const [customDraft, setCustomDraft] = useState(baseUrl);
  const drawerRef = useRef(null);

  useEffect(() => {
    setCustomDraft(baseUrl);
  }, [baseUrl]);

  useEffect(() => {
    if (!listeningFor) return;
    function onKeyDown(e) {
      e.preventDefault();
      if (e.code === 'Escape') { setListeningFor(null); return; }
      setBinding(listeningFor, e.code);
      setListeningFor(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [listeningFor, setBinding]);

  useEffect(() => {
    if (!open) return;
    function onClick(e) {
      if (drawerRef.current && !drawerRef.current.contains(e.target)) onClose?.();
    }
    function onKey(e) {
      if (e.key === 'Escape' && !listeningFor) onClose?.();
    }
    document.addEventListener('mousedown', onClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, listeningFor]);

  function resetAll() {
    Object.entries(DEFAULT_BINDINGS).forEach(([action, code]) => setBinding(action, code));
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label="Keybinding Settings"
        className="flex h-full w-80 max-w-full flex-col border-l border-[var(--line)] bg-[var(--panel)]"
      >
        <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--panel-2)] px-3 py-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text)]">
            Console Settings
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-[2px] p-1 text-[var(--muted)] hover:bg-[var(--panel)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="flex border-b border-[var(--line)] bg-[var(--panel)]">
          {[
            { id: 'keys', label: 'Keybindings' },
            { id: 'connection', label: 'Connection' },
            { id: 'about', label: 'System Info' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex-1 border-b-2 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] ${
                tab === item.id
                  ? 'border-b-[var(--accent)] text-[var(--accent)]'
                  : 'border-b-transparent text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {tab === 'keys' && (
            isMobile ? (
              <p className="font-mono text-xs text-[var(--muted)]">
                Keyboard remapping is available on desktop only. Use the on-screen touch controls on mobile.
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-[11px] text-[var(--muted)]">
                  Select <strong className="text-[var(--text)]">Remap</strong> then press any key. Press Esc to cancel.
                </p>
                <div className="space-y-1">
                  {REMAP_ACTIONS.map((action) => {
                    const isListening = listeningFor === action;
                    return (
                      <div
                        key={action}
                        className={`flex items-center gap-2 rounded-[2px] border px-2 py-1 ${
                          isListening
                            ? 'border-[var(--accent)] bg-[var(--panel-2)]'
                            : 'border-[var(--line)] bg-[var(--bg)]'
                        }`}
                      >
                        <span className="flex-1 text-xs text-[var(--text)]">
                          {ACTION_LABELS[action] ?? action}
                        </span>
                        <span className="min-w-[36px] border border-[var(--line)] bg-[var(--panel-2)] px-1.5 py-0.5 text-center font-mono text-[11px] text-[var(--accent)]">
                          {isListening ? '…' : formatKey(bindings[action])}
                        </span>
                        <button
                          type="button"
                          onClick={() => setListeningFor(isListening ? null : action)}
                          className="rounded-[2px] border border-[var(--line)] bg-[var(--panel)] px-2 py-0.5 font-mono text-[10px] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
                        >
                          {isListening ? 'Cancel' : 'Remap'}
                        </button>
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={resetAll}
                  className="w-full rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] py-1.5 font-mono text-[11px] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
                >
                  Reset defaults
                </button>
              </div>
            )
          )}

          {tab === 'connection' && (
            <div className="space-y-3">
              <p className="text-[11px] text-[var(--muted)]">
                Select the active Raspberry Pi FastAPI backend. Stored in <code className="font-mono text-[var(--text)]">localStorage</code> and applied instantly to stream, WebSocket, and controls.
              </p>
              <div className="space-y-1.5">
                {PI_URL_PRESETS.map((preset) => {
                  const active = presetId === preset.id;
                  const displayUrl = preset.isAuto
                    ? (firestoreUrl || preset.url)
                    : preset.url;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        if (preset.isAuto) setAutoMode();
                        else setBaseUrl(preset.url);
                      }}
                      className={`w-full rounded-[2px] border px-2.5 py-2 text-left ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--panel-2)]'
                          : 'border-[var(--line)] bg-[var(--bg)] hover:border-[var(--accent)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-[var(--text)]">
                          {preset.label}
                        </span>
                        <span className="font-mono text-[9px] uppercase text-[var(--accent)]">
                          {active
                            ? (preset.isAuto && source === 'firestore' ? 'AUTO · FS' : 'ACTIVE')
                            : preset.shortLabel}
                        </span>
                      </div>
                      <p className="font-mono text-[10px] text-[var(--muted)]">{displayUrl}</p>
                      <p className="mt-0.5 text-[10px] text-[var(--muted)]">{preset.description}</p>
                    </button>
                  );
                })}
              </div>

              <form
                className="space-y-1.5 border-t border-[var(--line)] pt-2.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (customDraft.trim()) setBaseUrl(customDraft);
                }}
              >
                <label className="block font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--muted)]">
                  Custom Pi URL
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
                    className="rounded-[2px] border border-[var(--accent)] bg-[var(--panel-2)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--bg)]"
                  >
                    Apply
                  </button>
                </div>
              </form>

              <dl className="space-y-1 border-t border-[var(--line)] pt-2.5 font-mono text-[10px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--muted)]">Source</dt>
                  <dd className="uppercase text-[var(--accent)]">{source}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--muted)]">Firestore</dt>
                  <dd className="truncate text-[var(--text)]">
                    {firestoreStatus}
                    {firestoreUpdatedAt ? ` · ${firestoreUpdatedAt}` : ''}
                  </dd>
                </div>
                {firestoreError && (
                  <p className="text-[10px] text-[var(--warn)]">{firestoreError}</p>
                )}
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--muted)]">HTTP</dt>
                  <dd className="truncate text-[var(--text)]">{baseUrl}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--muted)]">WS</dt>
                  <dd className="truncate text-[var(--text)]">{wsUrl}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--muted)]">MJPEG</dt>
                  <dd className="truncate text-[var(--text)]">{streamUrl}</dd>
                </div>
              </dl>
            </div>
          )}

          {tab === 'about' && (
            <div className="space-y-2 font-mono text-xs text-[var(--muted)]">
              <p className="text-[var(--text)]">TRINETRA-M Ground Control v{APP_VERSION}</p>
              <p>Navigation: G→D Dashboard · G→I Images · G→M Map · G→E Logs</p>
              <p>Drive: WASD / Arrow keys · E-Stop: Space</p>
              <p>Arm: Q/E/R/F/T/G/Y/H/U/J · Gripper: O/L</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
