/** One year's year-to-date ROI. `at` is the day's date placed in 2000, a leap year, so every
 * year shares one calendar axis (1 March is 1 March in every year). */
export interface YtdRoiYear {
  year: number;
  points: { at: number; roi: number }[];
}

export interface YtdRoiAverageDay {
  at: number;
  /** Geometric mean ROI across the years with this calendar day. */
  mean: number;
  /** Standard deviation of their log ROI: a k-σ band is mean × e^(±k·sd). */
  sd: number;
  years: number;
}

/**
 * Year-to-date ROI: each day's price over the year's first price (1 January, or the first day
 * with a price when the history starts later in the year). Days without a usable price are
 * skipped.
 */
export function yearToDateRoi(days: readonly { time: number; price: number }[]): YtdRoiYear[] {
  const years: YtdRoiYear[] = [];
  let base = 0;
  for (const { time, price } of [...days].sort((a, b) => a.time - b.time)) {
    if (!Number.isFinite(price) || price <= 0) continue;
    const date = new Date(time);
    const year = date.getUTCFullYear();
    if (years.at(-1)?.year !== year) {
      years.push({ year, points: [] });
      base = price;
    }
    const at = Date.UTC(2000, date.getUTCMonth(), date.getUTCDate());
    years.at(-1)!.points.push({ at, roi: price / base });
  }
  return years;
}

const JANUARY_1 = Date.UTC(2000, 0, 1);
const FEBRUARY_29 = Date.UTC(2000, 1, 29);

/**
 * The average year: per calendar day, the geometric mean ROI of the given years and the
 * standard deviation of their log ROI. Log space keeps a band around the mean positive and
 * symmetric on a log axis, and stops one 100× year from dragging the average up. So that every
 * day stands on the same years, 29 February (leap years only) and years whose history starts
 * after 1 January are left out.
 */
export function ytdRoiAverage(years: readonly YtdRoiYear[]): YtdRoiAverageDay[] {
  const logs = new Map<number, number[]>();
  for (const { points } of years.filter((y) => y.points[0]?.at === JANUARY_1))
    for (const { at, roi } of points)
      if (at !== FEBRUARY_29) logs.set(at, [...(logs.get(at) ?? []), Math.log(roi)]);
  return [...logs]
    .sort(([a], [b]) => a - b)
    .map(([at, values]) => {
      const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
      const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
      return { at, mean: Math.exp(mean), sd: Math.sqrt(variance), years: values.length };
    });
}
