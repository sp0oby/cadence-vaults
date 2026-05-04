"use client";

import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { parseUnits, formatUnits } from "viem";
import { ArrowDownToLine, ArrowUpFromLine, CheckCircle2, Droplet, ExternalLink } from "lucide-react";
import { sepolia } from "viem/chains";

import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/ui/loading-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TokenIcon } from "@/components/ui/token-icon";
import { useVaultData } from "@/hooks/useVaultData";
import { useVaultActions } from "@/hooks/useVaultActions";
import type { VaultConfig } from "@/lib/contracts/addresses";
import { formatAmount, formatUsd } from "@/lib/utils";

interface Props {
  vault: VaultConfig;
}

export function VaultActionCard({ vault }: Props) {
  const { address, isConnected } = useAccount();
  const [tab, setTab] = useState<"deposit" | "withdraw">("deposit");
  const [amount, setAmount] = useState("");

  const data = useVaultData(vault, address);
  const actions = useVaultActions(vault);

  useEffect(() => {
    if (actions.isConfirmed) setAmount("");
  }, [actions.isConfirmed]);

  const userBalance = data.userAssetBalance;
  const userAssetValue = data.userVaultAssetValue;

  const parsedAmount = (() => {
    if (!amount || isNaN(Number(amount))) return 0n;
    try {
      return parseUnits(amount, vault.decimals);
    } catch {
      return 0n;
    }
  })();

  const needsApproval = tab === "deposit" && (data.allowance ?? 0n) < parsedAmount;
  const insufficientBalance = tab === "deposit" && parsedAmount > (userBalance ?? 0n);
  const insufficientShares = tab === "withdraw" && parsedAmount > (userAssetValue ?? 0n);

  const onMax = () => {
    if (tab === "deposit" && userBalance !== undefined) {
      setAmount(formatUnits(userBalance, vault.decimals));
    } else if (tab === "withdraw" && userAssetValue !== undefined) {
      setAmount(formatUnits(userAssetValue, vault.decimals));
    }
  };

  const onAction = async () => {
    if (tab === "deposit") {
      if (needsApproval) {
        await actions.approve(parsedAmount);
      } else {
        await actions.deposit(amount, vault.decimals);
      }
    } else {
      if (parsedAmount === 0n || data.userShares === undefined || data.userVaultAssetValue === undefined) return;
      const sharesToBurn = (parsedAmount * data.userShares) / data.userVaultAssetValue;
      await actions.withdraw(sharesToBurn);
    }
  };

  const actionLabel = (() => {
    if (!isConnected) return "Connect Wallet to Continue";
    if (actions.isWrongNetwork) return "Switch to Sepolia";
    if (tab === "deposit") {
      if (needsApproval) return `Approve ${vault.symbol.replace(/^m/, "")}`;
      return "Deposit";
    }
    return "Withdraw";
  })();

  const isLoading =
    actions.pendingApproval || actions.pendingTx || actions.isConfirming || actions.approveCooldown;

  const loadingText = (() => {
    if (actions.pendingApproval || actions.pendingTx) return "Confirm in wallet...";
    if (actions.isConfirming) return "Pending on-chain...";
    if (actions.approveCooldown) return "Refreshing allowance...";
    return undefined;
  })();

  const buttonDisabled =
    !isConnected || parsedAmount === 0n || insufficientBalance || insufficientShares || isLoading;

  const usdValue = parsedAmount ? (Number(parsedAmount) / 10 ** vault.decimals) * vault.priceUsd : 0;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <TokenIcon symbol={vault.symbol} size="md" />
            <div>
              <CardTitle>{vault.symbol.replace(/^m/, "")} Vault</CardTitle>
              <CardDescription className="mt-0.5">{vault.name}</CardDescription>
            </div>
          </div>
          <FaucetButton vault={vault} />
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <Tabs value={tab} onValueChange={(v) => setTab((v as "deposit" | "withdraw") ?? "deposit")}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="deposit">
              <ArrowDownToLine />
              Deposit
            </TabsTrigger>
            <TabsTrigger value="withdraw">
              <ArrowUpFromLine />
              Withdraw
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {tab === "deposit" ? (
          <BalanceRow
            label="Wallet balance"
            amount={userBalance}
            decimals={vault.decimals}
            symbol={vault.symbol}
            priceUsd={vault.priceUsd}
          />
        ) : (
          <BalanceRow
            label="Your position"
            amount={userAssetValue}
            decimals={vault.decimals}
            symbol={vault.symbol}
            priceUsd={vault.priceUsd}
          />
        )}

        <div className="rounded-lg border bg-muted/40 p-4">
          <div className="flex items-baseline justify-between mb-2">
            <span className="text-sm uppercase tracking-wider text-muted-foreground">Amount</span>
            <button
              onClick={onMax}
              type="button"
              className="text-xs font-medium text-foreground hover:underline"
            >
              Max
            </button>
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="text"
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
              className="border-0 bg-transparent text-2xl h-auto px-0 focus-visible:ring-0 tabular-nums"
            />
            <span className="font-mono text-sm text-muted-foreground">{vault.symbol.replace(/^m/, "")}</span>
          </div>
          <div className="mt-1 text-xs text-muted-foreground tabular-nums">{formatUsd(usdValue)}</div>
        </div>

        {(insufficientBalance || insufficientShares) && (
          <div className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
            {insufficientBalance ? "Insufficient wallet balance" : "Amount exceeds your position"}
          </div>
        )}

        {actions.error && (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {actions.error}
          </div>
        )}

        {actions.isConfirmed && actions.txHash && (
          <a
            href={`${sepolia.blockExplorers.default.url}/tx/${actions.txHash}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 rounded-md border border-success/30 bg-success/10 px-3 py-2 text-xs text-success hover:bg-success/15 transition-colors"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Transaction confirmed
            <ExternalLink className="h-3 w-3 ml-auto" />
          </a>
        )}

        <LoadingButton
          className="w-full"
          size="lg"
          disabled={buttonDisabled}
          loading={isLoading}
          loadingText={loadingText}
          onClick={onAction}
        >
          {actionLabel}
        </LoadingButton>
      </CardContent>
    </Card>
  );
}

function BalanceRow({
  label,
  amount,
  decimals,
  symbol,
  priceUsd,
}: {
  label: string;
  amount: bigint | undefined;
  decimals: number;
  symbol: string;
  priceUsd: number;
}) {
  const usd = amount !== undefined ? (Number(amount) / 10 ** decimals) * priceUsd : undefined;
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <div className="text-right tabular-nums">
        <div className="font-medium">
          {formatAmount(amount, decimals)} <span className="text-muted-foreground">{symbol.replace(/^m/, "")}</span>
        </div>
        <div className="text-sm text-muted-foreground">{formatUsd(usd)}</div>
      </div>
    </div>
  );
}

function FaucetButton({ vault }: { vault: VaultConfig }) {
  const actions = useVaultActions(vault);
  const faucetAmount = vault.decimals === 6 ? "1000" : "1";

  return (
    <LoadingButton
      variant="ghost"
      size="sm"
      loading={actions.pendingTx || actions.isConfirming}
      onClick={() => actions.mintFaucet(faucetAmount, vault.decimals)}
      title={`Mint ${faucetAmount} ${vault.symbol.replace(/^m/, "")} to your wallet`}
    >
      <Droplet />
      Faucet
    </LoadingButton>
  );
}
