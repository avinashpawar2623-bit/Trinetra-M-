import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Radio } from 'lucide-react';
import { useRoverSensors } from '../../hooks/useRoverSensors';
import { useRoverStatus } from '../../hooks/useRoverStatus';
import { useNow } from '../../hooks/useNow';
import { usePiApi } from '../../hooks/usePiApi';
import { useFirebaseConnection } from '../../hooks/useFirebaseConnection';
import { useControlStats } from '../../hooks/useControlStats';
import { useLinkMode } from '../../hooks/useLinkMode';
import { isRoverOnline } from '../../lib/levels';
import { canControlRover } from '../../lib/rbac';
import { syncBufferedCaptures } from '../../services/images';
import { startRoverConfigListener } from '../../lib/piConnection';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import AlarmBanner from './AlarmBanner';
import PendingConfirmModal from './PendingConfirmModal';
import FooterBar from './FooterBar';
import ConnectionBanner from '../layout/ConnectionBanner';
import SettingsPanel from '../SettingsPanel';

const SIDEBAR_KEY = 'trinetra.sidebarExpanded';

function readSidebarExpanded() {
  try {
    const v = localStorage.getItem(SIDEBAR_KEY);
    return v === null ? true : v === 'true';
  } catch {
    return true;
  }
}

function isInputFocused() {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

/**
 * Shared mission-control application shell wrapping all authenticated routes.
 * Handles sidebar state, G+D/I/M/E/C keyboard navigation, TopBar, AlarmBanner, and FooterBar.
 */
export default function AppShell({ user, role, sessionError, children }) {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(readSidebarExpanded);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const sensors = useRoverSensors();
  const status = useRoverStatus();
  const { diagnostics } = usePiApi();
  const firebaseState = useFirebaseConnection();
  const controlStats = useControlStats();
  const now = useNow();
  const linkInfo = useLinkMode();

  const online = isRoverOnline(status.data, now, linkInfo.staleStatusMs);

  // Listen in real time to Firebase RTDB rover_config/live for automatic URL discovery
  useEffect(() => startRoverConfigListener(), []);

  // Sync buffered 5s captures from the Pi automatically when network/Pi WS returns
  const prevPiLinkRef = useRef(linkInfo.piLink);
  const [syncNotice, setSyncNotice] = useState(null);
  useEffect(() => {
    const prev = prevPiLinkRef.current;
    prevPiLinkRef.current = linkInfo.piLink;
    if (linkInfo.piLink === 'live' && prev !== 'live') {
      syncBufferedCaptures().then(({ synced }) => {
        if (synced > 0) {
          setSyncNotice(`Synced ${synced} buffered capture${synced === 1 ? '' : 's'} from Pi`);
          setTimeout(() => setSyncNotice(null), 6000);
        }
      });
    }
  }, [linkInfo.piLink]);

  // G then D / I / M / E / C chord navigation
  const gArmedRef = useRef(0);
  useEffect(() => {
    function onKeyDown(e) {
      if (isInputFocused() || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      const nowMs = Date.now();
      if (key === 'g' && !e.repeat) {
        gArmedRef.current = nowMs;
        return;
      }
      if (nowMs - gArmedRef.current <= 900) {
        if (key === 'd') { e.preventDefault(); gArmedRef.current = 0; navigate('/'); }
        else if (key === 'i') { e.preventDefault(); gArmedRef.current = 0; navigate('/images'); }
        else if (key === 'm') { e.preventDefault(); gArmedRef.current = 0; navigate('/map'); }
        else if (key === 'e') { e.preventDefault(); gArmedRef.current = 0; navigate('/events'); }
        else if (key === 'c' && canControlRover(role)) { e.preventDefault(); gArmedRef.current = 0; navigate('/control'); }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate, role]);

  function toggleSidebar() {
    setExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  const pingMs =
    controlStats.lastRttMs ??
    (diagnostics.intervalMs ? Math.round(diagnostics.intervalMs) : null);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <Sidebar expanded={expanded} onToggle={toggleSidebar} role={role} />

      <div
        className={`flex min-h-screen flex-col pb-14 md:pb-0 ${
          expanded ? 'md:pl-[200px]' : 'md:pl-14'
        }`}
      >
        <AlarmBanner sensors={sensors.data} />
        <PendingConfirmModal pendingConfirm={sensors.data?.pendingConfirm} />
        {(linkInfo.transition || syncNotice) && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--accent)]/50 bg-[var(--panel-2)] px-3 py-1 font-mono text-[11px] text-[var(--text)] transition-opacity duration-150"
          >
            <div className="flex items-center gap-2">
              <Radio className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.5} aria-hidden="true" />
              <span className="font-semibold uppercase tracking-[0.06em] text-[var(--accent)]">
                {linkInfo.transition ? `${linkInfo.transition.from} → ${linkInfo.transition.to}` : 'PI SYNC'}
              </span>
              <span>{linkInfo.transition?.reason || syncNotice}</span>
            </div>
            {syncNotice && linkInfo.transition && (
              <span className="text-[var(--ok)]">{syncNotice}</span>
            )}
          </div>
        )}
        <ConnectionBanner
          status={status.data}
          loading={status.loading}
          now={now}
          staleMs={linkInfo.staleStatusMs}
          linkMode={linkInfo.mode}
        />

        <TopBar
          roverId={linkInfo.roverId}
          online={online}
          linkMode={linkInfo.mode}
          linkOverride={linkInfo.override}
          onToggleLinkMode={linkInfo.setOverride}
          lastSeen={status.data?.lastSeen ?? diagnostics.lastMessageAt}
          now={now}
          battery={sensors.data?.battery ?? null}
          role={role}
          userEmail={user?.email}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        {sessionError && (
          <div role="alert" className="border-b border-[var(--danger)] bg-[var(--alert-bg)] px-3 py-1.5 font-mono text-xs text-[var(--danger)]">
            SESSION ERROR: {sessionError}
          </div>
        )}

        <main className="flex-1 p-3 md:p-4">{children}</main>

        <FooterBar firebaseState={firebaseState} pingMs={pingMs} />
      </div>

      <SettingsPanel open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
