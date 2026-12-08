import { bad, handler, ok } from "@/server/api";
import { fearGreedHistory } from "@/server/btc-metrics";
import { MarketDataError } from "@/server/market-data/provider";

/** BTC price beside the Fear & Greed Index, daily (cached on the server). */
export const GET = handler(async (request: Request) => {
  try {
    return ok(await fearGreedHistory(request.signal));
  } catch (error) {
    if (error instanceof MarketDataError) return bad(error.message, 502);
    throw error;
  }
});
