import { CameraOff } from 'lucide-react';

export default function CameraOffline({ url, onRetry }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[var(--bg)] p-4 text-center">
      <CameraOff className="h-6 w-6 text-[var(--muted)]" strokeWidth={1.5} aria-hidden="true" />
      <p className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-[var(--text)]">
        Camera offline
      </p>
      {url && (
        <p className="max-w-sm break-all font-mono text-[11px] text-[var(--muted)]">
          Stream unreachable: {url}
        </p>
      )}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-[2px] border border-[var(--accent)]/60 bg-[var(--panel)] px-3 py-1 font-mono text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--panel-2)]"
        >
          Retry stream
        </button>
      )}
    </div>
  );
}
