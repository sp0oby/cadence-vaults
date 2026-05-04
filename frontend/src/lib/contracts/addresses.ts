import { sepolia } from "viem/chains";
import type { Address } from "viem";

export const SUPPORTED_CHAIN_ID = sepolia.id;

/**
 * Contract addresses are loaded from env vars at build time.
 * After deploying with `forge script Deploy.s.sol`, paste the addresses
 * into `.env.local` and restart the dev server.
 */
export const addresses = {
  wethVault: (process.env.NEXT_PUBLIC_WETH_VAULT_ADDRESS ?? "0x") as Address,
  usdcVault: (process.env.NEXT_PUBLIC_USDC_VAULT_ADDRESS ?? "0x") as Address,
  wethToken: (process.env.NEXT_PUBLIC_WETH_TOKEN_ADDRESS ?? "0x") as Address,
  usdcToken: (process.env.NEXT_PUBLIC_USDC_TOKEN_ADDRESS ?? "0x") as Address,
  wethStrategy: (process.env.NEXT_PUBLIC_WETH_STRATEGY_ADDRESS ?? "0x") as Address,
  usdcStrategy: (process.env.NEXT_PUBLIC_USDC_STRATEGY_ADDRESS ?? "0x") as Address,
} as const;

export type VaultKey = "weth" | "usdc";

export interface VaultConfig {
  key: VaultKey;
  vault: Address;
  token: Address;
  strategy: Address;
  symbol: string;
  name: string;
  decimals: number;
  // Display priors used before live data resolves; replaced by on-chain reads
  // at render time.
  priceUsd: number;
}

export const vaults: Record<VaultKey, VaultConfig> = {
  weth: {
    key: "weth",
    vault: addresses.wethVault,
    token: addresses.wethToken,
    strategy: addresses.wethStrategy,
    symbol: "mWETH",
    name: "Mock Wrapped Ether",
    decimals: 18,
    priceUsd: 3500,
  },
  usdc: {
    key: "usdc",
    vault: addresses.usdcVault,
    token: addresses.usdcToken,
    strategy: addresses.usdcStrategy,
    symbol: "mUSDC",
    name: "Mock USD Coin",
    decimals: 6,
    priceUsd: 1,
  },
};

export const vaultList: VaultConfig[] = [vaults.weth, vaults.usdc];
