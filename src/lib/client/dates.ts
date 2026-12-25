const moment = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

export function formatMoment(timestamp: number): string {
  return moment.format(timestamp);
}
