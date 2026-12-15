export default function ErrorState({ title = 'Error', message, onRetry }) {
  return (
    <div
      role="alert"
      className="rounded-[3px] border border-[var(--line)] border-l-2 border-l-[var(--danger)] bg-[var(--alert-bg)] p-3 text-xs text-[var(--alert-text)]"
    >
      <p className="font-mono font-semibold uppercase tracking-[0.06em] text-[var(--danger)]">
        {title}
      </p>
      {message && <p className="mt-1 break-words text-[var(--text)]">{message}</p>}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 rounded-[2px] border border-[var(--danger)]/60 bg-[var(--panel)] px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--danger)] hover:bg-[var(--panel-2)]"
        >
          Retry
        </button>
      )}
    </div>
  );
}
