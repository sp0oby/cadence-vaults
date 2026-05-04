"use client";

import { useState } from "react";
import { useAccount } from "wagmi";
import { Calendar, Key, Lock, Pause, Play, Trash2, Zap } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/ui/loading-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useSessionKey } from "@/hooks/useSessionKey";
import type { VaultConfig } from "@/lib/contracts/addresses";
import { formatUsd, shortenAddress } from "@/lib/utils";

function formatTimeUntil(unixSeconds: number): string {
  const diff = unixSeconds - Math.floor(Date.now() / 1000);
  if (diff <= 0) return "Now";
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  if (days > 0) return `In ${days}d ${hours}h`;
  const mins = Math.floor((diff % 3600) / 60);
  if (hours > 0) return `In ${hours}h ${mins}m`;
  return `In ${mins}m`;
}

interface Props {
  vault: VaultConfig;
}

export function SessionKeyPanel({ vault }: Props) {
  const { isConnected } = useAccount();
  const session = useSessionKey(vault);
  const [amount, setAmount] = useState("0.1");
  const [intervalDays, setIntervalDays] = useState("7");
  const [maxDeposits, setMaxDeposits] = useState("4");

  const totalCommitted = Number(amount || 0) * Number(maxDeposits || 0);
  const totalUsd = totalCommitted * vault.priceUsd;
  const symbolDisplay = vault.symbol.replace(/^m/, "");

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-md bg-foreground/5 border flex items-center justify-center">
            <Key className="h-4 w-4 text-foreground" />
          </div>
          <div className="flex-1">
            <CardTitle>Recurring Deposits</CardTitle>
            <CardDescription className="mt-0.5">
              Authorize a session key once. Deposits run automatically.
            </CardDescription>
          </div>
          {session.activeSession && (
            <Badge variant="default" className="bg-success/10 text-success border-success/30">
              <span className="h-1.5 w-1.5 rounded-full bg-success animate-pulse" />
              Active
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {!session.activeSession ? (
          <>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Amount" suffix={symbolDisplay}>
                <Input
                  type="text"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
                  className="border-0 bg-transparent text-base h-7 px-0 focus-visible:ring-0 tabular-nums"
                />
              </Field>
              <Field label="Every" suffix="days">
                <Input
                  type="text"
                  inputMode="numeric"
                  value={intervalDays}
                  onChange={(e) => setIntervalDays(e.target.value.replace(/[^0-9]/g, ""))}
                  className="border-0 bg-transparent text-base h-7 px-0 focus-visible:ring-0 tabular-nums"
                />
              </Field>
              <Field label="Max runs" suffix="times">
                <Input
                  type="text"
                  inputMode="numeric"
                  value={maxDeposits}
                  onChange={(e) => setMaxDeposits(e.target.value.replace(/[^0-9]/g, ""))}
                  className="border-0 bg-transparent text-base h-7 px-0 focus-visible:ring-0 tabular-nums"
                />
              </Field>
            </div>

            <div className="rounded-md bg-muted/40 border p-3 space-y-2 text-xs">
              <Row icon={Lock} label="Spending limit" value={`${totalCommitted} ${symbolDisplay} (${formatUsd(totalUsd)})`} />
              <Row icon={Calendar} label="Expires" value={`In ${Number(intervalDays) * Number(maxDeposits)} days`} />
              <Row icon={Zap} label="Permission scope" value={`${shortenAddress(vault.vault)}.deposit() only`} />
            </div>

            <LoadingButton
              size="lg"
              className="w-full"
              loading={session.isCreating}
              loadingText="Generating session key..."
              disabled={!isConnected || !amount || !intervalDays || !maxDeposits}
              onClick={() =>
                session.createSession({
                  amountPerDeposit: amount,
                  intervalDays: Number(intervalDays),
                  maxDeposits: Number(maxDeposits),
                })
              }
            >
              <Key />
              {isConnected ? "Authorize Session Key" : "Connect Wallet to Continue"}
            </LoadingButton>
            {session.error && (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {session.error}
              </div>
            )}
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Session keys are scoped permissions. They can only call{" "}
              <code className="font-mono text-foreground">deposit()</code> on this vault, are limited to your
              configured spending cap, and expire automatically. Revoke any time.
            </p>
          </>
        ) : (
          <>
            <div className="rounded-md bg-card border p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-wider text-muted-foreground">Session Key</span>
                <span className="font-mono text-xs">{shortenAddress(session.activeSession.address)}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <Stat label="Deposits made" value={`${session.activeSession.executed} / ${session.activeSession.maxDeposits}`} />
                <Stat label="Next deposit" value={formatTimeUntil(session.activeSession.nextRunAt)} />
                <Stat label="Per deposit" value={`${session.activeSession.amountPerDeposit} ${symbolDisplay}`} />
                <Stat label="Remaining cap" value={`${session.activeSession.remainingCap} ${symbolDisplay}`} />
              </div>
            </div>
            <div className="flex gap-2">
              <LoadingButton variant="outline" className="flex-1" onClick={() => session.togglePause()} loading={session.isPausing}>
                {session.activeSession.paused ? <Play /> : <Pause />}
                {session.activeSession.paused ? "Resume" : "Pause"}
              </LoadingButton>
              <LoadingButton
                variant="destructive"
                className="flex-1"
                onClick={() => session.revoke()}
                loading={session.isRevoking}
                loadingText="Revoking..."
              >
                <Trash2 />
                Revoke
              </LoadingButton>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Field({ label, suffix, children }: { label: string; suffix: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md border bg-muted/40 p-3">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">{label}</div>
      <div className="flex items-baseline gap-1.5">
        {children}
        <span className="text-xs text-muted-foreground">{suffix}</span>
      </div>
    </div>
  );
}

function Row({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="flex items-center gap-1.5 text-muted-foreground">
        <Icon className="h-3 w-3" />
        {label}
      </span>
      <span className="font-mono text-foreground">{value}</span>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="text-sm font-medium tabular-nums">{value}</div>
    </div>
  );
}
