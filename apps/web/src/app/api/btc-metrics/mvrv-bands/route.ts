import { bad, handler, ok } from "@/server/api";
import { mvrvBandHistory } from "@/server/btc-metrics";
import { MarketDataError } from "@/server/market-data/provider";

/** BTC: MVRV Extreme Deviation Pricing Bands, daily, from Coin Metrics (cached on the server). */
export const GET = handler(async (request: Request) => {
  try {
    return ok(await mvrvBandHistory(request.signal));
  } catch (error) {
    if (error instanceof MarketDataError) return bad(error.message, 502);
    throw error;
  }
});
