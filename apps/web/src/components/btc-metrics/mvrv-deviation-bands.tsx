"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as echarts from "echarts/core";
import { DataZoomComponent, LegendComponent } from "echarts/components";
import type { EChartsOption } from "echarts";
import type { MvrvBandsResponse } from "@/server/btc-metrics";
import { useApi } from "@/lib/use-api";
import { monthsBefore, step125 } from "@/lib/btc-metrics";
import { EChart } from "@/components/charts/echart";
import { useVizTokens, type VizTokens } from "@/components/charts/tokens";
import { useI18n } from "@/components/i18n";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

echarts.use([LegendComponent, DataZoomComponent]);

/** Glassnode's colors for this chart, in its legend order. */
const PRICE = "rgba(75, 75, 75, 1)";
const REALIZED = "rgba(163, 123, 255, 1)";
const BANDS = [
  { name: "-1.0σ", color: "rgba(82, 141, 250, 1)" },
  { name: "-0.5σ", color: "rgba(46, 217, 177, 1)" },
  { name: "Mean", color: "rgba(255, 209, 102, 1)" },
  { name: "+0.5σ", color: "rgba(255, 136, 97, 1)" },
  { name: "+1.0σ", color: "rgba(255, 46, 98, 1)" },
];
const RANGES = [
  ["1M", 1],
  ["3M", 3],
  ["6M", 6],
  ["1Y", 12],
  ["2Y", 24],
  ["4Y", 48],
  ["All", 0],
] as const;
type Scale = "log" | "value";
const HEIGHT = 520;

/** Tooltips are HTML: labels are escaped before going in. */
const escape = (text: unknown) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * BTC: MVRV Extreme Deviation Pricing Bands, laid out like Glassnode's chart: spot price,
 * Realized Price and the five bands on one log price axis, a legend that hides series, a
 * shared tooltip, range presets and a zoom slider.
 */
export function MvrvDeviationBands() {
  const { t, intl } = useI18n();
  const tokens = useVizTokens();
  const { data, error } = useApi<MvrvBandsResponse>("/api/btc-metrics/mvrv-bands");
  const box = useRef<HTMLDivElement>(null);
  // What the drawn chart shows, kept for when the option is rebuilt (a theme or language
  // change): the scale, the zoom window (percent of the history, from the chart's own zoom
  // events) and the lines hidden in the legend, by position.
  const view = useRef<{ scale: Scale; zoom: { start: number; end: number }; hidden: number[] }>({
    scale: "log",
    zoom: { start: 0, end: 100 },
    hidden: [],
  });
  // Set while a range button moves the chart, so its own zoom event keeps the button pressed.
  const presetting = useRef(false);
  const [scale, setScale] = useState<Scale>("log");
  const [range, setRange] = useState("All");
  const days = data?.days;

  const usd = (value: number, compact = false) =>
    new Intl.NumberFormat(intl, {
      style: "currency",
      currency: "USD",
      ...(compact
        ? { notation: "compact", maximumSignificantDigits: 3 }
        : { maximumFractionDigits: value >= 100 ? 0 : value >= 1 ? 2 : 4 }),
    }).format(value);

  // Changing an axis's type replaces it, so a scale switch sends the whole axis again.
  const priceAxis = (type: Scale, tokens: VizTokens) => ({
    type,
    // Fit the visible data. A log axis only ticks whole powers of ten, so its ends are
    // rounded to 1-2-5 values and labelled; a linear axis has enough ticks of its own.
    min: (v: { min: number }) => (type === "log" ? step125(v.min, false) : v.min * 0.9),
    max: (v: { max: number }) => (type === "log" ? step125(v.max, true) : v.max * 1.1),
    axisLine: { show: true, lineStyle: { color: tokens.baseline } },
    axisLabel: {
      color: tokens.inkMuted,
      formatter: (v: number) => usd(v, true),
      showMinLabel: type === "log",
      showMaxLabel: type === "log",
    },
    splitLine: { lineStyle: { color: tokens.gridline } },
  });

  const option = useMemo<EChartsOption | null>(() => {
    if (!days?.length || !tokens) return null;
    const dark = document.documentElement.classList.contains("dark");
    const lines = [
      // Glassnode's dark grey disappears on the dark theme.
      {
        name: t("BTC: Price"),
        color: dark ? tokens.inkMuted : PRICE,
        pick: (i: number) => days[i]!.price,
      },
      ...BANDS.map((band, b) => ({
        name: t(band.name),
        color: band.color,
        pick: (i: number) => days[i]!.bands[b]!,
      })),
      {
        name: t("BTC: Realized Price"),
        color: REALIZED,
        pick: (i: number) => days[i]!.realizedPrice,
      },
    ];
    const { zoom, hidden } = view.current;
    return {
      legend: {
        selected: Object.fromEntries(lines.map((line, i) => [line.name, !hidden.includes(i)])),
        top: 0,
        left: 0,
        icon: "circle",
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: tokens.foreground },
        inactiveColor: tokens.inkMuted,
      },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: tokens.inkMuted } },
        backgroundColor: tokens.card,
        borderColor: tokens.border,
        textStyle: { color: tokens.foreground },
        formatter: (params) => {
          const list = Array.isArray(params) ? params : [params];
          const time = Number((list[0]?.value as [number, number] | undefined)?.[0]);
          return [
            `<b>${escape(new Date(time).toLocaleDateString(intl, { dateStyle: "medium", timeZone: "UTC" }))}</b>`,
            ...list.map(
              (p) =>
                `${p.marker} ${escape(p.seriesName)}: <b>${escape(usd(Number((p.value as [number, number])[1])))}</b>`,
            ),
          ].join("<br/>");
        },
      },
      grid: { left: 8, right: 16, top: 40, bottom: 56 },
      xAxis: {
        type: "time",
        axisLine: { lineStyle: { color: tokens.baseline } },
        axisLabel: { color: tokens.inkMuted, hideOverlap: true },
        splitLine: { show: false },
      },
      yAxis: priceAxis(view.current.scale, tokens),
      dataZoom: [
        { type: "inside", ...zoom },
        {
          type: "slider",
          ...zoom,
          height: 24,
          bottom: 8,
          borderColor: tokens.border,
          textStyle: { color: tokens.inkMuted },
          labelFormatter: (v: number) =>
            new Date(v).toLocaleDateString(intl, { dateStyle: "medium", timeZone: "UTC" }),
        },
      ],
      series: lines.map((line) => ({
        type: "line",
        name: line.name,
        showSymbol: false,
        emphasis: { disabled: true },
        lineStyle: { color: line.color, width: 1.5 },
        itemStyle: { color: line.color },
        data: days.map((day, i) => [day.time, line.pick(i)]),
      })),
    };
  }, [days, tokens, t, intl]);

  const chart = () => {
    const host = box.current?.firstElementChild;
    return host instanceof HTMLElement ? echarts.getInstanceByDom(host) : undefined;
  };
  const showScale = (next: Scale) => {
    view.current.scale = next;
    setScale(next);
    if (tokens) chart()?.setOption({ yAxis: priceAxis(next, tokens) });
  };
  const showRange = (label: string, months: number) => {
    if (!days?.length) return;
    const first = days[0]!.time,
      last = days.at(-1)!.time;
    const from = months ? Math.max(first, monthsBefore(last, months)) : first;
    view.current.zoom = { start: ((from - first) / (last - first || 1)) * 100, end: 100 };
    setRange(label);
    presetting.current = true;
    try {
      chart()?.dispatchAction({ type: "dataZoom", ...view.current.zoom });
    } finally {
      presetting.current = false;
    }
  };

  // The chart reports every zoom (wheel, drag, slider) and legend click: canvas events never
  // reach the page, so listen on the chart once it exists (it starts a frame after mounting).
  useEffect(() => {
    if (!option) return;
    let frame = 0;
    let instance: ReturnType<typeof chart>;
    const zoomed = () => {
      const [zoom] = (instance?.getOption().dataZoom ?? []) as { start: number; end: number }[];
      if (zoom) view.current.zoom = { start: zoom.start, end: zoom.end };
      if (!presetting.current) setRange("");
    };
    const legend = (event: unknown) => {
      const selected = (event as { selected: Record<string, boolean> }).selected;
      const series = (instance?.getOption().series ?? []) as { name: string }[];
      view.current.hidden = series.flatMap((s, i) => (selected[s.name] === false ? [i] : []));
    };
    const attach = () => {
      instance = chart();
      if (!instance) {
        frame = requestAnimationFrame(attach);
        return;
      }
      instance.on("datazoom", zoomed);
      instance.on("legendselectchanged", legend);
    };
    attach();
    return () => {
      cancelAnimationFrame(frame);
      instance?.off("datazoom", zoomed);
      instance?.off("legendselectchanged", legend);
    };
  }, [option]);

  const latest = days?.at(-1);
  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center gap-2 space-y-0">
        <CardTitle className="mr-auto text-sm normal-case tracking-normal text-foreground">
          {t("BTC: MVRV Extreme Deviation Pricing Bands")}
        </CardTitle>
        <div role="group" aria-label={t("Range")} className="flex flex-wrap gap-1">
          {RANGES.map(([label, months]) => (
            <Button
              key={label}
              size="sm"
              variant={range === label ? "secondary" : "ghost"}
              aria-pressed={range === label}
              disabled={!option}
              onClick={() => showRange(label, months)}
            >
              {t(label)}
            </Button>
          ))}
        </div>
        <div role="group" aria-label={t("Scale")} className="flex gap-1">
          {(["log", "value"] as const).map((value) => (
            <Button
              key={value}
              size="sm"
              variant={scale === value ? "secondary" : "ghost"}
              aria-pressed={scale === value}
              disabled={!option}
              onClick={() => showScale(value)}
            >
              {value === "log" ? t("Log") : t("Linear")}
            </Button>
          ))}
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
            aria-label={t(
              "Bitcoin price, Realized Price and the five MVRV deviation bands over time",
            )}
          >
            <EChart option={option} height={HEIGHT} />
          </div>
        ) : (
          <Skeleton style={{ height: HEIGHT }} />
        )}
        <div className="max-w-3xl space-y-2 text-sm text-muted-foreground">
          <p>
            {t(
              "Pricing bands from how far the MVRV ratio sits from its all-time mean, with spot price (grey) and the Realized Price (purple). Each band is (all-time mean of MVRV + k × its all-time standard deviation) × Realized Price, for k = -1, -0.5, 0, +0.5 and +1: the whole history so far, not a rolling window. Price near the upper bands has marked late-cycle euphoria; near or below the lower bands, bear market capitulation.",
            )}
          </p>
          {data && latest && (
            <p>
              {t(
                "Daily data from {source}, latest {date}. Realized Price is price / MVRV, and the statistics start on {from}. {source}'s realized cap differs slightly from Glassnode's, so levels can differ a little while the bands keep their shape.",
                {
                  source: data.source,
                  from: data.from,
                  date: new Date(latest.time).toISOString().slice(0, 10),
                },
              )}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
