export default function LoadingState({ label = 'Loading…', fullScreen = false }) {
  return (
    <div
      className={`flex items-center justify-center gap-2.5 font-mono text-xs text-[var(--muted)] ${
        fullScreen ? 'min-h-screen bg-[var(--bg)]' : 'py-6'
      }`}
      role="status"
    >
      <span className="inline-block h-3 w-3 animate-spin rounded-[1px] border border-[var(--line)] border-t-[var(--accent)]" />
      <span>{label}</span>
    </div>
  );
}
