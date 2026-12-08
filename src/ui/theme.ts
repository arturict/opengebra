import { COLOR_COUNT } from '../state/document';
import type { Theme } from '../view/render';

const STORAGE_KEY = 'opengebra-theme';
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

type ThemeName = 'light' | 'dark';

/** Storage can be blocked, for example in private windows. */
function storedTheme(): ThemeName | undefined {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : undefined;
  } catch {
    return undefined;
  }
}

export function currentTheme(): ThemeName {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === 'light' || chosen === 'dark') return chosen;
  return darkQuery.matches ? 'dark' : 'light';
}

/** Applies the saved choice and reports later changes of the system setting. */
export function initTheme(onChange: () => void): void {
  const stored = storedTheme();
  if (stored) document.documentElement.dataset.theme = stored;
  darkQuery.addEventListener('change', onChange);
}

export function toggleTheme(): void {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // The choice still applies to this visit.
  }
}

/** Reads the canvas colours from the stylesheet, so each colour is defined once. */
export function readCanvasTheme(): Theme {
  const probe = document.createElement('span');
  probe.hidden = true;
  document.body.append(probe);
  const read = (variable: string) => {
    probe.style.color = `var(${variable})`;
    return getComputedStyle(probe).color;
  };
  const theme: Theme = {
    paper: read('--paper'),
    gridMinor: read('--grid-minor'),
    gridMajor: read('--grid-major'),
    axis: read('--ink'),
    label: read('--ink-soft'),
    font: getComputedStyle(document.body).fontFamily,
    colors: Array.from({ length: COLOR_COUNT }, (_, index) => read(`--object-${index}`)),
  };
  probe.remove();
  return theme;
}
