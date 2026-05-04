"use client";

import { useState } from "react";
import { useAccount, useConnect, useDisconnect, useChainId, useSwitchChain } from "wagmi";
import { sepolia } from "viem/chains";
import { Wallet, LogOut, AlertTriangle, ChevronDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/ui/loading-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { shortenAddress } from "@/lib/utils";

export function WalletButton() {
  const { address, isConnected } = useAccount();
  const { connectors, connectAsync, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const chainId = useChainId();
  const { switchChainAsync, isPending: isSwitching } = useSwitchChain();
  const [open, setOpen] = useState(false);

  const isWrongNetwork = isConnected && chainId !== sepolia.id;

  if (isWrongNetwork) {
    return (
      <LoadingButton
        variant="destructive"
        loading={isSwitching}
        loadingText="Switching..."
        onClick={() => switchChainAsync({ chainId: sepolia.id }).catch(() => {})}
      >
        <AlertTriangle />
        Switch to Sepolia
      </LoadingButton>
    );
  }

  if (isConnected && address) {
    return (
      <div className="flex items-center gap-2">
        <div className="hidden sm:flex items-center gap-2 rounded-md border bg-card px-3 py-1.5 text-xs">
          <span className="h-1.5 w-1.5 rounded-full bg-success" />
          <span className="text-muted-foreground">Sepolia</span>
        </div>
        <Button variant="outline" onClick={() => disconnect()} className="font-mono">
          <Wallet />
          {shortenAddress(address)}
          <LogOut />
        </Button>
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <Wallet />
        Connect Wallet
        <ChevronDown />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Connect a wallet</DialogTitle>
          <DialogDescription>Choose how you'd like to sign in.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2 mt-2">
          {connectors.map((c) => (
            <Button
              key={c.uid}
              variant="outline"
              className="justify-between h-12"
              disabled={isPending}
              onClick={async () => {
                try {
                  await connectAsync({ connector: c });
                  setOpen(false);
                } catch {
                  // user rejected, silent
                }
              }}
            >
              <span>{c.name}</span>
              <span className="text-xs text-muted-foreground">
                {c.id === "injected" ? "Browser" : c.id === "coinbaseWallet" ? "Coinbase" : "WalletConnect"}
              </span>
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
