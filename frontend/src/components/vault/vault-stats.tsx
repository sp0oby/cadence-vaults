"use client";

import { Activity, Coins, Percent, Timer } from "lucide-react";
import { useAccount } from "wagmi";

import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useVaultData } from "@/hooks/useVaultData";
import type { VaultConfig } from "@/lib/contracts/addresses";
import { formatAmount, formatBps, formatUsd, timeAgo } from "@/lib/utils";

interface Props {
  vault: VaultConfig;
}

export function VaultStats({ vault }: Props) {
  const { address } = useAccount();
  const data = useVaultData(vault, address);

  const tvl = data.totalAssets ? Number(data.totalAssets) / 10 ** vault.decimals : undefined;
  const tvlUsd = tvl !== undefined ? tvl * vault.priceUsd : undefined;
  const symbolDisplay = vault.symbol.replace(/^m/, "");

  const stats = [
    {
      label: "Total Value Locked",
      value: data.isLoading ? null : tvlUsd === undefined ? "-" : formatUsd(tvlUsd, { compact: true }),
      sublabel:
        data.totalAssets !== undefined
          ? `${formatAmount(data.totalAssets, vault.decimals)} ${symbolDisplay}`
          : undefined,
      icon: Coins,
    },
    {
      label: "Current APR",
      value: data.aprBps !== undefined ? formatBps(data.aprBps) : null,
      sublabel: data.performanceFeeBps !== undefined ? `${formatBps(data.performanceFeeBps)} performance fee` : undefined,
      icon: Percent,
    },
    {
      label: "Total Yield Harvested",
      value:
        data.totalYieldHarvested !== undefined
          ? `${formatAmount(data.totalYieldHarvested, vault.decimals)} ${symbolDisplay}`
          : null,
      sublabel:
        data.totalYieldHarvested !== undefined
          ? formatUsd((Number(data.totalYieldHarvested) / 10 ** vault.decimals) * vault.priceUsd)
          : undefined,
      icon: Activity,
    },
    {
      label: "Last Harvest",
      value: data.lastHarvestAt !== undefined ? (data.lastHarvestAt > 0n ? timeAgo(data.lastHarvestAt) : "Never") : null,
      sublabel: data.paused ? "Paused" : "Auto-compounding",
      icon: Timer,
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {stats.map((stat) => (
        <Card key={stat.label}>
          <CardContent className="p-5">
            <div className="flex items-start justify-between mb-3">
              <span className="text-sm uppercase tracking-wider text-muted-foreground">{stat.label}</span>
              <stat.icon className="h-4 w-4 text-muted-foreground" />
            </div>
            {stat.value === null ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              <div className="text-2xl font-semibold tracking-tight tabular-nums">{stat.value}</div>
            )}
            {stat.sublabel && (
              <div className="mt-1.5 text-sm text-muted-foreground tabular-nums">{stat.sublabel}</div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
