/** The moment in front of a message, in the order in which it was written. */
export interface WrittenMoment {
  readonly date: readonly [string, string, string];
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
  /** For a clock of twelve hours. */
  readonly half: 'a' | 'p' | undefined;
}

type Order = 'day first' | 'month first' | 'year first';

function toHour({ hour, half }: WrittenMoment): number {
  if (!half) return hour;
  return (hour % 12) + (half === 'p' ? 12 : 0);
}

/** Returns nothing for a date that does not exist, such as the 31st of June. */
function toTime(moment: WrittenMoment, order: Order): number | undefined {
  const [first, second, third] = moment.date.map(Number) as [number, number, number];
  const [year, month, day] = {
    'day first': [third, second, first] as const,
    'month first': [third, first, second] as const,
    'year first': [first, second, third] as const
  }[order];
  const fullYear = year < 100 ? 2000 + year : year;
  const date = new Date(fullYear, month - 1, day, toHour(moment), moment.minute, moment.second);
  const exists = date.getMonth() === month - 1 && date.getDate() === day;
  return exists ? date.getTime() : undefined;
}

/** How often a date does not exist, or is before the previous one. */
function countMistakes(moments: readonly WrittenMoment[], order: Order): number {
  let mistakes = 0;
  let previous = -Infinity;
  for (const moment of moments) {
    const time = toTime(moment, order);
    if (time === undefined || time < previous) mistakes += 1;
    previous = time ?? previous;
  }
  return mistakes;
}

/**
 * A phone writes dates the way its owner is used to, and the export does not tell which way
 * that is. Messages are in the order of time, though, and only one way usually agrees with that.
 */
export function readMoments(moments: readonly WrittenMoment[]): (number | undefined)[] {
  const startsWithYear = moments[0]?.date[0].length === 4;
  // If both are possible, a clock of twelve hours suggests the American way.
  const isAmerican = moments.some(({ half }) => half);
  const likely: readonly Order[] = isAmerican
    ? ['month first', 'day first']
    : ['day first', 'month first'];
  const orders: readonly Order[] = startsWithYear ? ['year first'] : likely;
  const counted = orders.map((order) => ({ order, mistakes: countMistakes(moments, order) }));
  const best = counted.reduce((a, b) => (b.mistakes < a.mistakes ? b : a));
  return moments.map((moment) => toTime(moment, best.order));
}
