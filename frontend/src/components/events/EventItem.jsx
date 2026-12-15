import { formatAge } from '../../lib/levels';
import StatusTag from '../ui/StatusTag';

const TYPE_STYLES = {
  gas: { status: 'warn', title: 'GAS' },
  flame: { status: 'alarm', title: 'FLAME' },
  detection: { status: 'accent', title: 'DETECT' },
  pump: { status: 'nominal', title: 'PUMP' },
  unknown: { status: 'unknown', title: 'EVENT' },
};

function formatTimestamp(ms) {
  if (!ms) return 'pending…';
  const date = new Date(ms);
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay ? date.toLocaleTimeString() : date.toLocaleString();
}

export default function EventItem({ event, now }) {
  const style = TYPE_STYLES[event.type] || TYPE_STYLES.unknown;

  return (
    <li
      className={`rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-2 ${
        event.type === 'flame' ? 'border-l-2 border-l-[var(--danger)]' : ''
      }`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <StatusTag status={style.status} label={style.title} />
          {event.label && (
            <span className="truncate font-mono text-xs text-[var(--text)]">
              {event.label}
            </span>
          )}
        </div>
        <time
          className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--muted)]"
          dateTime={event.timestamp ? new Date(event.timestamp).toISOString() : undefined}
        >
          {formatTimestamp(event.timestamp)}
        </time>
      </div>
      <div className="mt-1 flex items-center justify-between gap-2">
        {event.message ? (
          <p className="truncate text-xs text-[var(--muted)]">{event.message}</p>
        ) : (
          <span />
        )}
        {event.timestamp && (
          <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--muted)]">
            {formatAge(now - event.timestamp)}
          </span>
        )}
      </div>
    </li>
  );
}
