export const themes = [
  'system',
  'light',
  'dark',
  'terminal-green',
  'terminal-amber',
  'terminal-white',
  'home-computer',
  'field-guide'
] as const;
export type Theme = (typeof themes)[number];

export function toTheme(value: string | undefined): Theme {
  return themes.find((theme) => theme === value) ?? 'system';
}
