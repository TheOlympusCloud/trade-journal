"use client";

import { useEffect, type RefObject } from "react";
import * as echarts from "echarts/core";

/** The chart `<EChart>` mounted inside `box`, once it exists. */
export const chartIn = (box: HTMLDivElement | null) => {
  const host = box?.firstElementChild;
  return host instanceof HTMLElement ? echarts.getInstanceByDom(host) : undefined;
};

/**
 * Listens to chart events (zooms, legend clicks): they happen on the canvas and never reach
 * the page. `<EChart>` creates the chart a frame after mounting, so this waits for it, and it
 * attaches again whenever `option` changes (the handlers are read then).
 */
export function useChartEvents(
  box: RefObject<HTMLDivElement | null>,
  option: unknown,
  events: Record<string, (chart: echarts.ECharts, event: unknown) => void>,
) {
  useEffect(() => {
    if (!option) return;
    let frame = 0;
    let chart: echarts.ECharts | undefined;
    const bound = Object.entries(events).map(
      ([name, run]) => [name, (event: unknown) => chart && run(chart, event)] as const,
    );
    const attach = () => {
      chart = chartIn(box.current);
      if (!chart) {
        frame = requestAnimationFrame(attach);
        return;
      }
      for (const [name, run] of bound) chart.on(name, run);
    };
    attach();
    return () => {
      cancelAnimationFrame(frame);
      for (const [name, run] of bound) chart?.off(name, run);
    };
  }, [option]);
}
