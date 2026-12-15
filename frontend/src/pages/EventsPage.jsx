import { useNow } from '../hooks/useNow';
import EventLog from '../components/events/EventLog';

export default function EventsPage() {
  const now = useNow();

  return (
    <div className="space-y-3">
      <EventLog now={now} maxHeightClass="max-h-[75vh]" />
    </div>
  );
}
