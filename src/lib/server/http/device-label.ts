// Order matters: Edge and Opera also call themselves Chrome, and Chrome calls itself Safari.
const browsers: readonly [RegExp, string][] = [
  [/Edg\//, 'Edge'],
  [/OPR\//, 'Opera'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'],
  [/Safari\//, 'Safari']
];

const systems: readonly [RegExp, string][] = [
  [/iPhone/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/Mac OS X/, 'macOS'],
  [/Linux|CrOS/, 'Linux']
];

function firstMatch(patterns: readonly [RegExp, string][], text: string): string | undefined {
  return patterns.find(([pattern]) => pattern.test(text))?.[1];
}

/** Coarse on purpose: enough to recognise a session, too little to identify a device. */
export function describeDevice(userAgent: string | null): string {
  const browser = firstMatch(browsers, userAgent ?? '') ?? 'Unknown browser';
  const system = firstMatch(systems, userAgent ?? '');
  return system ? `${browser} on ${system}` : browser;
}
