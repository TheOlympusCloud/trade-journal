/** The 1-2-5 value at or past `value`, up or down: 37,000 rounds down to 20,000. */
export const step125 = (value: number, up: boolean) => {
  if (!(value > 0)) return value;
  const power = 10 ** Math.floor(Math.log10(value));
  const steps = up ? [1, 2, 5, 10] : [10, 5, 2, 1];
  return power * steps.find((step) => (up ? step * power >= value : step * power <= value))!;
};

/** The same UTC day `months` earlier, or that month's last day: 31 March, 1 month → 28 February. */
export const monthsBefore = (time: number, months: number) => {
  const date = new Date(time);
  const year = date.getUTCFullYear(),
    month = date.getUTCMonth() - months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Date.UTC(year, month, Math.min(date.getUTCDate(), lastDay));
};

/**
 * Label values for a log axis from `min` to `max` (ECharts' own log ticks are only powers of
 * ten): 1 to 9 of each power of ten when the range spans under two of them, else 1, 2 and 5.
 */
export const logTicks = (min: number, max: number) => {
  if (!(min > 0) || !(max >= min)) return [];
  const steps = max / min < 100 ? [1, 2, 3, 4, 5, 6, 7, 8, 9] : [1, 2, 5];
  const ticks: number[] = [];
  for (let power = Math.floor(Math.log10(min)); 10 ** power <= max; power += 1)
    for (const step of steps) {
      const value = Number((step * 10 ** power).toPrecision(12));
      if (value >= min && value <= max) ticks.push(value);
    }
  return ticks;
};
