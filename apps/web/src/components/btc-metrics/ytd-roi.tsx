"use client";

import { useMemo, useRef, useState } from "react";
import * as echarts from "echarts/core";
import { LegendComponent } from "echarts/components";
import type { EChartsOption } from "echarts";
import { ytdRoiAverage } from "@luxalgo/journal-core";
import type { YtdRoiResponse } from "@/server/btc-metrics";
import { useApi } from "@/lib/use-api";
import { logTicks, step125 } from "@/lib/btc-metrics";
import { EChart } from "@/components/charts/echart";
import { useVizTokens } from "@/components/charts/tokens";
import { useI18n } from "@/components/i18n";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/option-select";
import { Skeleton } from "@/components/ui/skeleton";
import { useChartEvents } from "./chart-events";

echarts.use([LegendComponent]);

/** The current year in Bitcoin orange, as on Into The Cryptoverse; earlier years in purples. */
const CURRENT = "#f7931a";
// The newest earlier year stands out most: lighter on a dark page, darker on a light one.
const past = (i: number, n: number, dark: boolean) => {
  const age = (n - 1 - i) / Math.max(1, n - 1);
  return `hsl(245, 70%, ${dark ? 75 - 30 * age : 35 + 35 * age}%)`;
};
const HEIGHT = 460;
type Scale = "log" | "value";

const escape = (text: unknown) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const roiText = (v: number) => v.toFixed(3);

/**
 * BTC Year-To-Date ROI, after Into The Cryptoverse's chart: every year from a start year on one
 * calendar (price over the year's first price), the current year highlighted, an optional
 * average of the earlier years with standard deviation bands, and a linear or log ROI scale.
 */
export function YtdRoi() {
  const { t, intl } = useI18n();
  const tokens = useVizTokens();
  const { data, error } = useApi<YtdRoiResponse>("/api/btc-metrics/ytd-roi");
  const box = useRef<HTMLDivElement>(null);
  // Years hidden in the legend, kept when a control rebuilds the chart.
  const legend = useRef<Record<string, boolean>>({});
  const [startYear, setStartYear] = useState<string | null>(null);
  const [average, setAverage] = useState(false);
  const [deviation, setDeviation] = useState(false);
  const [multiplier, setMultiplier] = useState("1");
  const [scale, setScale] = useState<Scale>("log");
  const years = data?.years;
  const first = String(years?.[0]?.year ?? "");
  const k = Number(multiplier);
  const sigmas = deviation && Number.isFinite(k) && k > 0 ? k : 0;

  // The ROI axis, fitted to the lines in view: a log axis gets round labels between round
  // ends (its own ticks are only powers of ten). Rebuilt on every legend click.
  const roiAxis = (values: number[]) => {
    // Every line hidden: nothing to fit, and a log axis cannot start at 0.
    if (!values.length) return { type: scale, axisLabel: {} };
    if (scale === "value")
      return {
        type: scale,
        min: 0,
        max: (v: { max: number }) => v.max * 1.05,
        // The fitted top is an odd value next to a round tick.
        axisLabel: { showMaxLabel: false },
      };
    const low = step125(Math.min(...values), false),
      high = step125(Math.max(...values), true);
    const ticks = logTicks(low, high);
    return {
      type: scale,
      min: low,
      max: high,
      axisLabel: { customValues: ticks },
      axisTick: { customValues: ticks },
    };
  };

  const option = useMemo<EChartsOption | null>(() => {
    if (!years?.length || !tokens) return null;
    const dark = document.documentElement.classList.contains("dark");
    const shown = years.filter((y) => y.year >= Number(startYear ?? first));
    const current = years.at(-1)!;
    const earlier = shown.filter((y) => y !== current);
    const mean = average || sigmas ? ytdRoiAverage(earlier) : [];
    const line = (name: string, color: string, data: [number, number][], extra = {}) => ({
      type: "line" as const,
      name,
      showSymbol: false,
      emphasis: { disabled: true },
      lineStyle: { color, width: 1.2 },
      itemStyle: { color },
      data,
      ...extra,
    });
    const series = [
      ...earlier.map((y, i) => {
        const color = past(i, earlier.length, dark);
        return line(
          String(y.year),
          color,
          y.points.map((p) => [p.at, p.roi]),
          {
            endLabel: { show: true, formatter: "{a}", color, fontSize: 10 },
          },
        );
      }),
      ...(average && mean.length
        ? [
            line(
              t("Average"),
              tokens.foreground,
              mean.map((d) => [d.at, d.mean]),
              { lineStyle: { color: tokens.foreground, width: 2, type: "dashed" } },
            ),
          ]
        : []),
      ...(mean.length && sigmas
        ? ([1, -1] as const).map((sign) =>
            line(
              `${sign > 0 ? "+" : "-"}${sigmas}σ`,
              tokens.inkMuted,
              mean.map((d) => [d.at, d.mean * Math.exp(sign * sigmas * d.sd)]),
              { lineStyle: { color: tokens.inkMuted, width: 1.2, type: "dotted" } },
            ),
          )
        : []),
      line(
        String(current.year),
        CURRENT,
        current.points.map((p) => [p.at, p.roi]),
        {
          lineStyle: { color: CURRENT, width: 2.5 },
          endLabel: { show: true, formatter: "{a}", color: CURRENT, fontWeight: "bold" },
          z: 3,
        },
      ),
    ];
    const fit = roiAxis(
      series
        .filter((s) => legend.current[s.name] !== false)
        .flatMap((s) => s.data.map(([, v]) => v)),
    );
    const date = (v: number) =>
      new Date(v).toLocaleDateString(intl, { month: "short", day: "numeric", timeZone: "UTC" });
    return {
      legend: {
        type: "scroll",
        top: 0,
        left: 0,
        right: 0,
        icon: "circle",
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: tokens.foreground },
        inactiveColor: tokens.inkMuted,
        selected: legend.current,
        selector: [
          { type: "all", title: t("All") },
          { type: "inverse", title: t("Invert") },
        ],
        selectorLabel: { color: tokens.inkMuted, borderColor: tokens.border },
      },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: tokens.inkMuted } },
        backgroundColor: tokens.card,
        borderColor: tokens.border,
        textStyle: { color: tokens.foreground },
        formatter: (params) => {
          const list = (Array.isArray(params) ? params : [params])
            .map((p) => ({ p, v: Number((p.value as [number, number])[1]) }))
            .sort((a, b) => b.v - a.v);
          const at = Number((list[0]?.p.value as [number, number] | undefined)?.[0]);
          return [
            `<b>${escape(date(at))}</b>`,
            ...list.map(({ p, v }) => `${p.marker} ${escape(p.seriesName)}: <b>${roiText(v)}</b>`),
          ].join("<br/>");
        },
      },
      grid: { left: 24, right: 40, top: 44, bottom: 8 },
      xAxis: {
        type: "time",
        min: Date.UTC(2000, 0, 1),
        max: Date.UTC(2000, 11, 31),
        axisLine: { lineStyle: { color: tokens.baseline } },
        axisLabel: {
          color: tokens.inkMuted,
          formatter: (v: number) =>
            new Date(v).toLocaleDateString(intl, { month: "short", timeZone: "UTC" }),
          hideOverlap: true,
        },
        splitLine: { show: false },
      },
      yAxis: {
        ...fit,
        name: "ROI",
        nameLocation: "middle",
        nameRotate: 90,
        nameGap: 36,
        nameTextStyle: { color: tokens.inkMuted },
        axisLine: { show: true, lineStyle: { color: tokens.baseline } },
        axisLabel: {
          ...fit.axisLabel,
          color: tokens.inkMuted,
          formatter: (v: number) => String(Number(v.toPrecision(3))),
          hideOverlap: true,
        },
        splitLine: { lineStyle: { color: tokens.gridline } },
      },
      series,
    };
  }, [years, tokens, t, intl, startYear, first, average, sigmas, scale]);

  useChartEvents(box, option, {
    // Clicking a year, All or Invert all report the whole selection.
    ...Object.fromEntries(
      ["legendselectchanged", "legendselectall", "legendinverseselect"].map((name) => [
        name,
        (chart: echarts.ECharts, event: unknown) => {
          const selected = (event as { selected: Record<string, boolean> }).selected;
          legend.current = selected;
          const series = (chart.getOption().series ?? []) as {
            name: string;
            data: [number, number][];
          }[];
          const fit = roiAxis(
            series
              .filter((s) => selected[s.name] !== false)
              .flatMap((s) => s.data.map(([, v]) => v)),
          );
          chart.setOption({ yAxis: { ...fit, axisLabel: { ...fit.axisLabel } } });
        },
      ]),
    ),
  });

  const current = years?.at(-1);
  const latest = current?.points.at(-1);
  return (
    <Card>
      <CardHeader className="space-y-3">
        <div>
          <CardTitle className="text-sm normal-case tracking-normal text-foreground">
            {t("BTC Year-To-Date ROI")}
          </CardTitle>
          {current && latest && (
            <p className="text-xs text-muted-foreground">
              {t("Latest value: {value} ({year})", {
                value: roiText(latest.roi),
                year: current.year,
              })}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-3 text-xs">
          <label className="space-y-1">
            <span className="block text-muted-foreground">{t("Start year")}</span>
            <OptionSelect
              className="h-8 w-24"
              value={startYear ?? first}
              onValueChange={setStartYear}
              disabled={!years?.length}
            >
              {(years ?? []).map((y) => (
                <option key={y.year} value={String(y.year)}>
                  {y.year}
                </option>
              ))}
            </OptionSelect>
          </label>
          <Button
            size="sm"
            variant={average ? "secondary" : "outline"}
            aria-pressed={average}
            onClick={() => setAverage(!average)}
          >
            {t("Add average")}
          </Button>
          <Button
            size="sm"
            variant={deviation ? "secondary" : "outline"}
            aria-pressed={deviation}
            onClick={() => setDeviation(!deviation)}
          >
            {t("Standard deviation")}
          </Button>
          <label className="space-y-1">
            <span className="block text-muted-foreground">{t("SD multiplier")}</span>
            <Input
              className="h-8 w-20"
              type="number"
              min={0.1}
              step={0.5}
              value={multiplier}
              disabled={!deviation}
              onChange={(event) => setMultiplier(event.target.value)}
            />
          </label>
          <div role="group" aria-label={t("ROI scale")} className="flex gap-1">
            {(["value", "log"] as const).map((value) => (
              <Button
                key={value}
                size="sm"
                variant={scale === value ? "secondary" : "ghost"}
                aria-pressed={scale === value}
                onClick={() => setScale(value)}
              >
                {value === "log" ? t("Logarithmic") : t("Linear")}
              </Button>
            ))}
          </div>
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
            aria-label={t("Bitcoin's return since 1 January for each year, on one calendar")}
          >
            <EChart option={option} height={HEIGHT} />
          </div>
        ) : (
          <Skeleton style={{ height: HEIGHT }} />
        )}
        <p className="max-w-3xl text-sm text-muted-foreground">
          {t(
            "Each year's price over its price on 1 January, on one calendar: 1 is flat for the year, 0.5 down 50%, 2 up 100% (2010 counts from its first price, on 18 July). The average is the geometric mean of the years shown before the current one (leaving out 2010, which starts in July, and 29 February), and the standard deviation bands multiply it by e to the ± k standard deviations of their log ROI. Click a year in the legend to hide it; Invert shows only the hidden ones. Daily data from {source}.",
            { source: data?.source ?? "Coin Metrics" },
          )}
        </p>
      </CardContent>
    </Card>
  );
}
