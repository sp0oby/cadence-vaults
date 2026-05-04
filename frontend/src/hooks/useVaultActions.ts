"use client";

import { useCallback, useState } from "react";
import { useAccount, useChainId, useSwitchChain, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { parseUnits, type Address } from "viem";
import { sepolia } from "viem/chains";

import { erc20Abi, yieldVaultAbi } from "@/lib/contracts/abis";
import type { VaultConfig } from "@/lib/contracts/addresses";
import { parseError } from "@/lib/utils";

type ActionState = {
  /** Set immediately on click; cleared in finally{} after wallet round-trip. */
  pendingApproval: boolean;
  /** Set after approval confirms; cleared after refetch window so allowance has time to propagate. */
  approveCooldown: boolean;
  pendingTx: boolean;
  error: string | null;
  txHash: Address | null;
};

const initialState: ActionState = {
  pendingApproval: false,
  approveCooldown: false,
  pendingTx: false,
  error: null,
  txHash: null,
};

/**
 * Wraps approve + deposit/withdraw flows with the dual-state pattern from the
 * frontend QA skill (avoids double-approval bugs across the wallet→cache gap).
 */
export function useVaultActions(vault: VaultConfig) {
  const { address } = useAccount();
  const chainId = useChainId();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const [state, setState] = useState<ActionState>(initialState);
  const [waitHash, setWaitHash] = useState<Address | null>(null);

  const { isLoading: isConfirming, isSuccess: isConfirmed } = useWaitForTransactionReceipt({
    hash: waitHash ?? undefined,
    query: { enabled: !!waitHash },
  });

  const ensureCorrectNetwork = useCallback(async () => {
    if (chainId !== sepolia.id) {
      await switchChainAsync({ chainId: sepolia.id });
    }
  }, [chainId, switchChainAsync]);

  const setError = (err: unknown) => setState((s) => ({ ...s, error: parseError(err) }));
  const clearError = () => setState((s) => ({ ...s, error: null }));

  const approve = useCallback(
    async (amount: bigint) => {
      if (!address) return;
      clearError();
      setState((s) => ({ ...s, pendingApproval: true }));
      try {
        await ensureCorrectNetwork();
        const hash = await writeContractAsync({
          address: vault.token,
          abi: erc20Abi,
          functionName: "approve",
          args: [vault.vault, amount],
        });
        setState((s) => ({ ...s, txHash: hash, approveCooldown: true }));
        setWaitHash(hash);
        // Cooldown gives allowance refetch a beat to propagate
        setTimeout(() => setState((s) => ({ ...s, approveCooldown: false })), 4_000);
      } catch (err) {
        setError(err);
      } finally {
        setState((s) => ({ ...s, pendingApproval: false }));
      }
    },
    [address, ensureCorrectNetwork, vault, writeContractAsync]
  );

  const deposit = useCallback(
    async (amountStr: string, decimals: number) => {
      if (!address) return;
      clearError();
      setState((s) => ({ ...s, pendingTx: true }));
      try {
        await ensureCorrectNetwork();
        const amount = parseUnits(amountStr, decimals);
        const hash = await writeContractAsync({
          address: vault.vault,
          abi: yieldVaultAbi,
          functionName: "deposit",
          args: [amount, address],
        });
        setState((s) => ({ ...s, txHash: hash }));
        setWaitHash(hash);
      } catch (err) {
        setError(err);
      } finally {
        setState((s) => ({ ...s, pendingTx: false }));
      }
    },
    [address, ensureCorrectNetwork, vault, writeContractAsync]
  );

  const withdraw = useCallback(
    async (sharesAmount: bigint) => {
      if (!address) return;
      clearError();
      setState((s) => ({ ...s, pendingTx: true }));
      try {
        await ensureCorrectNetwork();
        const hash = await writeContractAsync({
          address: vault.vault,
          abi: yieldVaultAbi,
          functionName: "redeem",
          args: [sharesAmount, address, address],
        });
        setState((s) => ({ ...s, txHash: hash }));
        setWaitHash(hash);
      } catch (err) {
        setError(err);
      } finally {
        setState((s) => ({ ...s, pendingTx: false }));
      }
    },
    [address, ensureCorrectNetwork, vault, writeContractAsync]
  );

  const mintFaucet = useCallback(
    async (amountStr: string, decimals: number) => {
      if (!address) return;
      clearError();
      setState((s) => ({ ...s, pendingTx: true }));
      try {
        await ensureCorrectNetwork();
        const amount = parseUnits(amountStr, decimals);
        const hash = await writeContractAsync({
          address: vault.token,
          abi: erc20Abi,
          functionName: "mint",
          args: [address, amount],
        });
        setState((s) => ({ ...s, txHash: hash }));
        setWaitHash(hash);
      } catch (err) {
        setError(err);
      } finally {
        setState((s) => ({ ...s, pendingTx: false }));
      }
    },
    [address, ensureCorrectNetwork, vault, writeContractAsync]
  );

  const reset = useCallback(() => {
    setState(initialState);
    setWaitHash(null);
  }, []);

  return {
    ...state,
    isConfirming,
    isConfirmed,
    isWrongNetwork: chainId !== sepolia.id,
    approve,
    deposit,
    withdraw,
    mintFaucet,
    switchToSepolia: ensureCorrectNetwork,
    clearError,
    reset,
  };
}
