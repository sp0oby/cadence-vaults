"use client";

import { useMemo, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ExternalLink,
  Sparkles,
  RefreshCw,
  Filter,
} from "lucide-react";
import { sepolia } from "viem/chains";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Address } from "@/components/ui/address";
import { TokenIcon } from "@/components/ui/token-icon";
import { fetchRecentActivity, type VaultActivity } from "@/lib/subgraph";
import { vaultList, type VaultConfig, type VaultKey } from "@/lib/contracts/addresses";
import { cn, formatAmount, formatUsd, timeAgo } from "@/lib/utils";

type ActivityFilter = "all" | "deposit" | "withdraw" | "harvest";

export default function ActivityPage() {
  const [selectedVault, setSelectedVault] = useState<VaultKey | "all">("all");
  const [filter, setFilter] = useState<ActivityFilter>("all");

  const vaultsToQuery = useMemo(
    () => (selectedVault === "all" ? vaultList : vaultList.filter((v) => v.key === selectedVault)),
    [selectedVault]
  );

  const queries = useQueries({
    queries: vaultList.map((vault) => ({
      queryKey: ["activity-page", vault.vault],
      queryFn: () => fetchRecentActivity(vault.vault, 50),
      refetchInterval: 15_000,
      enabled: vault.vault.length > 2,
    })),
  });

  const activeVaultKeys = new Set(vaultsToQuery.map((v) => v.key));

  const isLoading = queries.some((q) => q.isLoading);
  const isFetching = queries.some((q) => q.isFetching);

  const allActivities = queries
    .flatMap((q, i) =>
      activeVaultKeys.has(vaultList[i].key)
        ? (q.data ?? []).map((a) => ({ ...a, vaultConfig: vaultList[i] }))
        : []
    )
    .filter((a) => filter === "all" || a.type === filter)
    .sort((a, b) => Number(b.timestamp) - Number(a.timestamp));

  const refetchAll = () => {
    queries.forEach((q) => q.refetch());
  };

  const filters: { key: ActivityFilter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "deposit", label: "Deposits" },
    { key: "withdraw", label: "Withdrawals" },
    { key: "harvest", label: "Harvests" },
  ];

  return (
    <div className="mx-auto max-w-7xl px-6 py-12 space-y-8">
      <section className="space-y-3">
        <h1 className="text-4xl font-semibold tracking-tight">Activity</h1>
        <p className="text-lg text-muted-foreground">
          Real-time event feed indexed by The Graph subgraph.
        </p>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5">
          {(["all", ...vaultList.map((v) => v.key)] as const).map((key) => {
            const vault = vaultList.find((v) => v.key === key);
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedVault(key as VaultKey | "all")}
                className={cn(
                  "flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors",
                  selectedVault === key
                    ? "bg-foreground text-background border-foreground"
                    : "bg-transparent border-border text-muted-foreground hover:text-foreground hover:bg-accent"
                )}
              >
                {vault ? (
                  <>
                    <TokenIcon
                      symbol={vault.symbol}
                      size="sm"
                      className={cn(selectedVault === key ? "bg-background text-foreground" : "")}
                    />
                    {vault.symbol.replace(/^m/, "")}
                  </>
                ) : (
                  "All Vaults"
                )}
              </button>
            );
          })}
        </div>

        <div className="h-6 w-px bg-border hidden sm:block" />

        <div className="flex items-center gap-1.5">
          <Filter className="h-4 w-4 text-muted-foreground mr-1" />
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={cn(
                "rounded-md px-2.5 py-1 text-sm transition-colors",
                filter === f.key
                  ? "bg-muted text-foreground font-medium"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={refetchAll}
          disabled={isFetching}
          className="ml-auto"
        >
          <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
          Refresh
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {allActivities.length > 0
              ? `${allActivities.length} events`
              : "No events found"}
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {isLoading ? (
            <div className="space-y-2 px-6">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          ) : allActivities.length === 0 ? (
            <div className="px-6 py-12 text-center text-muted-foreground">
              {filter !== "all"
                ? `No ${filter} events found. Try changing the filter.`
                : "No activity yet. Deposit into a vault to see events here."}
            </div>
          ) : (
            <div className="divide-y divide-border">
              {allActivities.map((activity) => (
                <ActivityRow
                  key={activity.id}
                  activity={activity}
                  vault={activity.vaultConfig}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function ActivityRow({
  activity,
  vault,
}: {
  activity: VaultActivity;
  vault: VaultConfig;
}) {
  const meta = (() => {
    switch (activity.type) {
      case "deposit":
        return {
          label: "Deposit",
          icon: ArrowDownToLine,
          color: "text-success bg-success/10 border-success/20",
        };
      case "withdraw":
        return {
          label: "Withdraw",
          icon: ArrowUpFromLine,
          color: "text-warning bg-warning/10 border-warning/20",
        };
      case "harvest":
        return {
          label: "Harvest",
          icon: Sparkles,
          color: "text-foreground bg-foreground/10 border-foreground/20",
        };
    }
  })();

  const amount = BigInt(activity.assets);
  const usd = (Number(amount) / 10 ** vault.decimals) * vault.priceUsd;
  const symbolDisplay = vault.symbol.replace(/^m/, "");

  return (
    <a
      href={`${sepolia.blockExplorers.default.url}/tx/${activity.txHash}`}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-4 px-6 py-4 hover:bg-muted/40 transition-colors group"
    >
      <div
        className={cn(
          "h-10 w-10 rounded-md border flex items-center justify-center shrink-0",
          meta.color
        )}
      >
        <meta.icon className="h-4 w-4" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-base font-medium">{meta.label}</span>
          <TokenIcon symbol={vault.symbol} size="sm" />
          <span className="text-sm text-muted-foreground">{symbolDisplay}</span>
        </div>
        <div className="flex items-center gap-3 mt-0.5">
          {activity.type !== "harvest" && (
            <Address
              address={activity.user}
              chars={4}
              showCopy={false}
              showExplorer={false}
              className="text-sm text-muted-foreground"
            />
          )}
          <span className="text-sm text-muted-foreground">
            {timeAgo(BigInt(activity.timestamp))}
          </span>
        </div>
      </div>
      <div className="text-right shrink-0">
        <div className="text-base font-medium tabular-nums">
          {formatAmount(amount, vault.decimals)} {symbolDisplay}
        </div>
        <div className="text-sm text-muted-foreground tabular-nums">
          {formatUsd(usd)}
        </div>
      </div>
      <ExternalLink className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity ml-2" />
    </a>
  );
}
