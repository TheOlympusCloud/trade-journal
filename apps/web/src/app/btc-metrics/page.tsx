"use client";

import { Suspense } from "react";
import { FilterBar } from "@/components/filter-bar";
import { MvrvDeviationBands } from "@/components/btc-metrics/mvrv-deviation-bands";
import { YtdRoi } from "@/components/btc-metrics/ytd-roi";
import { FearGreed } from "@/components/btc-metrics/fear-greed";
import { useT } from "@/components/i18n";

/** Bitcoin on-chain metrics, one card per chart. */
export default function BtcMetricsPage() {
  const t = useT();
  return (
    <Suspense>
      <FilterBar title={t("BTC metrics")} />
      <div className="space-y-3 p-4">
        <MvrvDeviationBands />
        <YtdRoi />
        <FearGreed />
      </div>
    </Suspense>
  );
}
