import { toTheme, type Theme } from '#lib/shared/theme.ts';

export function currentTheme(): Theme {
  return toTheme(document.documentElement.dataset['theme']);
}

/** Remembered in a cookie, so the server can send pages in the right colours at once. */
export function setTheme(theme: Theme): void {
  document.documentElement.dataset['theme'] = theme;
  const oneYear = 365 * 24 * 60 * 60;
  document.cookie = `theme=${theme}; path=/; max-age=${oneYear}; samesite=strict; secure`;
}
