import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMarketTransport, marketTransport } from "../src/server/market-data/transport";
import {
  HISTORY_FROM,
  fearGreedHistory,
  mvrvBandHistory,
  ytdRoiHistory,
} from "../src/server/btc-metrics";
import { logTicks, monthsBefore, step125 } from "../src/lib/btc-metrics";

const API = "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics";
const row = (day: string, price?: string, mvrv?: string) => ({
  asset: "btc",
  time: `${day}T00:00:00.000000000Z`,
  ...(price === undefined ? {} : { PriceUSD: price }),
  ...(mvrv === undefined ? {} : { CapMVRVCur: mvrv }),
});

let pages: Record<string, unknown>;
const calls: URL[] = [];
beforeEach(() => {
  Object.assign(marketTransport, createMarketTransport({ minIntervalMs: 0, limits: {} }));
  calls.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = new URL(input);
      calls.push(url);
      const page =
        url.host === "api.alternative.me"
          ? pages.fng
          : pages[url.searchParams.get("next_page_token") ?? "first"];
      return page ? Response.json(page) : new Response("missing", { status: 404 });
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  marketTransport.clear();
});

describe("MVRV pricing bands from Coin Metrics", () => {
  it("follow every page, derive realized price as price / MVRV, and start at the stats date", async () => {
    pages = {
      first: {
        data: [
          // 2010 is in the shared history but outside the bands' statistics.
          row("2010-12-31", "0.3", "100"),
          row("2011-01-01", "0.75", "3"),
          row("2011-01-02", "0.25", "1"),
        ],
        next_page_url: `${API}?assets=btc&next_page_token=two`,
      },
      two: { data: [row("2011-01-03", "0.5", "2"), row("2011-01-04", "0.5")] },
    };
    const history = await mvrvBandHistory();
    expect(calls[0]!.searchParams.get("start_time")).toBe(HISTORY_FROM);
    expect(calls[0]!.searchParams.get("metrics")).toBe("PriceUSD,CapMVRVCur");
    expect(calls[0]!.searchParams.get("frequency")).toBe("1d");
    expect(calls).toHaveLength(2);
    expect(history.source).toBe("Coin Metrics");
    // The newest day has no MVRV yet: it is left out rather than guessed.
    expect(history.days.map((d) => [d.time, d.realizedPrice])).toEqual([
      [Date.UTC(2011, 0, 1), 0.25],
      [Date.UTC(2011, 0, 2), 0.25],
      [Date.UTC(2011, 0, 3), 0.25],
    ]);
    // Mean MVRV 2 by the third day, priced at a realized price of 0.25; only what the chart draws.
    expect(history.days.at(-1)).toEqual({
      time: Date.UTC(2011, 0, 3),
      price: 0.5,
      realizedPrice: 0.25,
      bands: [expect.any(Number), expect.any(Number), 0.5, expect.any(Number), expect.any(Number)],
    });
  });

  it("are served from the cache on the next request", async () => {
    pages = { first: { data: [row("2011-01-01", "0.3", "3")] } };
    await mvrvBandHistory();
    await mvrvBandHistory();
    expect(calls).toHaveLength(1);
  });

  it("never follow a next page on another host", async () => {
    pages = {
      first: {
        data: [row("2011-01-01", "0.3", "3")],
        next_page_url: "https://example.com/v4/timeseries/asset-metrics?next_page_token=two",
      },
    };
    await expect(mvrvBandHistory()).rejects.toThrow("unexpected next page");
    expect(calls).toHaveLength(1);
  });

  it("report an empty or failed reply instead of drawing nothing", async () => {
    pages = { first: { data: [] } };
    await expect(mvrvBandHistory()).rejects.toThrow("no MVRV history");
    marketTransport.clear();
    pages = {};
    await expect(mvrvBandHistory()).rejects.toThrow("Market data request failed (404)");
  });
});

describe("BTC Year-To-Date ROI", () => {
  it("shares the bands' request and measures each year from its first price", async () => {
    pages = {
      first: {
        data: [
          row("2010-07-18", "0.05", "146"),
          row("2010-12-31", "0.3"),
          row("2011-01-01", "0.3", "3"),
          row("2011-06-08", "30", "7"),
        ],
      },
    };
    await mvrvBandHistory();
    const { source, years } = await ytdRoiHistory();
    expect(calls).toHaveLength(1);
    expect(source).toBe("Coin Metrics");
    expect(years).toEqual([
      {
        year: 2010,
        points: [
          { at: Date.UTC(2000, 6, 18), roi: 1 },
          { at: Date.UTC(2000, 11, 31), roi: 6 },
        ],
      },
      {
        year: 2011,
        points: [
          { at: Date.UTC(2000, 0, 1), roi: 1 },
          { at: Date.UTC(2000, 5, 8), roi: 100 },
        ],
      },
    ]);
  });
});

describe("BTC price by the Fear & Greed Index", () => {
  const reading = (day: string, value: unknown, label = "Fear") => ({
    value,
    value_classification: label,
    timestamp: String(Date.parse(`${day}T00:00:00Z`) / 1000),
  });

  it("puts each day's reading beside that day's price, and keeps the newest reading", async () => {
    pages = {
      first: {
        data: [
          row("2018-01-31", "10000"),
          row("2018-02-01", "9000"),
          row("2018-02-02", "8500"),
          row("2018-02-03", "9100"),
        ],
      },
      fng: {
        data: [
          reading("2018-02-04", "7", "Extreme Fear"),
          reading("2018-02-03", "101"),
          reading("2018-02-02", "15", "Extreme Fear"),
          reading("2018-02-01", "30"),
        ],
      },
    };
    const { latest, days } = await fearGreedHistory();
    expect(latest).toEqual({ time: Date.UTC(2018, 1, 4), value: 7, label: "Extreme Fear" });
    // No reading before 2018-02-01, and 101 is not a reading: both days are left out.
    expect(days).toEqual([
      { time: Date.UTC(2018, 1, 1), price: 9000, value: 30, label: "Fear" },
      { time: Date.UTC(2018, 1, 2), price: 8500, value: 15, label: "Extreme Fear" },
    ]);
  });

  it("reports an index with no readings, or none beside a price", async () => {
    pages = {
      first: { data: [row("2018-02-01", "9000")] },
      fng: { data: [reading("2018-02-01", "x")] },
    };
    await expect(fearGreedHistory()).rejects.toThrow("no readings");
    // Readings, but none on a day with a price: an error, not an empty chart.
    marketTransport.clear();
    pages = {
      first: { data: [row("2018-02-01", "9000")] },
      fng: { data: [reading("2019-01-01", "50")] },
    };
    await expect(fearGreedHistory()).rejects.toThrow("No Fear & Greed reading falls on a day");
  });
});

describe("the log price axis", () => {
  it("ends on round 1-2-5 values just past the visible prices", () => {
    expect(step125(166_000, true)).toBe(200_000);
    expect(step125(37_000, false)).toBe(20_000);
    expect(step125(100_000, true)).toBe(100_000);
    expect(step125(0.3, true)).toBe(0.5);
    expect(step125(0.0859, false)).toBe(0.05);
    expect(step125(0, false)).toBe(0);
  });
});

it("sends prices to 7 significant digits", async () => {
  pages = { first: { data: [row("2026-12-07", "47682.1211546406", "0.923135326722314214")] } };
  const [day] = (await mvrvBandHistory()).days;
  expect(day!.price).toBe(47682.12);
  expect(day!.realizedPrice).toBe(51652.36);
});

describe("log axis labels", () => {
  it("label 1 to 9 of each power of ten in a short range, and 1, 2 and 5 in a long one", () => {
    expect(logTicks(0.25, 1.2)).toEqual([0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]);
    expect(logTicks(0.2, 120)).toEqual([0.2, 0.5, 1, 2, 5, 10, 20, 50, 100]);
    expect(logTicks(0, 1)).toEqual([]);
  });
});

describe("the range presets", () => {
  const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d);

  it("go back whole months, ending on the last day of a shorter month", () => {
    expect(monthsBefore(day(2026, 12, 7), 1)).toBe(day(2026, 11, 7));
    expect(monthsBefore(day(2026, 3, 31), 1)).toBe(day(2026, 2, 28));
    expect(monthsBefore(day(2024, 3, 31), 1)).toBe(day(2024, 2, 29));
    expect(monthsBefore(day(2024, 2, 29), 12)).toBe(day(2023, 2, 28));
    expect(monthsBefore(day(2026, 5, 31), 6)).toBe(day(2025, 11, 30));
    expect(monthsBefore(day(2026, 1, 15), 48)).toBe(day(2022, 1, 15));
  });
});
