"use client";

import { useMemo, useRef, useState } from "react";
import * as echarts from "echarts/core";
import { ScatterChart } from "echarts/charts";
import { DataZoomComponent, VisualMapComponent } from "echarts/components";
import type { EChartsOption } from "echarts";
import { trailingMean } from "@luxalgo/journal-core";
import type { FearGreedResponse } from "@/server/btc-metrics";
import { useApi } from "@/lib/use-api";
import { step125 } from "@/lib/btc-metrics";
import { EChart } from "@/components/charts/echart";
import { useVizTokens } from "@/components/charts/tokens";
import { useI18n } from "@/components/i18n";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OptionSelect } from "@/components/ui/option-select";
import { Skeleton } from "@/components/ui/skeleton";
import { useChartEvents } from "./chart-events";

echarts.use([ScatterChart, VisualMapComponent, DataZoomComponent]);

/** The index in ten buckets, from red (extreme fear) to teal (extreme greed). */
const BUCKETS = [
  "#c0392b",
  "#d35400",
  "#e67e22",
  "#f39c12",
  "#f1c40f",
  "#87c735",
  "#2ecc71",
  "#27ae60",
  "#16a085",
  "#138d75",
];
const PIECES = BUCKETS.map((color, i) => ({
  gte: i * 10,
  ...(i === 9 ? { lte: 100 } : { lt: i * 10 + 10 }),
  color,
  label: `${i * 10} – ${i * 10 + 10}`,
}));
const bucket = (value: number) => BUCKETS[Math.min(9, Math.floor(value / 10))]!;
const AVERAGES = ["0", "7", "14", "30", "90"];
const HEIGHT = 520;
type View = "color" | "raw" | "both";
type Scale = "log" | "value";

const escape = (text: unknown) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Bitcoin's price color coded by the Crypto Fear & Greed Index, after Into The Cryptoverse's
 * chart: each day's price in its reading's color, the readings themselves below it if wanted,
 * a moving average of the index, and a linear or log price scale.
 */
export function FearGreed() {
  const { t, intl } = useI18n();
  const tokens = useVizTokens();
  const { data, error } = useApi<FearGreedResponse>("/api/btc-metrics/fear-greed");
  const box = useRef<HTMLDivElement>(null);
  // The zoom window and the buckets hidden in the legend, kept when a control redraws.
  const kept = useRef<{ zoom: { start: number; end: number }; hidden: Record<string, boolean> }>({
    zoom: { start: 0, end: 100 },
    hidden: {},
  });
  const [view, setView] = useState<View>("color");
  const [average, setAverage] = useState("0");
  const [scale, setScale] = useState<Scale>("log");
  const days = data?.days;

  const option = useMemo<EChartsOption | null>(() => {
    if (!days?.length || !tokens) return null;
    const length = Number(average);
    const index = length
      ? trailingMean(
          days.map((d) => d.value),
          length,
        )
      : days.map((d) => d.value);
    const byTime = new Map(days.map((d, i) => [d.time, { ...d, shown: index[i]! }]));
    const panes = view === "color" ? ["price"] : view === "raw" ? ["index"] : ["price", "index"];
    const at = (pane: string) => panes.indexOf(pane);
    const date = (v: number) =>
      new Date(v).toLocaleDateString(intl, { dateStyle: "medium", timeZone: "UTC" });
    const usd = (v: number, compact = false) =>
      new Intl.NumberFormat(intl, {
        style: "currency",
        currency: "USD",
        ...(compact
          ? { notation: "compact", maximumSignificantDigits: 3 }
          : { maximumFractionDigits: 0 }),
      }).format(v);
    const axis = {
      axisLine: { show: true, lineStyle: { color: tokens.baseline } },
      splitLine: { lineStyle: { color: tokens.gridline } },
    };
    const legend = {
      orient: "horizontal" as const,
      top: 0,
      left: 0,
      itemWidth: 12,
      itemHeight: 10,
    };
    return {
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: tokens.inkMuted } },
        backgroundColor: tokens.card,
        borderColor: tokens.border,
        textStyle: { color: tokens.foreground },
        formatter: (params) => {
          const [first] = Array.isArray(params) ? params : [params];
          const day = byTime.get(Number((first?.value as number[] | undefined)?.[0]));
          if (!day) return "";
          const dot = `<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${bucket(day.shown)}"></span>`;
          return [
            `<b>${escape(date(day.time))}</b>`,
            `${t("Price")}: <b>${escape(usd(day.price))}</b>`,
            `${dot} ${t("Fear & Greed")}: <b>${day.value}</b> (${escape(t(day.label))})`,
            ...(length
              ? [`${t("{n}-day average", { n: length })}: <b>${day.shown.toFixed(1)}</b>`]
              : []),
          ].join("<br/>");
        },
      },
      axisPointer: { link: [{ xAxisIndex: "all" }] },
      grid:
        panes.length === 2
          ? [
              // A fixed label margin outside both plots, so a date sits at the same x in each.
              { left: 56, right: 16, top: 36, height: "56%", outerBoundsMode: "none" as const },
              { left: 56, right: 16, top: "72%", bottom: 56, outerBoundsMode: "none" as const },
            ]
          : [{ left: 8, right: 16, top: 36, bottom: 56 }],
      xAxis: panes.map((_, i) => ({
        type: "time" as const,
        gridIndex: i,
        ...axis,
        splitLine: { show: false },
        axisLabel: { color: tokens.inkMuted, hideOverlap: true, show: i === panes.length - 1 },
      })),
      yAxis: panes.map((pane, i) =>
        pane === "price"
          ? {
              type: scale,
              gridIndex: i,
              ...axis,
              min: (v: { min: number }) => (scale === "log" ? step125(v.min, false) : v.min * 0.9),
              max: (v: { max: number }) => (scale === "log" ? step125(v.max, true) : v.max * 1.1),
              axisLabel: {
                color: tokens.inkMuted,
                formatter: (v: number) => usd(v, true),
                showMinLabel: scale === "log",
                showMaxLabel: scale === "log",
              },
            }
          : {
              type: "value" as const,
              gridIndex: i,
              ...axis,
              min: 0,
              max: 100,
              interval: 25,
              axisLabel: { color: tokens.inkMuted },
            },
      ),
      // Every price dot and the index line take their reading's color; clicking a bucket in
      // the legend hides the days in it.
      visualMap: panes.map((pane, i) => ({
        type: "piecewise" as const,
        seriesIndex: i,
        dimension: pane === "price" ? 2 : 1,
        pieces: PIECES,
        show: i === 0,
        selected: kept.current.hidden,
        outOfRange: { color: tokens.gridline },
        textStyle: { color: tokens.inkMuted },
        ...legend,
      })),
      dataZoom: [
        { type: "inside", xAxisIndex: panes.map((_, i) => i), ...kept.current.zoom },
        {
          type: "slider",
          xAxisIndex: panes.map((_, i) => i),
          ...kept.current.zoom,
          height: 24,
          bottom: 8,
          borderColor: tokens.border,
          textStyle: { color: tokens.inkMuted },
          labelFormatter: (v: number) => date(v),
        },
      ],
      series: panes.map((pane, i) =>
        pane === "price"
          ? {
              type: "scatter" as const,
              name: t("Price"),
              xAxisIndex: i,
              yAxisIndex: i,
              symbolSize: 3,
              emphasis: { disabled: true },
              data: days.map((d, j) => [d.time, d.price, index[j]!]),
            }
          : {
              type: "line" as const,
              name: t("Fear & Greed"),
              xAxisIndex: i,
              yAxisIndex: i,
              showSymbol: false,
              emphasis: { disabled: true },
              lineStyle: { width: 1.5 },
              data: days.map((d, j) => [d.time, index[j]!]),
            },
      ),
    };
  }, [days, tokens, t, intl, view, average, scale]);

  useChartEvents(box, option, {
    datazoom: (chart) => {
      const [zoom] = (chart.getOption().dataZoom ?? []) as { start: number; end: number }[];
      if (zoom) kept.current.zoom = { start: zoom.start, end: zoom.end };
    },
    datarangeselected: (chart, event) => {
      const selected = (event as { selected: Record<string, boolean> }).selected;
      kept.current.hidden = selected;
      // Only the price pane's legend is shown: the index pane's line follows its buckets.
      const count = ((chart.getOption().visualMap ?? []) as unknown[]).length;
      chart.setOption({ visualMap: Array.from({ length: count }, () => ({ selected })) });
    },
  });

  const latest = data?.latest;
  const group = <T extends string>(
    label: string,
    value: T,
    set: (next: T) => void,
    options: [T, string][],
  ) => (
    <div role="group" aria-label={label} className="flex gap-1">
      {options.map(([key, text]) => (
        <Button
          key={key}
          size="sm"
          variant={value === key ? "secondary" : "ghost"}
          aria-pressed={value === key}
          onClick={() => set(key)}
        >
          {text}
        </Button>
      ))}
    </div>
  );
  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="text-sm normal-case tracking-normal text-foreground">
            {t("Bitcoin Price Color Coded By The Fear And Greed Index")}
          </CardTitle>
          {latest && (
            <span
              className="rounded px-1.5 py-0.5 text-xs font-medium"
              style={{
                background: bucket(latest.value),
                // White reads on the dark reds and teals, near-black on the yellows.
                color: latest.value < 20 || latest.value >= 70 ? "#fff" : "#111",
              }}
            >
              {t("Latest value: {value} ({label})", {
                value: latest.value,
                label: t(latest.label),
              })}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-3 text-xs">
          {group(t("Viewing option"), view, setView, [
            ["color", t("Color-coded")],
            ["raw", t("Raw values")],
            ["both", t("Both")],
          ])}
          <label className="space-y-1">
            <span className="block text-muted-foreground">{t("Moving average")}</span>
            <OptionSelect className="h-8 w-28" value={average} onValueChange={setAverage}>
              {AVERAGES.map((n) => (
                <option key={n} value={n}>
                  {n === "0" ? t("None") : t("{n}-day", { n })}
                </option>
              ))}
            </OptionSelect>
          </label>
          {group(t("Price scale"), scale, setScale, [
            ["value", t("Linear")],
            ["log", t("Logarithmic")],
          ])}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : option ? (
          <div
            ref={box}
            role="img"
            aria-label={t("Bitcoin's daily price, each day colored by its Fear & Greed reading")}
          >
            <EChart option={option} height={HEIGHT} />
          </div>
        ) : (
          <Skeleton style={{ height: HEIGHT }} />
        )}
        <p className="max-w-3xl text-sm text-muted-foreground">
          {t(
            "Bitcoin's price each day, colored by that day's Crypto Fear & Greed Index: 0 is extreme fear, 100 extreme greed. The index weighs volatility (25%), market momentum and volume (25%), social media (15%), surveys (15%), Bitcoin dominance (10%) and Google Trends (10%). Extreme fear has often been a buying opportunity, extreme greed a sign of a coming correction. A moving average colors each day by the average of its last readings. Click a range in the legend to hide those days. Daily data from {source}, since February 2018.",
            { source: data?.source ?? "alternative.me" },
          )}
        </p>
      </CardContent>
    </Card>
  );
}
