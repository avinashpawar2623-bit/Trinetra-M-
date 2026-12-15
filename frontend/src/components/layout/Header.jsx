import { formatAge } from '../../lib/levels';
import StatusTag from '../ui/StatusTag';

/** Flat legacy header kept for reference; TopBar is the active shell header. */
export default function Header({ online, lastSeen, now, actions, role, navigate, link }) {
  const admin = role === 'admin';
  return (
    <header className="border-b border-[var(--line)] bg-[var(--panel)]">
      <div className="mx-auto flex flex-wrap items-center justify-between gap-3 px-4 py-2">
        <div className="flex items-center gap-3">
          <StatusTag status={online ? 'nominal' : 'offline'} label="TRINETRA-M" />
          <p className="font-mono text-xs text-[var(--muted)]">
            {link || 'link unknown'} · {lastSeen ? `last seen ${formatAge(now - lastSeen)}` : 'awaiting telemetry'}
          </p>
        </div>
        <nav className="flex flex-wrap items-center gap-2 text-xs" aria-label="Dashboard">
          <a className="rounded-[2px] px-2 py-1 text-[var(--text)] hover:bg-[var(--panel-2)]" href="/" onClick={(event) => navigate?.(event, '/')}>Monitor</a>
          {admin && (
            <a className="rounded-[2px] px-2 py-1 text-[var(--text)] hover:bg-[var(--panel-2)]" href="/control" onClick={(event) => navigate?.(event, '/control')}>Controller</a>
          )}
          {role && <span className="border border-[var(--line)] bg-[var(--panel-2)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--muted)]">{role}</span>}
          {actions}
        </nav>
      </div>
    </header>
  );
}
