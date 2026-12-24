import { NavLink } from 'react-router-dom';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Compass,
  Gamepad2,
  Gauge,
  Image as ImageIcon,
  Radio,
  ScrollText,
} from 'lucide-react';
import { canControlRover } from '../../lib/rbac';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', short: 'Dash', hint: 'G D', icon: Activity },
  { to: '/images', label: 'Images', short: 'Images', hint: 'G I', icon: ImageIcon },
  { to: '/map', label: 'Localisation', short: 'Map', hint: 'G M', icon: Compass },
  { to: '/encoder', label: 'Encoder', short: 'Enc', hint: 'SOON', icon: Gauge },
  { to: '/lora', label: 'LoRa Link', short: 'LoRa', hint: 'SOON', icon: Radio },
  { to: '/events', label: 'Event log', short: 'Events', hint: 'G E', icon: ScrollText },
];

/**
 * Fixed left navigation rail (56px collapsed / 200px expanded on >= 768px)
 * and fixed bottom tab bar on < 768px.
 */
export default function Sidebar({ expanded, onToggle, role }) {
  const items = canControlRover(role)
    ? [...NAV_ITEMS, { to: '/control', label: 'Controller', short: 'Ctrl', hint: 'G C', icon: Gamepad2 }]
    : NAV_ITEMS;

  return (
    <>
      {/* Desktop / Tablet left rail */}
      <aside
        aria-label="Primary navigation"
        className={`hidden md:flex md:flex-col md:fixed md:inset-y-0 md:left-0 md:z-40 border-r border-[var(--line)] bg-[var(--panel)] ${
          expanded ? 'w-[200px]' : 'w-14'
        }`}
      >
        {/* Brand header */}
        <div className="flex h-11 items-center justify-between border-b border-[var(--line)] px-3">
          {expanded ? (
            <span className="font-mono text-xs font-semibold tracking-[0.16em] text-[var(--text)]">
              TRINETRA<span className="text-[var(--accent)]">-M</span>
            </span>
          ) : (
            <span className="mx-auto font-mono text-xs font-semibold text-[var(--accent)]">TM</span>
          )}
          {expanded && (
            <button
              type="button"
              onClick={onToggle}
              aria-label="Collapse sidebar"
              className="rounded-[2px] p-1 text-[var(--muted)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]"
            >
              <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          )}
        </div>

        {!expanded && (
          <div className="flex justify-center border-b border-[var(--line)] py-1.5">
            <button
              type="button"
              onClick={onToggle}
              aria-label="Expand sidebar"
              className="rounded-[2px] p-1 text-[var(--muted)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]"
            >
              <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>
        )}

        <nav className="flex-1 space-y-0.5 p-1.5">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                title={!expanded ? `${item.label} (${item.hint})` : undefined}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-[2px] border px-2.5 py-2 text-xs font-medium ${
                    isActive
                      ? 'border-[var(--line)] border-l-2 border-l-[var(--accent)] bg-[var(--panel-2)] text-[var(--text)]'
                      : 'border-transparent text-[var(--muted)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                {expanded && (
                  <>
                    <span className="flex-1 truncate">{item.label}</span>
                    <span className="font-mono text-[10px] text-[var(--muted)]">{item.hint}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {expanded && (
          <div className="border-t border-[var(--line)] px-3 py-2 font-mono text-[10px] text-[var(--muted)]">
            NAV: G + D / I / M
          </div>
        )}
      </aside>

      {/* Mobile bottom tab bar (< 768px) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 flex h-14 items-stretch border-t border-[var(--line)] bg-[var(--panel)] md:hidden"
      >
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center justify-center gap-0.5 border-t-2 text-[10px] font-medium ${
                  isActive
                    ? 'border-t-[var(--accent)] bg-[var(--panel-2)] text-[var(--text)]'
                    : 'border-t-transparent text-[var(--muted)]'
                }`
              }
            >
              <Icon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              <span>{item.short}</span>
            </NavLink>
          );
        })}
      </nav>
    </>
  );
}
