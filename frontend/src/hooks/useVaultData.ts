"use client";

import { useReadContracts } from "wagmi";
import type { Address } from "viem";

import { erc20Abi, mockYieldStrategyAbi, yieldVaultAbi } from "@/lib/contracts/abis";
import type { VaultConfig } from "@/lib/contracts/addresses";

export interface VaultData {
  isLoading: boolean;
  totalAssets?: bigint;
  totalSupply?: bigint;
  performanceFeeBps?: bigint;
  totalYieldHarvested?: bigint;
  lastHarvestAt?: bigint;
  paused?: boolean;
  aprBps?: bigint;
  userShares?: bigint;
  userAssetBalance?: bigint;
  userVaultAssetValue?: bigint;
  allowance?: bigint;
}

/**
 * Aggregates the on-chain reads a vault page needs into a single multicall.
 * Skill: minimize RPC chatter; prefer one batched read over N hooks.
 *
 * The contracts array is typed as `any` because wagmi's `useReadContracts`
 * generic infers a single ABI shape across all entries; we mix vault, ERC20,
 * and strategy ABIs and decode each result manually below.
 */
export function useVaultData(vault: VaultConfig, user?: Address): VaultData {
  const baseContracts = [
    { address: vault.vault, abi: yieldVaultAbi, functionName: "totalAssets" },
    { address: vault.vault, abi: yieldVaultAbi, functionName: "totalSupply" },
    { address: vault.vault, abi: yieldVaultAbi, functionName: "performanceFeeBps" },
    { address: vault.vault, abi: yieldVaultAbi, functionName: "totalYieldHarvested" },
    { address: vault.vault, abi: yieldVaultAbi, functionName: "lastHarvestAt" },
    { address: vault.vault, abi: yieldVaultAbi, functionName: "paused" },
    { address: vault.strategy, abi: mockYieldStrategyAbi, functionName: "aprBps" },
  ];

  const userContracts = user
    ? [
        { address: vault.vault, abi: yieldVaultAbi, functionName: "balanceOf", args: [user] },
        { address: vault.token, abi: erc20Abi, functionName: "balanceOf", args: [user] },
        { address: vault.token, abi: erc20Abi, functionName: "allowance", args: [user, vault.vault] },
      ]
    : [];

  const { data, isLoading } = useReadContracts({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    contracts: [...baseContracts, ...userContracts] as any,
    query: {
      enabled: vault.vault.length > 2,
      refetchInterval: 8_000,
    },
  });

  const v = (i: number) => (data?.[i]?.status === "success" ? (data[i].result as bigint | boolean) : undefined);

  const userShares = user ? (v(7) as bigint | undefined) : undefined;

  const { data: userAssetValue } = useReadContracts({
    contracts:
      userShares !== undefined && userShares > 0n
        ? [
            {
              address: vault.vault,
              abi: yieldVaultAbi,
              functionName: "convertToAssets",
              args: [userShares],
            },
          ]
        : [],
    query: { enabled: userShares !== undefined && userShares > 0n, refetchInterval: 8_000 },
  });

  return {
    isLoading,
    totalAssets: v(0) as bigint | undefined,
    totalSupply: v(1) as bigint | undefined,
    performanceFeeBps: v(2) as bigint | undefined,
    totalYieldHarvested: v(3) as bigint | undefined,
    lastHarvestAt: v(4) as bigint | undefined,
    paused: v(5) as boolean | undefined,
    aprBps: v(6) as bigint | undefined,
    userShares,
    userAssetBalance: user ? (v(8) as bigint | undefined) : undefined,
    allowance: user ? (v(9) as bigint | undefined) : undefined,
    userVaultAssetValue:
      userAssetValue?.[0]?.status === "success" ? (userAssetValue[0].result as bigint) : undefined,
  };
}
