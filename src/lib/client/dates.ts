const moment = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

export function formatMoment(timestamp: number): string {
  return moment.format(timestamp);
}

const time = new Intl.DateTimeFormat('en-GB', { timeStyle: 'short' });
const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const mediumDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' });
const month = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
const longDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full' });

export function formatTime(timestamp: number): string {
  return time.format(timestamp);
}

export function formatMonth(timestamp: number): string {
  return month.format(timestamp);
}

function daysAgo(timestamp: number): number {
  const midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0);
  // Rounding, because a day with a clock change is an hour longer or shorter.
  return Math.round((midnight(Date.now()) - midnight(timestamp)) / 86_400_000);
}

export function formatDate(timestamp: number): string {
  return mediumDate.format(timestamp);
}

function isThisYear(timestamp: number): boolean {
  return new Date(timestamp).getFullYear() === new Date().getFullYear();
}

/** As short as possible, for lists. */
export function formatRecent(timestamp: number): string {
  const days = daysAgo(timestamp);
  if (days <= 0) return formatTime(timestamp);
  if (days === 1) return 'Yesterday';
  return isThisYear(timestamp) ? shortDate.format(timestamp) : formatDate(timestamp);
}

export function formatDay(timestamp: number): string {
  const days = daysAgo(timestamp);
  if (days <= 0) return 'Today';
  return days === 1 ? 'Yesterday' : longDate.format(timestamp);
}

const units = [
  ['week', 604_800],
  ['day', 86_400],
  ['hour', 3600],
  ['minute', 60]
] as const;

/** In the largest unit that fits exactly, such as "4 weeks" or "90 minutes". */
export function formatDuration(seconds: number): string {
  const [unit, size] = units.find(([, length]) => seconds % length === 0) ?? ['second', 1];
  const options = { style: 'unit', unit, unitDisplay: 'long' } as const;
  return new Intl.NumberFormat('en-GB', options).format(seconds / size);
}
