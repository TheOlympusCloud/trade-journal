"use client";

import Link from "next/link";
import { Fragment, Suspense, useState, type ReactNode } from "react";
import type {
  CalendarMonth,
  DayStats,
  EdgeScore,
  EquityPoint,
  TradeMetrics,
} from "@luxalgo/journal-core";
import { dayKeyOf, relativeDrawdownCurve } from "@luxalgo/journal-core";
import { CurrencyNotice } from "@/components/currency-notice";
import type { CurrencyScope } from "@/lib/currencies";
import { CalendarPnl } from "@/components/calendar-pnl";
import { DailyBars } from "@/components/charts/daily-bars";
import { EdgeRadar } from "@/components/charts/edge-radar";
import { EquityArea } from "@/components/charts/equity-area";
import { Gauge } from "@/components/charts/gauge";
import { RelativeDrawdownBars } from "@/components/charts/relative-drawdown-bars";
import { TimeHeatmap } from "@/components/charts/time-heatmap";
import {
  ArrowUpDown,
  CalendarCheck2,
  CircleDollarSign,
  Flame,
  Scale,
  Sigma,
  Target,
  Timer,
  TrendingDown,
  Trophy,
} from "lucide-react";
import { FilterBar, useFilters } from "@/components/filter-bar";
import { useI18n } from "@/components/i18n";
import { AddTradeDialog } from "@/components/add-trade-dialog";
import { DashboardLayout } from "@/components/dashboard-layout";
import { MonetaryValue } from "@/components/privacy";
import { Pnl } from "@/components/pnl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HelpHint, Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { postJson, useApi } from "@/lib/use-api";
import type { CalendarPnlPoint } from "@/lib/calendar-insights";
import { cn, fmtDuration, fmtMoney, fmtNumber, fmtPercent } from "@/lib/utils";

interface Bucket {
  key: string;
  trades: number;
  netPnl: number;
  winRate: number | null;
}

interface StatsPayload {
  timeZone: string;
  metrics: TradeMetrics | null;
  currencyScope: CurrencyScope;
  currencyGroups: { currency: string; metrics: TradeMetrics }[];
  initialBalance: number;
  edgeScore: EdgeScore | null;
  days: DayStats[];
  dailyCumulative: EquityPoint[];
  calendar: CalendarMonth;
  calendarCurrencies: string[];
  runningPnl: Record<string, CalendarPnlPoint[]>;
  buckets: Record<"symbol" | "weekday" | "hour" | "duration" | "direction", Bucket[]>;
  openPositions: {
    key: string;
    symbol: string;
    direction: string;
    openedAt: string;
    quantity: number;
    avgEntry: number;
    currency: string;
  }[];
  recentTrades: {
    key: string;
    symbol: string;
    closedAt: string;
    netPnl: number;
    currency: string;
    status: string;
  }[];
}

export default function DashboardPage() {
  return (
    <Suspense>
      <Dashboard />
    </Suspense>
  );
}

function Dashboard() {
  const { t } = useI18n();
  const { query } = useFilters();
  const { data, loading, error, refresh } = useApi<StatsPayload>(`/api/stats?${query}`);

  return (
    <>
      <FilterBar title={t("Dashboard")} actions={<AddTradeDialog onSaved={refresh} />} />
      <DashboardContent
        data={data}
        loading={loading}
        error={error}
        refresh={refresh}
        query={query}
      />
    </>
  );
}

function DashboardContent({
  data,
  loading,
  error,
  refresh,
  query,
}: {
  data: StatsPayload | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
  query: string;
}) {
  const { t, tn, tx, intl } = useI18n();
  if (loading && !data) return <DashboardSkeleton />;
  if (!data)
    return (
      <div>
        <div className="space-y-3 p-4">
          <p role="alert" className="text-sm text-destructive">
            {error ?? t("Could not load the dashboard.")}
          </p>
          <button
            type="button"
            className="rounded-md border px-3 py-2 text-sm hover:bg-accent"
            onClick={refresh}
          >
            {t("Try again")}
          </button>
        </div>
      </div>
    );
  if (!data.currencyScope.monetary) {
    const closed = data.currencyGroups.reduce((sum, group) => sum + group.metrics.closedTrades, 0);
    const wins = data.currencyGroups.reduce((sum, group) => sum + group.metrics.wins, 0);
    return (
      <>
        <CurrencyNotice scope={data.currencyScope} />
        <div className="grid gap-3 p-4 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{t("All accounts")}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              {t("{trades} · {rate} trade win rate", {
                trades: tn(closed, "{count} closed trade", "{count} closed trades"),
                rate: closed ? fmtPercent(wins / closed) : "–",
              })}
            </CardContent>
          </Card>
          {data.currencyGroups.map((group) => (
            <Card key={group.currency}>
              <CardHeader>
                <CardTitle>{t("{currency} accounts", { currency: group.currency })}</CardTitle>
              </CardHeader>
              <CardContent>
                <Pnl
                  value={group.metrics.netPnl}
                  currency={group.currency}
                  className="text-2xl font-semibold"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("{trades} · {rate} trade win rate", {
                    trades: tn(
                      group.metrics.closedTrades,
                      "{count} closed trade",
                      "{count} closed trades",
                    ),
                    rate: fmtPercent(group.metrics.winRate),
                  })}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </>
    );
  }
  const { metrics: m, edgeScore } = data;
  if (!m || !edgeScore) return null;
  const currency = data.currencyScope.currency ?? "USD";

  if (m.totalTrades === 0)
    return query ? (
      <div>
        <p className="p-12 text-center text-sm text-muted-foreground">
          {t("No trades match these filters. Clear or adjust Filters to see more results.")}
        </p>
      </div>
    ) : (
      <EmptyState />
    );
  // Momentum: net P&L of the last 7 calendar days (today included, in the journal's
  // timezone) vs the 7 before them. Hidden when either window has no trading days.
  const weekDelta = (() => {
    const today = Date.parse(`${dayKeyOf(new Date().toISOString(), data.timeZone)}T00:00:00Z`);
    let last = 0;
    let prior = 0;
    let lastDays = 0;
    let priorDays = 0;
    for (const day of data.days) {
      const ageDays = Math.round((today - Date.parse(`${day.date}T00:00:00Z`)) / 86_400_000);
      if (ageDays < 7) {
        last += day.netPnl;
        lastDays++;
      } else if (ageDays < 14) {
        prior += day.netPnl;
        priorDays++;
      }
    }
    return lastDays > 0 && priorDays > 0 ? last - prior : null;
  })();
  const bestDay = data.days.length
    ? data.days.reduce((a, b) => (b.netPnl > a.netPnl ? b : a))
    : null;
  const worstDay = data.days.length
    ? data.days.reduce((a, b) => (b.netPnl < a.netPnl ? b : a))
    : null;

  return (
    <>
      <CurrencyNotice scope={data.currencyScope} />
      <DashboardLayout
        widgets={[
          {
            id: "widget-0",
            label: "Net P&L",
            size: "small",
            layoutGroup: "summary",
            content: (
              <Card className="h-full">
                <StatHeader
                  title={t("Net P&L")}
                  icon={CircleDollarSign}
                  hint={t("Realized profit and loss net of fees, over the selected range.")}
                />
                <CardContent>
                  <Pnl
                    currency={currency}
                    value={m.netPnl}
                    className="text-3xl font-semibold tracking-tight"
                  />
                  {weekDelta !== null && (
                    <div
                      className={cn(
                        "mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
                        weekDelta >= 0 ? "bg-profit/10 text-profit" : "bg-loss/10 text-loss",
                      )}
                    >
                      {weekDelta >= 0 ? "▲" : "▼"}{" "}
                      {withNodes(t("{amount} vs prior 7d"), {
                        amount: (
                          <MonetaryValue>
                            {fmtMoney(Math.abs(weekDelta), currency).replace("+", "")}
                          </MonetaryValue>
                        ),
                      })}
                    </div>
                  )}
                  <div className="mt-1 text-xs text-muted-foreground">
                    {withNodes(
                      tn(
                        m.closedTrades,
                        "{count} closed trade · {fees} fees",
                        "{count} closed trades · {fees} fees",
                      ),
                      { fees: <MonetaryValue>{fmtMoney(m.fees, currency)}</MonetaryValue> },
                    )}
                  </div>
                </CardContent>
              </Card>
            ),
          },
          {
            id: "widget-1",
            label: "Trade win %",
            size: "small",
            layoutGroup: "summary",
            content: (
              <Card className="h-full">
                <StatHeader
                  title={t("Trade win %")}
                  icon={Target}
                  hint={t("Winning trades divided by all closed trades, including breakevens.")}
                />
                <CardContent className="flex items-center justify-between gap-2">
                  <Gauge value={m.winRate} label={t("Trade win rate")} />
                  <div className="space-y-0.5 text-xs text-muted-foreground">
                    <div>{t("{count} W", { count: m.wins })}</div>
                    <div>{t("{count} BE", { count: m.breakevens })}</div>
                    <div>{t("{count} L", { count: m.losses })}</div>
                  </div>
                </CardContent>
              </Card>
            ),
          },
          {
            id: "widget-2",
            label: "Profit factor",
            size: "small",
            layoutGroup: "summary",
            content: (
              <Card className="h-full">
                <StatHeader
                  title={t("Profit factor")}
                  icon={Scale}
                  hint={t("Gross profit ÷ gross loss. Above 1 means the wins outweigh the losses.")}
                />
                <CardContent>
                  <div className="text-3xl font-semibold tracking-tight tnum">
                    {m.profitFactorIsInfinite
                      ? "∞"
                      : m.profitFactor === null
                        ? "–"
                        : fmtNumber(m.profitFactor)}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {t("gross profit ÷ gross loss")}
                  </div>
                </CardContent>
              </Card>
            ),
          },
          {
            id: "widget-3",
            label: "Day win %",
            size: "small",
            layoutGroup: "summary",
            content: (
              <Card className="h-full">
                <StatHeader
                  title={t("Day win %")}
                  icon={CalendarCheck2}
                  hint={t("Green trading days ÷ all trading days in the selected range.")}
                />
                <CardContent className="flex items-center justify-between gap-2">
                  <Gauge value={m.dayWinRate} label={t("Day win rate")} />
                  <div className="text-xs text-muted-foreground">
                    {tn(m.tradingDays, "{count} day", "{count} days")}
                  </div>
                </CardContent>
              </Card>
            ),
          },
          {
            id: "widget-4",
            label: "Avg win / loss",
            size: "small",
            layoutGroup: "summary",
            content: (
              <Card className="h-full">
                <StatHeader
                  title={t("Avg win / loss")}
                  icon={ArrowUpDown}
                  hint={t(
                    "Average winning trade ÷ average losing trade. The bar shows the two to scale.",
                  )}
                />
                <CardContent>
                  <div className="text-3xl font-semibold tracking-tight tnum">
                    {m.avgWinLossRatio === null ? "–" : fmtNumber(m.avgWinLossRatio)}
                  </div>
                  {m.avgWin !== null && m.avgLoss !== null && m.avgWin + m.avgLoss > 0 && (
                    <div
                      className="journal-progress-visual mt-2 flex h-1.5 gap-0.5"
                      role="img"
                      aria-label={t("Average win vs average loss, to scale")}
                    >
                      <span
                        className="rounded-full bg-profit"
                        style={{
                          width: `${((m.avgWin / (m.avgWin + m.avgLoss)) * 100).toFixed(1)}%`,
                        }}
                      />
                      <span className="flex-1 rounded-full bg-loss" />
                    </div>
                  )}
                  <div className="mt-1 text-xs text-muted-foreground">
                    {withNodes(t("{win} avg win · {loss} avg loss"), {
                      win: (
                        <span className="text-profit">
                          {m.avgWin === null ? (
                            "–"
                          ) : (
                            <MonetaryValue>{fmtMoney(m.avgWin, currency)}</MonetaryValue>
                          )}
                        </span>
                      ),
                      loss: (
                        <span className="text-loss">
                          {m.avgLoss === null ? (
                            "–"
                          ) : (
                            <MonetaryValue>{fmtMoney(-m.avgLoss, currency)}</MonetaryValue>
                          )}
                        </span>
                      ),
                    })}
                  </div>
                </CardContent>
              </Card>
            ),
          },
          {
            id: "widget-5",
            label: "Edge Score",
            size: "medium",
            layoutGroup: "visuals",
            content: (
              <Card className="dashboard-visual-card h-full">
                <CardHeader className="flex-row items-center justify-between">
                  <div className="flex min-w-0 items-center gap-1">
                    <CardTitle>Edge Score</CardTitle>
                    <HelpHint heading="Edge Score">
                      {t(
                        "A 0–100 score combining win rate, profit factor, average win/loss, drawdown, recovery, and consistency. Requires at least five closed trades.",
                      )}
                    </HelpHint>
                  </div>
                  <span className="text-2xl font-semibold tracking-tight tnum">
                    {edgeScore.score === null ? (
                      "–"
                    ) : (
                      <span className="text-brand">{edgeScore.score}</span>
                    )}
                    <span className="text-xs text-muted-foreground"> /100</span>
                  </span>
                </CardHeader>
                <CardContent className="dashboard-visual-card-content">
                  {edgeScore.score === null ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      {withNodes(t("Needs 5+ closed trades. The formula is open: {link}."), {
                        link: (
                          <a
                            className="underline"
                            href="https://github.com/TheOlympusCloud/trade-journal/blob/main/docs/edge-score.md"
                            target="_blank"
                            rel="noreferrer"
                          >
                            {t("read it")}
                          </a>
                        ),
                      })}
                    </p>
                  ) : (
                    <EdgeRadar components={edgeScore.components} height="100%" />
                  )}
                </CardContent>
              </Card>
            ),
          },
          {
            id: "widget-6",
            label: "Cumulative P&L",
            size: "medium",
            layoutGroup: "visuals",
            content: (
              <Card className="dashboard-visual-card h-full">
                <CardHeader className="flex-row items-center justify-between">
                  <CardTitle>{t("Daily net cumulative P&L")}</CardTitle>
                  <HelpHint heading={t("Cumulative P&L")}>
                    {t(
                      "Running total of net profit and loss over the selected period. The drawdown bars below show declines from the running equity peak.",
                    )}
                  </HelpHint>
                </CardHeader>
                <CardContent>
                  <EquityArea
                    currency={currency}
                    data={data.dailyCumulative.map((p) => ({ t: p.t, cumNetPnl: p.cumNetPnl }))}
                  />
                  <RelativeDrawdownBars
                    data={relativeDrawdownCurve(data.dailyCumulative, data.initialBalance)}
                  />
                </CardContent>
              </Card>
            ),
          },
          {
            id: "widget-7",
            label: "Daily P&L",
            size: "medium",
            layoutGroup: "visuals",
            content: (
              <Card className="dashboard-visual-card h-full">
                <CardHeader className="flex-row items-center justify-between">
                  <CardTitle>{t("Net daily P&L")}</CardTitle>
                  <HelpHint heading={t("Daily P&L")}>
                    {t(
                      "Net profit or loss for each trading day. Bars above zero are profitable; bars below zero are losses.",
                    )}
                  </HelpHint>
                </CardHeader>
                <CardContent className="dashboard-visual-card-content">
                  <DailyBars
                    currency={currency}
                    data={data.days.map((d) => ({ date: d.date, netPnl: d.netPnl }))}
                    height="100%"
                  />
                </CardContent>
              </Card>
            ),
          },
          {
            id: "widget-8",
            label: "Calendar",
            size: "wide",
            layoutGroup: "detail",
            content: (
              <Card className="h-full">
                <CardHeader className="flex-row items-center justify-between">
                  <CardTitle>
                    {new Date(Date.UTC(data.calendar.year, data.calendar.month - 1)).toLocaleString(
                      intl,
                      { month: "long", year: "numeric", timeZone: "UTC" },
                    )}
                  </CardTitle>
                  <Link
                    href={`/calendar?${query}`}
                    className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                  >
                    {t("Full calendar")}
                  </Link>
                </CardHeader>
                <CardContent>
                  <CalendarPnl
                    calendar={data.calendar}
                    runningPnl={data.runningPnl}
                    currency={data.calendarCurrencies[0] ?? "USD"}
                    monetary={data.calendarCurrencies.length <= 1}
                  />
                </CardContent>
              </Card>
            ),
          },
          {
            id: "widget-9",
            label: "Activity",
            size: "medium",
            layoutGroup: "detail",
            content: (
              <Card className="h-full">
                <CardHeader>
                  <CardTitle>{t("Activity")}</CardTitle>
                </CardHeader>
                <CardContent>
                  <Tabs defaultValue="recent">
                    <TabsList className="h-8">
                      <TabsTrigger value="recent" className="text-xs">
                        {t("Recent trades")}
                      </TabsTrigger>
                      <TabsTrigger value="open" className="text-xs">
                        {t("Open positions")}
                      </TabsTrigger>
                    </TabsList>
                    <TabsContent value="recent" className="space-y-1">
                      {data.recentTrades.length === 0 && (
                        <Empty label={t("No closed trades yet")} />
                      )}
                      {data.recentTrades.map((trade) => (
                        <Link
                          key={trade.key}
                          href={`/trades/${encodeURIComponent(trade.key)}?${query}`}
                          className="dashboard-activity-row flex items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-accent/60"
                        >
                          <span className="flex items-center gap-2">
                            <Badge
                              variant={
                                trade.status === "win"
                                  ? "profit"
                                  : trade.status === "loss"
                                    ? "loss"
                                    : "secondary"
                              }
                            >
                              {statusLabel(trade.status, tx).toUpperCase()}
                            </Badge>
                            {trade.symbol}
                          </span>
                          <span className="dashboard-activity-detail flex items-center">
                            <span className="text-xs text-muted-foreground">
                              {trade.closedAt && dayKeyOf(trade.closedAt, data.timeZone)}
                            </span>
                            <Pnl value={trade.netPnl} currency={trade.currency} />
                          </span>
                        </Link>
                      ))}
                    </TabsContent>
                    <TabsContent value="open" className="space-y-1">
                      {data.openPositions.length === 0 && (
                        <Empty label={t("Flat: no open positions")} />
                      )}
                      {data.openPositions.map((position) => (
                        <div
                          key={position.key}
                          className="dashboard-activity-row flex items-center justify-between rounded-md px-2 py-1.5 text-sm"
                        >
                          <span className="flex items-center gap-2">
                            <Badge variant="secondary">
                              {directionLabel(position.direction, t).toUpperCase()}
                            </Badge>
                            {position.symbol}
                          </span>
                          <span className="tnum text-xs text-muted-foreground">
                            {fmtNumber(position.quantity, 4)} @{" "}
                            <MonetaryValue>
                              {fmtNumber(position.avgEntry)} {position.currency}
                            </MonetaryValue>
                          </span>
                        </div>
                      ))}
                    </TabsContent>
                  </Tabs>
                </CardContent>
              </Card>
            ),
          },
          {
            id: "widget-10",
            label: "Max drawdown",
            size: "small",
            layoutGroup: "secondary",
            content: (
              <Card className="h-full">
                <StatHeader
                  title={t("Max drawdown")}
                  icon={TrendingDown}
                  hint={t("Largest peak-to-trough drop of the cumulative P&L curve.")}
                />
                <CardContent>
                  <div className="text-xl font-semibold tnum text-loss">
                    <MonetaryValue>{fmtMoney(-m.maxDrawdown, currency)}</MonetaryValue>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {m.maxDrawdownPct === null
                      ? t("set an initial balance for %")
                      : fmtPercent(m.maxDrawdownPct)}
                    {m.recoveryFactor !== null &&
                      ` · ${t("recovery {value}x", { value: fmtNumber(m.recoveryFactor) })}`}
                  </div>
                </CardContent>
              </Card>
            ),
          },
          {
            id: "widget-11",
            label: "Streaks",
            size: "small",
            layoutGroup: "secondary",
            content: (
              <Card className="h-full">
                <StatHeader
                  title={t("Streaks")}
                  icon={Flame}
                  hint={t(
                    "Current run of consecutive wins (W) or losses (L), with the best and worst runs.",
                  )}
                />
                <CardContent>
                  <div className="text-xl font-semibold tnum">
                    {m.currentStreak > 0
                      ? t("{count}W", { count: m.currentStreak })
                      : m.currentStreak < 0
                        ? t("{count}L", { count: -m.currentStreak })
                        : "–"}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {t("best {best}W · worst {worst}L", {
                      best: m.maxWinStreak,
                      worst: m.maxLossStreak,
                    })}
                  </div>
                </CardContent>
              </Card>
            ),
          },
          {
            id: "widget-12",
            label: "Expectancy / trade",
            size: "small",
            layoutGroup: "secondary",
            content: (
              <Card className="h-full">
                <StatHeader
                  title={t("Expectancy / trade")}
                  icon={Sigma}
                  hint={t(
                    "Average net P&L per closed trade: what one more trade is worth on your numbers.",
                  )}
                />
                <CardContent>
                  {m.expectancy === null ? (
                    "–"
                  ) : (
                    <Pnl
                      currency={currency}
                      value={m.expectancy}
                      className="text-xl font-semibold"
                    />
                  )}
                  <div className="mt-1 text-xs text-muted-foreground">
                    {m.avgRealizedR !== null && m.tradesWithRisk > 0
                      ? tn(
                          m.tradesWithRisk,
                          "avg {r}R over {count} risk-tagged trade",
                          "avg {r}R over {count} risk-tagged trades",
                          { r: fmtNumber(m.avgRealizedR) },
                        )
                      : t("tag stop-losses to unlock R multiples")}
                  </div>
                </CardContent>
              </Card>
            ),
          },
          {
            id: "widget-13",
            label: "Avg duration",
            size: "small",
            layoutGroup: "secondary",
            content: (
              <Card className="h-full">
                <StatHeader
                  title={t("Avg duration")}
                  icon={Timer}
                  hint={t("Average time from first entry fill to final exit.")}
                />
                <CardContent>
                  <div className="text-xl font-semibold tnum">{fmtDuration(m.avgDurationMs)}</div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {t("winners vs losers in Reports")}
                  </div>
                </CardContent>
              </Card>
            ),
          },
          {
            id: "widget-14",
            label: "Best / worst day",
            size: "small",
            layoutGroup: "secondary",
            content: (
              <Card className="h-full">
                <StatHeader
                  title={t("Best / worst day")}
                  icon={Trophy}
                  hint={t("Highest and lowest single-day net P&L in the selected range.")}
                />
                <CardContent className="space-y-1">
                  {bestDay && (
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                      <Pnl
                        currency={currency}
                        value={bestDay.netPnl}
                        className="text-base font-semibold"
                      />
                      <span className="text-xs text-muted-foreground">{bestDay.date.slice(5)}</span>
                    </div>
                  )}
                  {worstDay && (
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                      <Pnl
                        currency={currency}
                        value={worstDay.netPnl}
                        className="text-base font-semibold"
                      />
                      <span className="text-xs text-muted-foreground">
                        {worstDay.date.slice(5)}
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>
            ),
          },
          {
            id: "widget-15",
            label: "Trade time performance",
            size: "full",
            layoutGroup: "full",
            content: (
              <Card className="h-full">
                <CardHeader className="flex-row items-center justify-between">
                  <CardTitle>{t("Trade time performance")}</CardTitle>
                  <HelpHint heading={t("Trade time performance")}>
                    {t(
                      "Trades grouped by their opening hour. The upper chart shows net P&L; the lower chart shows trade count.",
                    )}
                  </HelpHint>
                </CardHeader>
                <CardContent>
                  <TimeHeatmap
                    currency={currency}
                    hours={data.buckets.hour.map((b) => ({
                      key: b.key,
                      netPnl: b.netPnl,
                      trades: b.trades,
                    }))}
                  />
                </CardContent>
              </Card>
            ),
          },
        ]}
      />
    </>
  );
}

/** A translated sentence with React nodes in its `{name}` slots (a link, a private amount). */
function withNodes(text: string, nodes: Record<string, ReactNode>): ReactNode {
  return text.split(/(\{\w+\})/).map((part, index) => {
    const name = /^\{(\w+)\}$/.exec(part)?.[1];
    return (
      <Fragment key={index}>{name !== undefined && name in nodes ? nodes[name] : part}</Fragment>
    );
  });
}

const STATUS_LABELS: Record<string, string> = {
  win: "Win",
  loss: "Loss",
  breakeven: "Breakeven",
  open: "Open",
};

/** A trade status chip's word ("win" → "Win"), or the raw status when it is unknown. */
function statusLabel(status: string, tx: (context: string, text: string) => string) {
  const label = STATUS_LABELS[status];
  return label ? tx("status", label) : status;
}

/** A position's side ("long" → "Long"), or the raw value when it is unknown. */
function directionLabel(direction: string, t: (text: string) => string) {
  return direction === "long" ? t("Long") : direction === "short" ? t("Short") : direction;
}

/** Stat-tile header: quiet label left, metric icon with an explainer right. */
function StatHeader({
  title,
  hint,
  icon: Icon,
}: {
  title: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  const { t } = useI18n();
  return (
    <CardHeader className="flex-row items-center justify-between space-y-0">
      <CardTitle>{title}</CardTitle>
      <Tooltip>
        <TooltipTrigger className="cursor-help" aria-label={t("About {title}", { title })}>
          <Icon className="h-3.5 w-3.5 text-muted-foreground/70" />
        </TooltipTrigger>
        <TooltipContent>
          <div className="mb-1 font-semibold">{title}</div>
          <div className="text-muted-foreground">{hint}</div>
        </TooltipContent>
      </Tooltip>
    </CardHeader>
  );
}

function Empty({ label }: { label: string }) {
  return <p className="px-2 py-6 text-center text-sm text-muted-foreground">{label}</p>;
}

function EmptyState() {
  const { t } = useI18n();
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [demoError, setDemoError] = useState("");
  const loadDemo = async () => {
    setLoadingDemo(true);
    setDemoError("");
    try {
      await postJson("/api/demo", {});
      window.location.reload();
    } catch (error) {
      setDemoError(error instanceof Error ? error.message : t("Could not load the demo data."));
      setLoadingDemo(false);
    }
  };
  return (
    <div>
      <div className="flex flex-col items-center justify-center gap-3 px-4 py-24 text-center">
        <h2 className="text-xl font-semibold">{t("Your journal is empty")}</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          {t(
            "Connect a broker for automatic sync, upload a statement from 10+ platforms (including your TradeZella export), or add trades manually.",
          )}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Link
            href="/import"
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            {t("Import your first trades")}
          </Link>
          <button
            onClick={loadDemo}
            disabled={loadingDemo}
            className="rounded-md border px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
          >
            {loadingDemo ? t("Loading…") : t("Load demo data")}
          </button>
        </div>
        {demoError && (
          <p role="alert" className="text-sm text-destructive">
            {demoError}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          {t("Demo data lands in its own account; delete it anytime under Accounts.")}
        </p>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div>
      <div className="dashboard-grid-stage space-y-3 p-4">
        <div className="dashboard-grid grid gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} data-card-size="small" className="dashboard-grid-card h-28" />
          ))}
        </div>
        <div className="dashboard-grid grid gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} data-card-size="medium" className="dashboard-grid-card h-72" />
          ))}
        </div>
      </div>
    </div>
  );
}
