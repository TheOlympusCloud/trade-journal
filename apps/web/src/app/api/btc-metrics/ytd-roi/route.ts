import { bad, handler, ok } from "@/server/api";
import { ytdRoiHistory } from "@/server/btc-metrics";
import { MarketDataError } from "@/server/market-data/provider";

/** BTC Year-To-Date ROI per year, daily, from Coin Metrics (cached on the server). */
export const GET = handler(async (request: Request) => {
  try {
    return ok(await ytdRoiHistory(request.signal));
  } catch (error) {
    if (error instanceof MarketDataError) return bad(error.message, 502);
    throw error;
  }
});
