import { Link } from 'react-router-dom';
import Panel from '../ui/Panel';

export default function Unauthorized({ onBack }) {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-lg items-center px-4">
      <Panel title="Access Restricted" meta="ROLE: VIEWER">
        <div className="space-y-3">
          <h1 className="text-sm font-semibold text-[var(--text)]">
            Rover motion control is limited to administrator accounts.
          </h1>
          <p className="text-xs leading-relaxed text-[var(--muted)]">
            This account can monitor telemetry, imagery, localisation, detections, and event logs.
            It cannot transmit drive or manipulator commands.
          </p>
          {onBack ? (
            <a
              href="/"
              onClick={onBack}
              className="inline-block font-mono text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Return to Dashboard
            </a>
          ) : (
            <Link
              to="/"
              className="inline-block font-mono text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Return to Dashboard
            </Link>
          )}
        </div>
      </Panel>
    </main>
  );
}
