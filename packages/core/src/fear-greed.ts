/** A Fear & Greed Index reading (0 extreme fear, 100 extreme greed) beside the day's BTC price. */
export interface FearGreedDay {
  time: number;
  price: number;
  value: number;
}

/**
 * Trailing simple moving average over `length` values: each value with the ones just before
 * it. The first values average what exists so far, so every day keeps a reading.
 */
export function trailingMean(values: readonly number[], length: number): number[] {
  let sum = 0;
  return values.map((value, i) => {
    sum += value - (i >= length ? values[i - length]! : 0);
    return sum / Math.min(i + 1, length);
  });
}
