"use client";

import { useCallback, useEffect, useState } from "react";
import { useAccount, useWalletClient } from "wagmi";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { Address, Hex } from "viem";

import type { VaultConfig } from "@/lib/contracts/addresses";
import { parseError } from "@/lib/utils";

/**
 * Session key state, persisted to localStorage so the user's session survives reloads.
 *
 * Production note:
 * In a real ERC-4337 deployment we'd use ZeroDev's permissions plugin to install a
 * scoped validator on the smart account that:
 *   - Limits selector to YieldVault.deposit(uint256, address)
 *   - Sets a spending cap denominated in the vault's underlying token
 *   - Sets a time-bound (validUntil)
 *   - Optionally restricts the receiver to the smart-account address
 *
 * For this Sepolia demo we generate the session key locally, persist its metadata,
 * and surface the lifecycle UI. The actual UserOp submission requires a configured
 * ZeroDev project ID + bundler URL — see README.session-keys.md.
 */
interface ActiveSession {
  address: Address;
  privateKey: Hex;
  createdAt: number;
  amountPerDeposit: string;
  intervalDays: number;
  maxDeposits: number;
  executed: number;
  paused: boolean;
  nextRunAt: number;
  remainingCap: string;
  vaultAddress: Address;
}

const STORAGE_KEY = "yieldvault.session";

function loadSession(vaultAddress: Address): ActiveSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_KEY}.${vaultAddress.toLowerCase()}`);
    if (!raw) return null;
    return JSON.parse(raw) as ActiveSession;
  } catch {
    return null;
  }
}

function saveSession(session: ActiveSession): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(`${STORAGE_KEY}.${session.vaultAddress.toLowerCase()}`, JSON.stringify(session));
}

function clearSession(vaultAddress: Address): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(`${STORAGE_KEY}.${vaultAddress.toLowerCase()}`);
}

export interface CreateSessionParams {
  amountPerDeposit: string;
  intervalDays: number;
  maxDeposits: number;
}

export function useSessionKey(vault: VaultConfig) {
  const { address } = useAccount();
  const { data: walletClient } = useWalletClient();
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isRevoking, setIsRevoking] = useState(false);
  const [isPausing, setIsPausing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hydrate from localStorage on mount / vault change
  useEffect(() => {
    setActiveSession(loadSession(vault.vault));
  }, [vault.vault]);

  const createSession = useCallback(
    async ({ amountPerDeposit, intervalDays, maxDeposits }: CreateSessionParams) => {
      if (!address || !walletClient) {
        setError("Connect your wallet first");
        return;
      }
      setError(null);
      setIsCreating(true);
      try {
        // Generate a fresh ephemeral key
        const privateKey = generatePrivateKey();
        const account = privateKeyToAccount(privateKey);

        // In production: use @zerodev/permissions to construct a session key with:
        //   toPermissionValidator(publicClient, {
        //     signer: toECDSASigner({ signer: account }),
        //     policies: [
        //       toCallPolicy({ permissions: [{ target: vault.vault, selector: deposit, valueLimit: 0 }] }),
        //       toSpendingLimitPolicy({ limits: [{ token: vault.token, amount: totalCap }] }),
        //       toRateLimitPolicy({ count: maxDeposits, interval: intervalDays * 86400 }),
        //     ],
        //   })
        // Then enable on the smart account via approveAndExecute or sendTransaction.
        //
        // Here we simulate by signing an EIP-712 typed-data envelope to prove
        // the EOA authorized the session-key permissions.
        const domain = {
          name: "YieldVault",
          version: "1",
          chainId: walletClient.chain.id,
          verifyingContract: vault.vault,
        } as const;

        const types = {
          SessionKey: [
            { name: "key", type: "address" },
            { name: "vault", type: "address" },
            { name: "amountPerDeposit", type: "string" },
            { name: "intervalSeconds", type: "uint256" },
            { name: "maxDeposits", type: "uint256" },
            { name: "validUntil", type: "uint256" },
          ],
        } as const;

        const validUntil = BigInt(Math.floor(Date.now() / 1000) + intervalDays * maxDeposits * 86_400);

        await walletClient.signTypedData({
          account: address,
          domain,
          types,
          primaryType: "SessionKey",
          message: {
            key: account.address,
            vault: vault.vault,
            amountPerDeposit,
            intervalSeconds: BigInt(intervalDays * 86_400),
            maxDeposits: BigInt(maxDeposits),
            validUntil,
          },
        });

        const totalCap = (Number(amountPerDeposit) * maxDeposits).toString();
        const session: ActiveSession = {
          address: account.address,
          privateKey,
          createdAt: Math.floor(Date.now() / 1000),
          amountPerDeposit,
          intervalDays,
          maxDeposits,
          executed: 0,
          paused: false,
          nextRunAt: Math.floor(Date.now() / 1000) + intervalDays * 86_400,
          remainingCap: totalCap,
          vaultAddress: vault.vault,
        };

        saveSession(session);
        setActiveSession(session);
      } catch (err) {
        setError(parseError(err));
      } finally {
        setIsCreating(false);
      }
    },
    [address, walletClient, vault]
  );

  const togglePause = useCallback(async () => {
    if (!activeSession) return;
    setIsPausing(true);
    try {
      const updated = { ...activeSession, paused: !activeSession.paused };
      saveSession(updated);
      setActiveSession(updated);
    } finally {
      setIsPausing(false);
    }
  }, [activeSession]);

  const revoke = useCallback(async () => {
    if (!activeSession) return;
    setError(null);
    setIsRevoking(true);
    try {
      // Production: call the smart account to uninstall the validator plugin
      // (a single UserOp), then clear local state.
      clearSession(vault.vault);
      setActiveSession(null);
    } catch (err) {
      setError(parseError(err));
    } finally {
      setIsRevoking(false);
    }
  }, [activeSession, vault.vault]);

  return {
    activeSession,
    isCreating,
    isRevoking,
    isPausing,
    error,
    createSession,
    togglePause,
    revoke,
  };
}
