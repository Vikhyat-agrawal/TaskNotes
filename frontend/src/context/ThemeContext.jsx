import { createContext, useContext, useLayoutEffect, useState } from 'react';

const ThemeContext = createContext(null);
const preferenceKey = 'tasknote-theme';
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');

function readPreference() {
  try {
    const theme = localStorage.getItem(preferenceKey);
    return theme === 'light' || theme === 'dark' ? theme : null;
  } catch {
    return null;
  }
}

export function ThemeProvider({ children }) {
  const [preference, setPreference] = useState(readPreference);
  const [systemDark, setSystemDark] = useState(systemTheme.matches);
  const theme = preference ?? (systemDark ? 'dark' : 'light');

  useLayoutEffect(() => {
    function sync(event) {
      setSystemDark(event.matches);
    }
    systemTheme.addEventListener('change', sync);
    return () => systemTheme.removeEventListener('change', sync);
  }, []);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--canvas').trim());
  }, [theme]);

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setPreference(next);
    try {
      localStorage.setItem(preferenceKey, next);
    } catch {
      // Keep the selected theme for this visit.
    }
  }

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
