"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { TokenIcon } from "@/components/ui/token-icon";
import { useVaultData } from "@/hooks/useVaultData";
import { vaultList } from "@/lib/contracts/addresses";
import { formatBps, formatUsd } from "@/lib/utils";

export function ProtocolTVL() {
  const wethData = useVaultData(vaultList[0]);
  const usdcData = useVaultData(vaultList[1]);

  const wethAssets = wethData.totalAssets ?? 0n;
  const usdcAssets = usdcData.totalAssets ?? 0n;

  const wethUsd = (Number(wethAssets) / 10 ** vaultList[0].decimals) * vaultList[0].priceUsd;
  const usdcUsd = (Number(usdcAssets) / 10 ** vaultList[1].decimals) * vaultList[1].priceUsd;
  const totalUsd = wethUsd + usdcUsd;

  const isLoading = wethData.isLoading || usdcData.isLoading;

  const stats = [
    {
      label: "Total Value Locked",
      value: isLoading ? null : formatUsd(totalUsd, { compact: totalUsd >= 10_000 }),
    },
    {
      label: "WETH Vault",
      value: isLoading ? null : formatUsd(wethUsd, { compact: wethUsd >= 10_000 }),
      icon: "mWETH" as const,
    },
    {
      label: "USDC Vault",
      value: isLoading ? null : formatUsd(usdcUsd, { compact: usdcUsd >= 10_000 }),
      icon: "mUSDC" as const,
    },
    {
      label: "APR",
      value: wethData.aprBps !== undefined ? formatBps(wethData.aprBps) : null,
    },
  ];

  return (
    <div className="flex flex-wrap items-start gap-x-12 gap-y-4">
      {stats.map((stat) => (
        <div key={stat.label}>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
            {"icon" in stat && stat.icon && <TokenIcon symbol={stat.icon} size="sm" />}
            {stat.label}
          </div>
          {stat.value === null ? (
            <Skeleton className="h-7 w-20" />
          ) : (
            <div className="text-2xl font-semibold tracking-tight tabular-nums">{stat.value}</div>
          )}
        </div>
      ))}
    </div>
  );
}
