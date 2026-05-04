"use client";

import { useState } from "react";

import { VaultActionCard } from "@/components/vault/vault-action-card";
import { VaultStats } from "@/components/vault/vault-stats";
import { ActivityFeed } from "@/components/vault/activity-feed";
import { PositionOverview } from "@/components/vault/position-overview";
import { PerformanceChart } from "@/components/vault/performance-chart";
import { SessionKeyPanel } from "@/components/session/session-key-panel";
import { TokenIcon } from "@/components/ui/token-icon";
import { vaultList, type VaultKey } from "@/lib/contracts/addresses";
import { cn } from "@/lib/utils";

export default function Home() {
  const [activeVault, setActiveVault] = useState<VaultKey>("weth");
  const selectedVault = vaultList.find((v) => v.key === activeVault) ?? vaultList[0];

  return (
    <div className="mx-auto max-w-7xl px-6 py-12 space-y-10">
      <section className="space-y-5 max-w-3xl animate-fade-in">
        <h1 className="text-5xl md:text-6xl font-semibold tracking-tight text-balance">
          Set-and-forget yield.
        </h1>
        <p className="text-lg text-muted-foreground max-w-xl text-balance leading-relaxed">
          ERC-4626 vaults with automated, self-custodial deposits. Authorize once, earn continuously, withdraw any time.
        </p>
      </section>

      <section className="flex items-center gap-2 animate-slide-up">
        {vaultList.map((vault) => (
          <button
            key={vault.key}
            type="button"
            onClick={() => setActiveVault(vault.key)}
            className={cn(
              "flex items-center gap-2.5 rounded-md border px-4 py-2 text-base font-medium transition-colors",
              activeVault === vault.key
                ? "bg-foreground text-background border-foreground"
                : "bg-transparent border-border text-muted-foreground hover:text-foreground hover:bg-accent"
            )}
          >
            <TokenIcon symbol={vault.symbol} size="sm" className={cn(activeVault === vault.key ? "bg-background text-foreground" : "")} />
            {vault.symbol.replace(/^m/, "")}
          </button>
        ))}
      </section>

      <section className="animate-slide-up">
        <VaultStats vault={selectedVault} />
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-6 animate-slide-up">
        <div className="space-y-6">
          <PerformanceChart vault={selectedVault} />
          <VaultActionCard vault={selectedVault} />
          <SessionKeyPanel vault={selectedVault} />
        </div>
        <div className="space-y-6">
          <PositionOverview vaults={vaultList} />
          <ActivityFeed vaults={[selectedVault]} />
        </div>
      </section>
    </div>
  );
}
