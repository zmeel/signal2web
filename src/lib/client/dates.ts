const moment = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

export function formatMoment(timestamp: number): string {
  return moment.format(timestamp);
}

const time = new Intl.DateTimeFormat('en-GB', { timeStyle: 'short' });
const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const longDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full' });

export function formatTime(timestamp: number): string {
  return time.format(timestamp);
}

function daysAgo(timestamp: number): number {
  const midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0);
  // Rounding, because a day with a clock change is an hour longer or shorter.
  return Math.round((midnight(Date.now()) - midnight(timestamp)) / 86_400_000);
}

/** As short as possible, for lists. */
export function formatRecent(timestamp: number): string {
  const days = daysAgo(timestamp);
  if (days <= 0) return formatTime(timestamp);
  return days === 1 ? 'Yesterday' : shortDate.format(timestamp);
}

export function formatDay(timestamp: number): string {
  const days = daysAgo(timestamp);
  if (days <= 0) return 'Today';
  return days === 1 ? 'Yesterday' : longDate.format(timestamp);
}
