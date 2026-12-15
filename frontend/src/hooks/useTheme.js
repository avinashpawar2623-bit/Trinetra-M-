import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'trinetra.theme';
const listeners = new Set();

export function getInitialTheme() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'dark';
}

export function applyTheme(theme) {
  if (typeof document === 'undefined') return;
  const resolved = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', resolved);
  document.documentElement.style.colorScheme = resolved;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'light' ? '#F2F4F7' : '#0A0C0E');
}

// Apply immediately on module load so AuthGate / LoginPage renders with zero flash.
applyTheme(getInitialTheme());

/**
 * Shared light/dark theme state persisted in localStorage.
 */
export function useTheme() {
  const [theme, setThemeState] = useState(getInitialTheme);

  useEffect(() => {
    listeners.add(setThemeState);
    return () => listeners.delete(setThemeState);
  }, []);

  const setTheme = useCallback((next) => {
    const resolved = next === 'light' ? 'light' : 'dark';
    applyTheme(resolved);
    try {
      localStorage.setItem(STORAGE_KEY, resolved);
    } catch {
      // Ignore storage errors
    }
    listeners.forEach((fn) => fn(resolved));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(getInitialTheme() === 'dark' ? 'light' : 'dark');
  }, [setTheme]);

  return { theme, setTheme, toggleTheme };
}
