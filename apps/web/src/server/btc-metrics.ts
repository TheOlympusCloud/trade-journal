import {
  mvrvDeviationBands,
  yearToDateRoi,
  type FearGreedDay,
  type MvrvBandDay,
  type YtdRoiYear,
} from "@luxalgo/journal-core";
import { MarketDataError } from "./market-data/provider";
import { array, number, readJson, record } from "./market-data/http";

/** Coin Metrics' community API: free, keyless, daily on-chain metrics. */
const COIN_METRICS = "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics";
const PAGE_SIZE = 10_000;
const MAX_PAGES = 10;
/** Daily data: a reply stays good for hours, and the API allows 10 requests in 6 seconds. */
const TTL_MS = 6 * 3_600_000;

/**
 * Where the MVRV bands' all-time statistics start. Coin Metrics' MVRV begins on 2010-07-18
 * but its first months sit far above Glassnode's (146 on day one: its realized cap starts
 * near zero), which would inflate the standard deviation for good. From 2011 the two agree:
 * at February 2023 this start gives mean 1.81 and σ 0.90, Glassnode published 1.81 and 0.89.
 */
export const MVRV_BANDS_FROM = "2011-01-01";
/** Coin Metrics' BTC price starts on 2010-07-18: one request for all of it serves every chart. */
export const HISTORY_FROM = "2010-01-01";

export interface MvrvBandsResponse {
  source: string;
  from: string;
  /** What the chart draws, to 7 significant digits (the reply is about half the size). */
  days: Pick<MvrvBandDay, "time" | "price" | "realizedPrice" | "bands">[];
}

/** alternative.me's Crypto Fear & Greed Index: free, keyless, daily since 2018-02-01. */
const FEAR_GREED = "https://api.alternative.me/fng/?limit=0&format=json";
const DAY = 86_400_000;

export interface FearGreedResponse {
  source: string;
  /** The index's newest reading, which can be a day ahead of the newest price. */
  latest: { time: number; value: number; label: string };
  days: (FearGreedDay & { label: string })[];
}

export interface YtdRoiResponse {
  source: string;
  years: YtdRoiYear[];
}

const round = (value: number) => Number(value.toPrecision(7));
const btcDaily = (signal?: AbortSignal) =>
  coinMetricsDaily(["PriceUSD", "CapMVRVCur"], HISTORY_FROM, signal);

/**
 * Daily values of Bitcoin metrics from Coin Metrics, from a UTC day on, following the API's
 * pages. A metric missing on a day (the newest day often lacks MVRV) reads as NaN.
 */
export async function coinMetricsDaily(
  metrics: string[],
  from: string,
  signal?: AbortSignal,
): Promise<{ time: number; values: Record<string, number> }[]> {
  const query = new URLSearchParams({
    assets: "btc",
    metrics: metrics.join(","),
    frequency: "1d",
    start_time: from,
    page_size: String(PAGE_SIZE),
  });
  const rows: { time: number; values: Record<string, number> }[] = [];
  let url: string | null = `${COIN_METRICS}?${query}`;
  for (let page = 0; url; page += 1) {
    if (page === MAX_PAGES) throw new MarketDataError("Coin Metrics returned too many pages.");
    const body = record(await readJson(url, {}, signal, { ttlMs: TTL_MS, timeoutMs: 60_000 }));
    for (const item of array(body.data)) {
      const row = record(item);
      const time = Date.parse(`${String(row.time).slice(0, 10)}T00:00:00Z`);
      if (!Number.isFinite(time)) throw new MarketDataError("Coin Metrics returned a bad date.");
      rows.push({ time, values: Object.fromEntries(metrics.map((m) => [m, number(row[m])])) });
    }
    const next = typeof body.next_page_url === "string" ? body.next_page_url : null;
    // Only follow pages on the same API: the reply decides where the server reads next.
    if (next && !next.startsWith(`${COIN_METRICS}?`))
      throw new MarketDataError("Coin Metrics pointed to an unexpected next page.");
    url = next;
  }
  return rows;
}

/**
 * BTC: MVRV Extreme Deviation Pricing Bands, built from Coin Metrics' price and MVRV
 * (`CapMVRVCur`). Realized Price is price / MVRV: the community API has no realized cap.
 */
export async function mvrvBandHistory(signal?: AbortSignal): Promise<MvrvBandsResponse> {
  const from = Date.parse(MVRV_BANDS_FROM);
  const days = mvrvDeviationBands(
    (await btcDaily(signal))
      .filter(({ time }) => time >= from)
      .map(({ time, values }) => ({ time, price: values.PriceUSD!, mvrv: values.CapMVRVCur! })),
  );
  if (!days.length) throw new MarketDataError("Coin Metrics returned no MVRV history.");
  return {
    source: "Coin Metrics",
    from: MVRV_BANDS_FROM,
    days: days.map((day) => ({
      time: day.time,
      price: round(day.price),
      realizedPrice: round(day.realizedPrice),
      bands: day.bands.map(round),
    })),
  };
}

/** BTC Year-To-Date ROI: each year's daily price over its first price, from Coin Metrics. */
export async function ytdRoiHistory(signal?: AbortSignal): Promise<YtdRoiResponse> {
  const years = yearToDateRoi(
    (await btcDaily(signal)).map(({ time, values }) => ({ time, price: values.PriceUSD! })),
  );
  if (!years.length) throw new MarketDataError("Coin Metrics returned no price history.");
  return {
    source: "Coin Metrics",
    years: years.map(({ year, points }) => ({
      year,
      points: points.map(({ at, roi }) => ({ at, roi: round(roi) })),
    })),
  };
}

/**
 * Bitcoin's daily price beside that day's Fear & Greed Index reading. Readings that are not a
 * whole number from 0 to 100 are left out rather than drawn.
 */
export async function fearGreedHistory(signal?: AbortSignal): Promise<FearGreedResponse> {
  const [body, prices] = await Promise.all([
    readJson(FEAR_GREED, {}, signal, { ttlMs: TTL_MS, timeoutMs: 60_000 }),
    btcDaily(signal),
  ]);
  const index = new Map<number, { value: number; label: string }>();
  for (const item of array(record(body).data)) {
    const row = record(item);
    const time = Math.floor((number(row.timestamp) * 1000) / DAY) * DAY;
    const value = number(row.value);
    if (!Number.isSafeInteger(time) || !Number.isInteger(value) || value < 0 || value > 100)
      continue;
    index.set(time, { value, label: String(row.value_classification ?? "").slice(0, 32) });
  }
  if (!index.size) throw new MarketDataError("The Fear & Greed Index returned no readings.");
  const newest = Math.max(...index.keys());
  const days = prices.flatMap(({ time, values }) => {
    const reading = index.get(time);
    const price = values.PriceUSD!;
    return reading && price > 0 ? [{ time, price: round(price), ...reading }] : [];
  });
  if (!days.length)
    throw new MarketDataError("No Fear & Greed reading falls on a day with a Bitcoin price.");
  return {
    source: "alternative.me and Coin Metrics",
    latest: { time: newest, ...index.get(newest)! },
    days,
  };
}
