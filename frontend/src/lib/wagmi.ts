import { http, createConfig } from "wagmi";
import { sepolia } from "wagmi/chains";
import { injected, walletConnect, coinbaseWallet } from "wagmi/connectors";

const wcProjectId = process.env.NEXT_PUBLIC_WC_PROJECT_ID ?? "";

export const wagmiConfig = createConfig({
  chains: [sepolia],
  transports: {
    [sepolia.id]: http(process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL),
  },
  connectors: [
    injected({ shimDisconnect: true }),
    coinbaseWallet({ appName: "Cadence" }),
    ...(wcProjectId
      ? [
          walletConnect({
            projectId: wcProjectId,
            metadata: {
              name: "Cadence",
              description: "Gasless ERC-4626 yield vault with session keys",
              url: "https://yieldvault.example",
              icons: [],
            },
          }),
        ]
      : []),
  ],
  ssr: true,
  // 3s polling per frontend-playbook recommendation - responsive without hammering RPC
  pollingInterval: 3_000,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
