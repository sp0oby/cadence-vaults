"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import type { Address as AddressType } from "viem";
import { sepolia } from "viem/chains";

import { cn, shortenAddress } from "@/lib/utils";

interface AddressProps {
  address: AddressType | string;
  chars?: number;
  className?: string;
  showCopy?: boolean;
  showExplorer?: boolean;
}

export function Address({ address, chars = 4, className, showCopy = true, showExplorer = true }: AddressProps) {
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1_500);
    } catch {
      // Clipboard may be unavailable in insecure contexts
    }
  };

  return (
    <span className={cn("inline-flex items-center gap-1.5 font-mono text-sm", className)}>
      <span>{shortenAddress(address, chars)}</span>
      {showCopy && (
        <button
          type="button"
          onClick={onCopy}
          aria-label={copied ? "Copied" : "Copy address"}
          className="text-muted-foreground hover:text-foreground transition-colors"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
        </button>
      )}
      {showExplorer && (
        <a
          href={`${sepolia.blockExplorers.default.url}/address/${address}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="View on explorer"
          className="text-muted-foreground hover:text-foreground transition-colors"
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      )}
    </span>
  );
}
