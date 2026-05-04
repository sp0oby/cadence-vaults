"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowDownToLine, ArrowUpFromLine, ExternalLink, Sparkles, RefreshCw } from "lucide-react";
import { sepolia } from "viem/chains";

import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Address } from "@/components/ui/address";
import { fetchRecentActivity, type VaultActivity } from "@/lib/subgraph";
import type { VaultConfig } from "@/lib/contracts/addresses";
import { cn, formatAmount, formatUsd, timeAgo } from "@/lib/utils";

interface Props {
  vaults: VaultConfig[];
}

export function ActivityFeed({ vaults }: Props) {
  const primaryVault = vaults[0];

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["activity", primaryVault.vault],
    queryFn: () => fetchRecentActivity(primaryVault.vault, 12),
    refetchInterval: 30_000,
    enabled: primaryVault.vault.length > 2,
  });

  return (
    <Card id="activity">
      <CardHeader>
        <CardTitle>Recent Activity</CardTitle>
        <CardDescription>Indexed via The Graph</CardDescription>
        <CardAction>
          <Button variant="ghost" size="icon-sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={cn(isFetching && "animate-spin")} />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="px-0 pb-2">
        {isLoading ? (
          <div className="space-y-2 px-4">
            {[...Array(3)].map((_, i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : isError || !data ? (
          <EmptyState message="Subgraph unavailable" />
        ) : data.length === 0 ? (
          <EmptyState message="No activity yet. Be the first to deposit." />
        ) : (
          <div className="divide-y divide-border">
            {data.map((activity) => (
              <ActivityRow key={activity.id} activity={activity} vault={primaryVault} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ActivityRow({ activity, vault }: { activity: VaultActivity; vault: VaultConfig }) {
  const meta = (() => {
    switch (activity.type) {
      case "deposit":
        return { label: "Deposit", icon: ArrowDownToLine, color: "text-success bg-success/10 border-success/20" };
      case "withdraw":
        return { label: "Withdraw", icon: ArrowUpFromLine, color: "text-warning bg-warning/10 border-warning/20" };
      case "harvest":
        return { label: "Harvest", icon: Sparkles, color: "text-foreground bg-foreground/10 border-foreground/20" };
    }
  })();

  const amount = BigInt(activity.assets);
  const usd = (Number(amount) / 10 ** vault.decimals) * vault.priceUsd;

  return (
    <a
      href={`${sepolia.blockExplorers.default.url}/tx/${activity.txHash}`}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-4 px-4 py-3 hover:bg-muted/40 transition-colors group"
    >
      <div className={cn("h-9 w-9 rounded-md border flex items-center justify-center shrink-0", meta.color)}>
        <meta.icon className="h-4 w-4" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">{meta.label}</span>
          {activity.type !== "harvest" && (
            <Address
              address={activity.user}
              chars={3}
              showCopy={false}
              showExplorer={false}
              className="text-xs text-muted-foreground"
            />
          )}
        </div>
        <div className="text-xs text-muted-foreground mt-0.5">{timeAgo(BigInt(activity.timestamp))}</div>
      </div>
      <div className="text-right shrink-0">
        <div className="text-sm font-medium tabular-nums">
          {formatAmount(amount, vault.decimals)}{" "}
          <span className="text-muted-foreground text-xs">{vault.symbol.replace(/^m/, "")}</span>
        </div>
        <div className="text-xs text-muted-foreground tabular-nums">{formatUsd(usd)}</div>
      </div>
      <ExternalLink className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity ml-2" />
    </a>
  );
}

function EmptyState({ message }: { message: string }) {
  return <div className="px-4 pb-4 pt-2 text-sm text-muted-foreground text-center">{message}</div>;
}
