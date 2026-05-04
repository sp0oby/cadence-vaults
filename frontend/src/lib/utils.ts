import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { formatUnits, type Address } from "viem";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Truncate a 0x address for display. */
export function shortenAddress(address: Address | string, chars = 4): string {
  if (!address || address.length < 10) return address;
  return `${address.slice(0, 2 + chars)}...${address.slice(-chars)}`;
}

/** Format a bigint amount with `decimals` to a human-readable string. */
export function formatAmount(value: bigint | undefined, decimals: number, maxFractionDigits = 4): string {
  if (value === undefined) return "-";
  const raw = formatUnits(value, decimals);
  const num = Number(raw);
  if (!Number.isFinite(num)) return raw;
  if (num === 0) return "0";
  if (num < 0.0001) return "< 0.0001";
  return num.toLocaleString("en-US", {
    maximumFractionDigits: maxFractionDigits,
    minimumFractionDigits: num < 1 ? 4 : 2,
  });
}

/** Format a USD value. */
export function formatUsd(value: number | undefined, opts: { compact?: boolean } = {}): string {
  if (value === undefined || !Number.isFinite(value)) return "-";
  if (opts.compact && value >= 10_000) {
    return value.toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
      notation: "compact",
      maximumFractionDigits: 1,
    });
  }
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  });
}

/** Format a basis-points value as a human percentage (500 to "5.00%"). */
export function formatBps(bps: bigint | number | undefined, fractionDigits = 2): string {
  if (bps === undefined) return "-";
  const num = typeof bps === "bigint" ? Number(bps) : bps;
  return `${(num / 100).toFixed(fractionDigits)}%`;
}

/** Convert a relative timestamp (seconds since epoch) to "2h ago". */
export function timeAgo(timestamp: number | bigint): string {
  const ts = typeof timestamp === "bigint" ? Number(timestamp) : timestamp;
  if (!ts) return "never";
  const diff = Math.floor(Date.now() / 1000) - ts;
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86_400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86_400)}d ago`;
}

/** Parse a contract revert error into a human-readable string. */
export function parseError(err: unknown): string {
  if (!err) return "Unknown error";
  const message = err instanceof Error ? err.message : String(err);

  if (/User rejected/i.test(message)) return "Transaction rejected in wallet";
  if (/insufficient funds/i.test(message)) return "Insufficient ETH for gas";
  if (/ERC20InsufficientBalance/i.test(message)) return "Token balance too low";
  if (/ERC20InsufficientAllowance/i.test(message)) return "Approve the vault first";
  if (/EnforcedPause/i.test(message)) return "Vault is currently paused";
  if (/DepositLimitExceeded/i.test(message)) return "Amount exceeds vault deposit cap";
  if (/AccessControl/i.test(message)) return "You're not authorized for this action";

  const reason = message.match(/reason:\s*([^\n]+)/i)?.[1];
  if (reason) return reason;

  return message.split("\n")[0].slice(0, 140);
}
