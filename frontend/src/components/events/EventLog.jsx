import { EVENT_LOG_LIMIT } from '../../config/constants';
import { useEvents } from '../../hooks/useEvents';
import Panel from '../ui/Panel';
import LoadingState from '../layout/LoadingState';
import ErrorState from '../layout/ErrorState';
import EventItem from './EventItem';

/** Most recent gas / flame / detection events from Firestore (live). */
export default function EventLog({ now, maxHeightClass = 'max-h-[26rem]' }) {
  const { events, loading, error } = useEvents(EVENT_LOG_LIMIT);

  return (
    <Panel title="Event Log" meta={`LAST ${EVENT_LOG_LIMIT}`}>
      {loading ? (
        <LoadingState label="Loading events…" />
      ) : error ? (
        <ErrorState title="Could not load events" message={error} />
      ) : events.length === 0 ? (
        <p className="py-6 text-center font-mono text-xs text-[var(--muted)]">
          No events recorded yet.
        </p>
      ) : (
        <ul className={`${maxHeightClass} space-y-1.5 overflow-y-auto pr-1`}>
          {events.map((event) => (
            <EventItem key={event.id} event={event} now={now} />
          ))}
        </ul>
      )}
    </Panel>
  );
}
