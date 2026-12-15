import { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { Moon, Sun } from 'lucide-react';
import { auth } from '../../lib/firebase';
import { useTheme } from '../../hooks/useTheme';
import Panel from '../ui/Panel';

const ERROR_MESSAGES = {
  'auth/invalid-credential': 'Incorrect email or password.',
  'auth/invalid-email': 'That email address is not valid.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/user-not-found': 'Incorrect email or password.',
  'auth/wrong-password': 'Incorrect email or password.',
  'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
  'auth/network-request-failed': 'Network error. Check your connection.',
  'auth/operation-not-allowed': 'Email/password sign-in is not enabled in Firebase Auth.',
};

export default function LoginPage() {
  const { theme, toggleTheme } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setError(ERROR_MESSAGES[err?.code] || err?.message || 'Sign-in failed.');
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--bg)] p-4">
      <div className="w-full max-w-sm">
        <Panel
          title="TRINETRA-M // Operator Authentication"
          meta={
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--line)] bg-[var(--panel)] px-1.5 py-0.5 text-[10px] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
            >
              {theme === 'dark' ? <Sun className="h-3 w-3" strokeWidth={1.5} /> : <Moon className="h-3 w-3" strokeWidth={1.5} />}
              <span>{theme === 'dark' ? 'LIGHT' : 'DARK'}</span>
            </button>
          }
        >
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <h1 className="font-mono text-base font-semibold tracking-[0.12em] text-[var(--text)]">
                GROUND CONTROL ACCESS
              </h1>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Sign in with an authorized operator or viewer account.
              </p>
            </div>

            {error && (
              <p
                role="alert"
                className="border border-[var(--line)] border-l-2 border-l-[var(--danger)] bg-[var(--alert-bg)] px-3 py-2 font-mono text-xs text-[var(--alert-text)]"
              >
                {error}
              </p>
            )}

            <label className="block space-y-1">
              <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--muted)]">
                Operator email
              </span>
              <input
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-[2px] border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 font-mono text-xs text-[var(--text)] focus:border-[var(--accent)]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--muted)]">
                Password
              </span>
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-[2px] border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 font-mono text-xs text-[var(--text)] focus:border-[var(--accent)]"
              />
            </label>

            <button
              type="submit"
              disabled={submitting || !email || !password}
              className="flex w-full items-center justify-center gap-2 rounded-[2px] border border-[var(--accent)] bg-[var(--panel-2)] py-2 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--bg)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {submitting ? 'Authenticating…' : 'Sign in'}
            </button>
          </form>
        </Panel>
      </div>
    </main>
  );
}
