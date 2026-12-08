# BTC metrics

**BTC metrics** (sidebar) holds Bitcoin on-chain charts, one card each. It needs no key and no
setting: the server reads the daily data from the
[Coin Metrics community API](https://docs.coinmetrics.io/api/v4/) and keeps each reply for six
hours.

## MVRV Extreme Deviation Pricing Bands

A copy of Glassnode's
[BTC: MVRV Extreme Deviation Pricing Bands](https://studio.glassnode.com/charts/mvrv-pricingbands-deviation?a=BTC):
spot price (grey), Realized Price (purple) and five pricing bands on one log price axis, in
Glassnode's colors (-1σ blue, -0.5σ green, mean yellow, +0.5σ orange, +1σ red).

Each band is the MVRV ratio's expanding (all-time, not rolling) mean plus k of its expanding
standard deviation, priced through the Realized Price:

```
Band_k = (cummean(MVRV) + k × cumstd(MVRV)) × Realized Price,  k ∈ {-1, -0.5, 0, +0.5, +1}
```

Each day's statistics include every day before it and the day itself; the standard deviation is
the population one. The math is `mvrvDeviationBands` in `packages/core/src/mvrv-bands.ts`.

**Data.** MVRV is Coin Metrics' `CapMVRVCur`. The community API has no realized cap, so the
Realized Price is `PriceUSD / CapMVRVCur` (MVRV is market cap over realized cap, and both share
the supply). Coin Metrics' realized cap differs slightly from Glassnode's, so the levels can
differ a little; the shape and the way price moves through the bands match.

**Start date: 2011-01-01.** Coin Metrics' MVRV starts on 2010-07-18, but its first months sit far
above Glassnode's (146 on the first day, still above 7 a month later) because its realized cap
starts near zero. Counted in an all-time standard deviation, those days would inflate it for
good (σ 2.76 instead of about 0.9 in 2023, which pushes the -1σ band below zero). From 2011 the
two sources agree: at February 2023 this start gives a mean of 1.81 and σ 0.90, where Glassnode's
published chart shows 1.81 and 0.89. The chart and the statistics both start on that day
(`MVRV_BANDS_FROM` in `apps/web/src/server/btc-metrics.ts`).

**On the chart.** Click a legend entry to hide or show its line. The range buttons (1M to 4Y,
All), the mouse wheel and the slider under the chart choose the dates; **Log** and **Linear**
switch the price scale and keep the dates and hidden lines. The tooltip lists every visible
line's value for the day under the pointer.

## Year-To-Date ROI

After Into The Cryptoverse's **BTC Year-To-Date ROI**: each year's daily price over its price on
1 January, all years on one calendar (dates placed in 2000, a leap year, so 1 March lines up with
1 March). 1 is flat for the year, 0.5 down 50%, 2 up 100%. 2010 counts from its first price, on
18 July. The current year is the thick orange line; earlier years are purples, each labelled at
its end. "Latest value" is the current year's last ROI.

- **Start year** chooses the first year drawn (2010 by default, as on Into The Cryptoverse).
- **Add average** draws the average of the years shown before the current one: the geometric
  mean of their ROI for each calendar day. A plain average would follow the 2011 and 2013 runs
  (about 100×) and could not be drawn below zero on a log axis. 29 February and a year whose
  history starts after 1 January (2010) are left out of it, so every day of the average stands on
  the same years.
- **Standard deviation** adds bands at the average × e^(±k·σ), σ being the standard deviation of
  those years' log ROI, k the **SD multiplier**.
- **Linear** or **Logarithmic** sets the ROI scale; the log axis labels round values (0.3, 0.4 …
  1, 2, 5) between round ends, fitted to the lines in view.
- Click years in the legend to hide them; **All** shows every year and **Invert** swaps shown
  and hidden (hide 2018 and 2026, then Invert, to compare just those two). Hidden years stay
  hidden when a control redraws the chart.

The math is `yearToDateRoi` and `ytdRoiAverage` in `packages/core/src/ytd-roi.ts`. It uses the
same Coin Metrics reply as the MVRV bands (`PriceUSD`, all history from 2010).

## Price color coded by the Fear & Greed Index

After Into The Cryptoverse's **Bitcoin Price Color Coded By The Fear And Greed Index**: each
day's BTC price (a dot) in the color of that day's
[Crypto Fear & Greed Index](https://alternative.me/crypto/fear-and-greed-index/) reading, in ten
buckets from red (0–10, extreme fear) to teal (90–100, extreme greed). The badge shows the
index's newest reading, which can be a day ahead of the newest price. The index starts on
2018-02-01, so the chart does too.

- **Color-coded**, **Raw values** (the index itself, 0–100, in the same colors) or **Both**, one
  above the other with a shared date axis.
- **Moving average** (none, 7, 14, 30 or 90 days) colors each day by the trailing average of its
  readings (`trailingMean` in `packages/core/src/fear-greed.ts`).
- **Linear** or **Logarithmic** price scale; the wheel and the slider choose the dates.
- Click a bucket in the legend to grey out its days. The zoom and hidden buckets stay when a
  control redraws the chart.

The index comes from alternative.me's free, keyless API
(`https://api.alternative.me/fng/?limit=0`), cached for six hours like the Coin Metrics data,
and each reading is matched to the same UTC day's Coin Metrics price. Readings that are not a
whole number from 0 to 100 are left out.

## Adding a chart

`coinMetricsDaily(metrics, from)` in `server/btc-metrics.ts` reads any daily BTC metrics of the
community API, following its pages. A new chart is a pure function in `packages/core` with its
test, a route under `app/api/btc-metrics/`, and a card on `app/btc-metrics/page.tsx`.
