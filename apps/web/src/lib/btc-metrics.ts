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
