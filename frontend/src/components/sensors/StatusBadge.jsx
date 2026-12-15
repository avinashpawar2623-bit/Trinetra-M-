import StatusTag from '../ui/StatusTag';

/**
 * Flat status row: label on left, 8px square + monospace status label on right.
 */
export default function StatusBadge({ label, ok, okText = 'NOMINAL', alertText = 'ALARM' }) {
  const status = ok === null || ok === undefined ? 'unknown' : ok ? 'nominal' : 'alarm';
  const text = status === 'nominal' ? okText : status === 'alarm' ? alertText : 'NO DATA';

  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2.5 py-2 ${
        status === 'alarm' ? 'border-l-2 border-l-[var(--danger)]' : ''
      }`}
    >
      <span className="truncate text-xs font-medium text-[var(--text)]">{label}</span>
      <StatusTag status={status} label={text} />
    </div>
  );
}
