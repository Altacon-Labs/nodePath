'use client';

import {useEffect, useState} from 'react';

const KEY = 'nodepath-theme';

function readInitialTheme() {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {}
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function ThemeToggle() {
  const [mode, setMode] = useState('dark');

  useEffect(() => {
    const applyMode = next => {
      document.documentElement.dataset.theme = next;
      setMode(next);
    };

    applyMode(readInitialTheme());

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onMedia = () => {
      try {
        const saved = localStorage.getItem(KEY);
        if (saved !== 'light' && saved !== 'dark') {
          applyMode(media.matches ? 'dark' : 'light');
        }
      } catch {}
    };
    const onStorage = event => {
      if (event.key === KEY || event.key === null) {
        const next = event.newValue === 'light' || event.newValue === 'dark'
          ? event.newValue
          : (media.matches ? 'dark' : 'light');
        applyMode(next);
      }
    };
    media.addEventListener('change', onMedia);
    window.addEventListener('storage', onStorage);
    return () => {
      media.removeEventListener('change', onMedia);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const toggle = () => {
    const next = mode === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    setMode(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {}
  };

  const label = mode === 'light' ? 'Switch to dark mode' : 'Switch to light mode';

  return (
    <button
      id="theme-toggle"
      className="theme-toggle"
      type="button"
      aria-label={label}
      title={label}
      onClick={toggle}
    >
      <img
        id="theme-icon"
        src={`/assets/icons/${mode === 'light' ? 'moon' : 'sun'}.svg`}
        alt=""
        aria-hidden="true"
        width={20}
        height={20}
      />
    </button>
  );
}
