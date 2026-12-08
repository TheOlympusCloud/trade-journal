/** One day of Bitcoin's spot price (USD) and its MVRV ratio (market cap / realized cap). */
export interface MvrvDay {
  time: number;
  price: number;
  mvrv: number;
}

/** Standard deviations each band sits from the all-time mean MVRV, lowest band first. */
export const MVRV_BAND_SIGMAS = [-1, -0.5, 0, 0.5, 1] as const;

export interface MvrvBandDay extends MvrvDay {
  realizedPrice: number;
  /** All-time mean and (population) standard deviation of MVRV up to and including this day. */
  mean: number;
  std: number;
  /** `(mean + k × std) × realizedPrice` for each k in MVRV_BAND_SIGMAS. */
  bands: number[];
}

/**
 * Realized Price from spot price and MVRV: MVRV is market cap over realized cap, and both
 * caps share the supply, so it is also price over realized price.
 */
export function realizedPriceOf(price: number, mvrv: number): number | null {
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(mvrv) || mvrv <= 0) return null;
  return price / mvrv;
}

/**
 * MVRV Extreme Deviation Pricing Bands: MVRV's expanding (all-time, not rolling) mean and
 * standard deviation, projected into price through the Realized Price. Each day's bands use
 * every day before it and itself. Days without a usable price or MVRV are skipped, so they
 * never enter the statistics.
 */
export function mvrvDeviationBands(days: readonly MvrvDay[]): MvrvBandDay[] {
  const rows: MvrvBandDay[] = [];
  // Welford's running mean and sum of squared deviations: stable over thousands of days.
  let count = 0,
    mean = 0,
    squares = 0;
  for (const day of [...days].sort((a, b) => a.time - b.time)) {
    const realizedPrice = realizedPriceOf(day.price, day.mvrv);
    if (realizedPrice === null) continue;
    count += 1;
    const delta = day.mvrv - mean;
    mean += delta / count;
    squares += delta * (day.mvrv - mean);
    const std = Math.sqrt(squares / count);
    rows.push({
      time: day.time,
      price: day.price,
      mvrv: day.mvrv,
      realizedPrice,
      mean,
      std,
      bands: MVRV_BAND_SIGMAS.map((k) => (mean + k * std) * realizedPrice),
    });
  }
  return rows;
}
