import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMarketTransport, marketTransport } from "../src/server/market-data/transport";
import { MVRV_BANDS_FROM, mvrvBandHistory } from "../src/server/btc-metrics";
import { monthsBefore, step125 } from "../src/lib/btc-metrics";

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
      const page = pages[url.searchParams.get("next_page_token") ?? "first"];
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
        data: [row("2011-01-01", "0.75", "3"), row("2011-01-02", "0.25", "1")],
        next_page_url: `${API}?assets=btc&next_page_token=two`,
      },
      two: { data: [row("2011-01-03", "0.5", "2"), row("2011-01-04", "0.5")] },
    };
    const history = await mvrvBandHistory();
    expect(calls[0]!.searchParams.get("start_time")).toBe(MVRV_BANDS_FROM);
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
