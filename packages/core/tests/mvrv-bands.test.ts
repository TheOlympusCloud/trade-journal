import { describe, expect, it } from "vitest";
import { MVRV_BAND_SIGMAS, mvrvDeviationBands, realizedPriceOf } from "../src";

const DAY = 86_400_000;
const days = (mvrvs: number[], price = 100) =>
  mvrvs.map((mvrv, i) => ({ time: i * DAY, price, mvrv }));

describe("realized price", () => {
  it("is spot price divided by MVRV (market cap over realized cap, per coin)", () => {
    expect(realizedPriceOf(50_000, 2)).toBe(25_000);
    // Below 1, holders sit at a loss: realized price is above spot.
    expect(realizedPriceOf(46_000, 0.92)).toBeCloseTo(50_000, 6);
  });

  it("has no value without a usable MVRV or price", () => {
    for (const [price, mvrv] of [
      [100, 0],
      [100, -1],
      [100, NaN],
      [0, 2],
      [NaN, 2],
      [Infinity, 2],
    ])
      expect(realizedPriceOf(price!, mvrv!)).toBeNull();
  });
});

describe("MVRV deviation bands", () => {
  it("are the expanding mean and standard deviation of MVRV, priced in realized price", () => {
    const rows = mvrvDeviationBands(days([1, 3, 2]));
    // Day 1: mean 1, σ 0. Day 2: mean 2, σ 1. Day 3: mean 2, σ √(2/3).
    expect(rows.map((r) => r.mean)).toEqual([1, 2, 2]);
    expect(rows.map((r) => r.std)).toEqual([0, 1, Math.sqrt(2 / 3)]);
    const third = rows[2]!;
    expect(third.realizedPrice).toBe(50);
    const sigma = Math.sqrt(2 / 3);
    expect(third.bands).toEqual(MVRV_BAND_SIGMAS.map((k) => (2 + k * sigma) * 50));
  });

  it("orders the bands -1σ, -0.5σ, mean, +0.5σ, +1σ", () => {
    expect(MVRV_BAND_SIGMAS).toEqual([-1, -0.5, 0, 0.5, 1]);
    const { bands } = mvrvDeviationBands(days([1, 2, 4, 3]))[3]!;
    expect([...bands].sort((a, b) => a - b)).toEqual(bands);
  });

  it("use all history so far, never a rolling window", () => {
    const series = [5, 1, 1, 1, 1, 1, 1, 1, 1, 1];
    const last = mvrvDeviationBands(days(series)).at(-1)!;
    // The early 5 still counts ten days later.
    expect(last.mean).toBeCloseTo(1.4, 12);
    const variance = series.reduce((sum, x) => sum + (x - 1.4) ** 2, 0) / series.length;
    expect(last.std).toBeCloseTo(Math.sqrt(variance), 12);
  });

  it("match a direct calculation over a long, noisy history", () => {
    const series = Array.from({ length: 6000 }, (_, i) => 1.8 + Math.sin(i / 90) + (i % 7) / 10);
    const rows = mvrvDeviationBands(days(series));
    for (const i of [0, 1, 364, 2999, 5999]) {
      const seen = series.slice(0, i + 1);
      const mean = seen.reduce((a, b) => a + b, 0) / seen.length;
      const std = Math.sqrt(seen.reduce((a, b) => a + (b - mean) ** 2, 0) / seen.length);
      expect(rows[i]!.mean).toBeCloseTo(mean, 9);
      expect(rows[i]!.std).toBeCloseTo(std, 9);
    }
  });

  it("sort the days by time and skip ones without a usable price or MVRV", () => {
    const rows = mvrvDeviationBands([
      { time: 2 * DAY, price: 300, mvrv: 3 },
      { time: 0, price: 100, mvrv: 1 },
      { time: DAY, price: 100, mvrv: NaN },
      { time: 3 * DAY, price: 0, mvrv: 2 },
    ]);
    expect(rows.map((r) => [r.time, r.price, r.realizedPrice])).toEqual([
      [0, 100, 100],
      [2 * DAY, 300, 100],
    ]);
    expect(rows[1]!.mean).toBe(2);
  });

  it("are empty without history", () => {
    expect(mvrvDeviationBands([])).toEqual([]);
  });
});
