/**
 * Flat engineered panel primitive.
 * 1px solid border (--line), 3px radius, thin uppercase header strip.
 * Optional `alert` adds a 2px red left border (no glow, no pulse).
 */
export default function Panel({
  as: Tag = 'section',
  title,
  meta,
  alert = false,
  crosshair = false,
  className = '',
  bodyClassName = 'p-3',
  children,
  ...rest
}) {
  return (
    <Tag
      className={`relative rounded-[3px] border border-[var(--line)] bg-[var(--panel)] ${
        alert ? 'border-l-2 border-l-[var(--danger)]' : ''
      } ${className}`}
      {...rest}
    >
      {crosshair && (
        <>
          <span className="crosshair-tick crosshair-tl" aria-hidden="true" />
          <span className="crosshair-tick crosshair-tr" aria-hidden="true" />
          <span className="crosshair-tick crosshair-bl" aria-hidden="true" />
          <span className="crosshair-tick crosshair-br" aria-hidden="true" />
        </>
      )}
      {(title || meta) && (
        <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--panel-2)] px-3 py-1.5">
          <h2 className="truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
            {title}
          </h2>
          {meta && (
            <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums text-[var(--muted)]">
              {meta}
            </div>
          )}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </Tag>
  );
}
