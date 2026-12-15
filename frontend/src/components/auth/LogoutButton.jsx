import { useState } from 'react';
import { signOut } from 'firebase/auth';
import { LogOut } from 'lucide-react';
import { auth } from '../../lib/firebase';
import { revokeServerSession, setControlRole } from '../../lib/controlClient';

export default function LogoutButton({ email }) {
  const [busy, setBusy] = useState(false);

  async function handleLogout() {
    setBusy(true);
    try {
      setControlRole('viewer');
      await revokeServerSession().catch(() => {});
      await signOut(auth);
    } catch (err) {
      console.error('Sign-out failed:', err);
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      {email && (
        <span className="hidden font-mono text-[11px] text-[var(--muted)] lg:inline">
          {email}
        </span>
      )}
      <button
        type="button"
        onClick={handleLogout}
        disabled={busy}
        className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-2 py-1 font-mono text-[11px] text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-50"
      >
        <LogOut className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
        <span>{busy ? 'Signing out…' : 'Sign out'}</span>
      </button>
    </div>
  );
}
