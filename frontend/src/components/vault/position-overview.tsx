"use client";

import { useAccount } from "wagmi";
import { TrendingUp } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { TokenIcon } from "@/components/ui/token-icon";
import { useVaultData } from "@/hooks/useVaultData";
import type { VaultConfig } from "@/lib/contracts/addresses";
import { cn, formatAmount, formatUsd } from "@/lib/utils";

interface Props {
  vaults: VaultConfig[];
}

export function PositionOverview({ vaults }: Props) {
  const { address, isConnected } = useAccount();

  if (!isConnected) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <TrendingUp className="h-8 w-8 text-muted-foreground mb-3 opacity-50" />
            <p className="text-base text-muted-foreground">Connect your wallet to view your positions</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your Positions</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {vaults.map((vault) => (
          <PositionRow key={vault.key} vault={vault} address={address!} />
        ))}
        <TotalPosition vaults={vaults} address={address!} />
      </CardContent>
    </Card>
  );
}

function PositionRow({ vault, address }: { vault: VaultConfig; address: `0x${string}` }) {
  const data = useVaultData(vault, address);
  const value = data.userVaultAssetValue ?? 0n;
  const usd = (Number(value) / 10 ** vault.decimals) * vault.priceUsd;
  const hasPosition = value > 0n;
  const symbolDisplay = vault.symbol.replace(/^m/, "");

  return (
    <div
      className={cn(
        "flex items-center justify-between rounded-lg border p-3 transition-colors",
        hasPosition ? "bg-muted/40" : "opacity-60"
      )}
    >
      <div className="flex items-center gap-3">
        <TokenIcon symbol={vault.symbol} size="md" />
        <div>
          <div className="text-base font-medium">{symbolDisplay}</div>
          <div className="text-sm text-muted-foreground">{vault.name}</div>
        </div>
      </div>
      <div className="text-right">
        {data.isLoading ? (
          <Skeleton className="h-5 w-16" />
        ) : (
          <>
            <div className="text-base font-medium tabular-nums">
              {formatAmount(value, vault.decimals)} {symbolDisplay}
            </div>
            <div className="text-sm text-muted-foreground tabular-nums">{formatUsd(usd)}</div>
          </>
        )}
      </div>
    </div>
  );
}

function TotalPosition({ vaults, address }: { vaults: VaultConfig[]; address: `0x${string}` }) {
  const wethData = useVaultData(vaults[0], address);
  const usdcData = useVaultData(vaults[1], address);

  const wethUsd = wethData.userVaultAssetValue
    ? (Number(wethData.userVaultAssetValue) / 10 ** vaults[0].decimals) * vaults[0].priceUsd
    : 0;
  const usdcUsd = usdcData.userVaultAssetValue
    ? (Number(usdcData.userVaultAssetValue) / 10 ** vaults[1].decimals) * vaults[1].priceUsd
    : 0;
  const total = wethUsd + usdcUsd;

  return (
    <div className="flex items-center justify-between border-t pt-3 mt-3">
      <span className="text-sm uppercase tracking-wider text-muted-foreground">Total Value</span>
      <span className="text-lg font-semibold tabular-nums">{formatUsd(total)}</span>
    </div>
  );
}
