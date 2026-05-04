import { GraphQLClient, gql } from "graphql-request";

const endpoint = process.env.NEXT_PUBLIC_SUBGRAPH_URL ?? "";

export const subgraphClient = endpoint ? new GraphQLClient(endpoint) : null;

export interface VaultActivity {
  id: string;
  type: "deposit" | "withdraw" | "harvest";
  user: string;
  vault: string;
  assets: string;
  shares?: string;
  fee?: string;
  timestamp: string;
  txHash: string;
}

interface DepositEntity {
  id: string;
  sender: string;
  owner: string;
  vault: { id: string };
  assets: string;
  shares: string;
  blockTimestamp: string;
  transactionHash: string;
}

interface WithdrawEntity {
  id: string;
  sender: string;
  receiver: string;
  owner: string;
  vault: { id: string };
  assets: string;
  shares: string;
  blockTimestamp: string;
  transactionHash: string;
}

interface HarvestEntity {
  id: string;
  vault: { id: string };
  grossYield: string;
  fee: string;
  netYield: string;
  blockTimestamp: string;
  transactionHash: string;
}

const RECENT_ACTIVITY_QUERY = gql`
  query RecentActivity($vault: String!, $first: Int!) {
    deposits(where: { vault: $vault }, orderBy: blockTimestamp, orderDirection: desc, first: $first) {
      id
      sender
      owner
      vault { id }
      assets
      shares
      blockTimestamp
      transactionHash
    }
    withdraws(where: { vault: $vault }, orderBy: blockTimestamp, orderDirection: desc, first: $first) {
      id
      sender
      receiver
      owner
      vault { id }
      assets
      shares
      blockTimestamp
      transactionHash
    }
    harvests(where: { vault: $vault }, orderBy: blockTimestamp, orderDirection: desc, first: $first) {
      id
      vault { id }
      grossYield
      fee
      netYield
      blockTimestamp
      transactionHash
    }
  }
`;

export async function fetchRecentActivity(vaultAddress: string, first = 10): Promise<VaultActivity[]> {
  if (!subgraphClient) return [];

  try {
    const data = await subgraphClient.request<{
      deposits: DepositEntity[];
      withdraws: WithdrawEntity[];
      harvests: HarvestEntity[];
    }>(RECENT_ACTIVITY_QUERY, { vault: vaultAddress.toLowerCase(), first });

    const deposits: VaultActivity[] = data.deposits.map((d) => ({
      id: d.id,
      type: "deposit",
      user: d.owner,
      vault: d.vault.id,
      assets: d.assets,
      shares: d.shares,
      timestamp: d.blockTimestamp,
      txHash: d.transactionHash,
    }));
    const withdraws: VaultActivity[] = data.withdraws.map((w) => ({
      id: w.id,
      type: "withdraw",
      user: w.owner,
      vault: w.vault.id,
      assets: w.assets,
      shares: w.shares,
      timestamp: w.blockTimestamp,
      txHash: w.transactionHash,
    }));
    const harvests: VaultActivity[] = data.harvests.map((h) => ({
      id: h.id,
      type: "harvest",
      user: "0x0000000000000000000000000000000000000000",
      vault: h.vault.id,
      assets: h.netYield,
      fee: h.fee,
      timestamp: h.blockTimestamp,
      txHash: h.transactionHash,
    }));

    return [...deposits, ...withdraws, ...harvests]
      .sort((a, b) => Number(b.timestamp) - Number(a.timestamp))
      .slice(0, first);
  } catch (err) {
    console.warn("[subgraph] query failed", err);
    return [];
  }
}
