import { useState } from 'react';
import { ShieldAlert, Check, X } from 'lucide-react';
import { sendConfirmResponse } from '../../lib/controlClient';

/**
 * Ask-first operator confirmation banner/modal shown whenever `pending_confirm`
 * is present in /ws or /sensors telemetry. Calls POST /confirm with
 * `{ action, answer: "YES" | "NO" }`.
 */
export default function PendingConfirmModal({ pendingConfirm }) {
  const [submitting, setSubmitting] = useState(null);
  const [error, setError] = useState(null);

  if (!pendingConfirm || !pendingConfirm.action) return null;

  const { action, prompt, message, reason, expires_in_s: expiresInS } = pendingConfirm;
  const text = prompt || message || reason || `Confirm rover action: ${action}`;

  async function handleAnswer(answer) {
    setSubmitting(answer);
    setError(null);
    try {
      const res = await sendConfirmResponse(action, answer);
      if (!res.ok) {
        setError(`Pi rejected confirmation (HTTP ${res.status})`);
      }
    } catch {
      setError('Failed to reach Pi backend');
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <div
      role="alertdialog"
      aria-modal="false"
      aria-label="Operator confirmation required"
      className="border-b-2 border-[var(--warn)] bg-[var(--warn-bg,var(--panel-2))] px-3 py-2.5"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <ShieldAlert
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warn)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--warn)]">
              Operator Confirmation Required · {action}
              {typeof expiresInS === 'number' ? ` (${Math.max(0, Math.round(expiresInS))}s)` : ''}
            </p>
            <p className="text-xs text-[var(--text)]">{text}</p>
            {error && (
              <p className="mt-0.5 font-mono text-[10px] text-[var(--danger)]">{error}</p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={Boolean(submitting)}
            onClick={() => handleAnswer('YES')}
            className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--ok)] bg-[var(--panel)] px-3 py-1.5 font-mono text-[11px] font-semibold uppercase text-[var(--ok)] hover:bg-[var(--ok)] hover:text-[var(--bg)] disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            {submitting === 'YES' ? 'Sending…' : 'YES'}
          </button>
          <button
            type="button"
            disabled={Boolean(submitting)}
            onClick={() => handleAnswer('NO')}
            className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--danger)] bg-[var(--panel)] px-3 py-1.5 font-mono text-[11px] font-semibold uppercase text-[var(--danger)] hover:bg-[var(--danger)] hover:text-[var(--bg)] disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            {submitting === 'NO' ? 'Sending…' : 'NO'}
          </button>
        </div>
      </div>
    </div>
  );
}
