import { ExternalLink } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function DocsPage() {
  return (
    <div className="mx-auto max-w-4xl px-6 py-12 space-y-10">
      <section className="space-y-3">
        <h1 className="text-4xl font-semibold tracking-tight">Documentation</h1>
        <p className="text-lg text-muted-foreground leading-relaxed">
          Technical reference for the Cadence protocol architecture, smart contracts, and integrations.
        </p>
      </section>

      <nav className="flex flex-wrap gap-2 text-sm">
        {["Architecture", "Smart Contracts", "Session Keys", "Subgraph", "Deployment"].map(
          (section) => (
            <a
              key={section}
              href={`#${section.toLowerCase().replace(/\s/g, "-")}`}
              className="rounded-md border px-3 py-1.5 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            >
              {section}
            </a>
          )
        )}
      </nav>

      <Section id="architecture" title="Architecture">
        <p>
          Cadence is a non-custodial yield aggregation protocol built on the ERC-4626 tokenized vault
          standard. Users deposit underlying assets (WETH, USDC) and receive vault shares representing
          their proportional claim on the pool.
        </p>
        <p>
          The protocol follows a modular architecture with three primary layers:
        </p>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong>Vault Layer</strong> - ERC-4626 compliant vaults that custody user funds, manage
            share accounting, and enforce access control via OpenZeppelin&apos;s role-based system
            (Governor, Guardian, Harvester).
          </li>
          <li>
            <strong>Strategy Layer</strong> - Pluggable yield strategies that deploy idle capital.
            Strategies implement the <code className="font-mono text-sm bg-muted px-1.5 py-0.5 rounded">IYieldStrategy</code> interface
            and are upgradeable by governance without moving user funds.
          </li>
          <li>
            <strong>Automation Layer</strong> - ERC-4337 account abstraction via ZeroDev session keys
            enables gasless recurring deposits with spending limits and time bounds.
          </li>
        </ul>
      </Section>

      <Section id="smart-contracts" title="Smart Contracts">
        <h3 className="text-lg font-medium mt-6 mb-3">YieldVault.sol</h3>
        <p>
          The core vault contract inherits{" "}
          <code className="font-mono text-sm bg-muted px-1.5 py-0.5 rounded">ERC4626</code>,{" "}
          <code className="font-mono text-sm bg-muted px-1.5 py-0.5 rounded">AccessControl</code>,{" "}
          <code className="font-mono text-sm bg-muted px-1.5 py-0.5 rounded">Pausable</code>, and{" "}
          <code className="font-mono text-sm bg-muted px-1.5 py-0.5 rounded">ReentrancyGuard</code> from
          OpenZeppelin v5.
        </p>
        <div className="rounded-lg border bg-muted/40 p-4 space-y-3 mt-3">
          <DetailRow label="Solidity" value="0.8.24" />
          <DetailRow label="EVM Target" value="Cancun" />
          <DetailRow label="Optimizer" value="200 runs" />
          <DetailRow label="Inflation Protection" value="Virtual offset of 6 decimals" />
          <DetailRow label="Max Performance Fee" value="20% (2000 bps hard cap)" />
          <DetailRow label="Pattern" value="Checks-Effects-Interactions + ReentrancyGuard" />
        </div>

        <h4 className="text-base font-medium mt-5 mb-2">Roles</h4>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="text-left py-2 pr-4 font-medium">Role</th>
                <th className="text-left py-2 font-medium">Permissions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr>
                <td className="py-2.5 pr-4 font-mono text-sm">GOVERNOR_ROLE</td>
                <td className="py-2.5 text-muted-foreground">
                  Set strategy, update fees, pause/unpause
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono text-sm">GUARDIAN_ROLE</td>
                <td className="py-2.5 text-muted-foreground">
                  Pause vault, emergency withdraw from strategy
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono text-sm">HARVESTER_ROLE</td>
                <td className="py-2.5 text-muted-foreground">
                  Call harvest() to realize yield
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <h3 className="text-lg font-medium mt-6 mb-3">IYieldStrategy</h3>
        <p>
          Interface for pluggable strategies. The vault only interacts with strategies through
          this interface, enabling upgrades without migrating user funds.
        </p>
        <CodeBlock>{`interface IYieldStrategy {
    function asset() external view returns (address);
    function totalAssets() external view returns (uint256);
    function deposit(uint256 amount) external;
    function withdraw(uint256 amount) external returns (uint256);
    function harvest() external returns (uint256 yieldAmount);
}`}</CodeBlock>

        <h3 className="text-lg font-medium mt-6 mb-3">MockYieldStrategy.sol</h3>
        <p>
          A deterministic yield simulator for testnet deployment. Accrues linear yield based on a
          configurable APR and a pre-funded yield reservoir. This ensures demo interactions produce
          predictable, verifiable results without external protocol dependencies.
        </p>
      </Section>

      <Section id="session-keys" title="Session Keys">
        <p>
          Cadence uses ERC-4337 account abstraction to enable gasless, automated deposits. Users
          create scoped session keys with:
        </p>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong>Spending limits</strong> - Maximum amount that can be deposited per session
          </li>
          <li>
            <strong>Time bounds</strong> - Session expires after a configurable duration
          </li>
          <li>
            <strong>Target scope</strong> - Keys are bound to a specific vault contract address
          </li>
        </ul>
        <p className="mt-3">
          Session keys are generated client-side using an ephemeral private key. The authorization is
          signed via EIP-712 typed data and persisted in localStorage. In production, these sessions
          are registered on-chain through ZeroDev&apos;s kernel smart account infrastructure.
        </p>
        <CodeBlock>{`// Session key authorization flow
1. Generate ephemeral keypair (viem)
2. Sign EIP-712 typed data (spending limit, expiry, target vault)
3. Register session via ZeroDev SDK (production)
4. Automated deposits execute as UserOperations
5. Bundler submits to EntryPoint, paymaster covers gas`}</CodeBlock>
      </Section>

      <Section id="subgraph" title="Subgraph">
        <p>
          Vault events are indexed by a Graph Protocol subgraph deployed to Subgraph Studio. The
          subgraph tracks:
        </p>
        <div className="rounded-lg border bg-muted/40 p-4 space-y-3 mt-3">
          <DetailRow label="Entities" value="Vault, Deposit, Withdraw, Harvest, UserVaultBalance, VaultDayData" />
          <DetailRow label="Network" value="Sepolia" />
          <DetailRow label="Events Indexed" value="Deposit, Withdraw, Harvested, Transfer" />
          <DetailRow label="Test Framework" value="Matchstick (7 passing tests)" />
        </div>
        <p className="mt-3">
          The frontend queries the subgraph for the activity feed, aggregating deposits, withdrawals,
          and harvest events sorted by timestamp.
        </p>
      </Section>

      <Section id="deployment" title="Deployment">
        <p>Contracts are deployed via Foundry&apos;s scripting framework:</p>
        <CodeBlock>{`# Deploy to Sepolia
forge script script/Deploy.s.sol \\
  --rpc-url $SEPOLIA_RPC_URL \\
  --broadcast \\
  --verify`}</CodeBlock>
        <p className="mt-3">
          The deploy script creates mock tokens (mWETH, mUSDC), vaults, and strategies in a single
          transaction batch. It also funds each strategy&apos;s yield reservoir and sets the initial
          5% APR and 10% performance fee.
        </p>
        <h4 className="text-base font-medium mt-5 mb-2">Frontend Configuration</h4>
        <p>
          After deploying, paste the contract addresses into{" "}
          <code className="font-mono text-sm bg-muted px-1.5 py-0.5 rounded">.env.local</code>:
        </p>
        <CodeBlock>{`NEXT_PUBLIC_WETH_VAULT_ADDRESS=0x...
NEXT_PUBLIC_USDC_VAULT_ADDRESS=0x...
NEXT_PUBLIC_WETH_TOKEN_ADDRESS=0x...
NEXT_PUBLIC_USDC_TOKEN_ADDRESS=0x...
NEXT_PUBLIC_WETH_STRATEGY_ADDRESS=0x...
NEXT_PUBLIC_USDC_STRATEGY_ADDRESS=0x...
NEXT_PUBLIC_SUBGRAPH_URL=https://api.studio.thegraph.com/...`}</CodeBlock>
      </Section>

      <Section id="testing" title="Testing">
        <div className="rounded-lg border bg-muted/40 p-4 space-y-3">
          <DetailRow label="Unit Tests" value="23 tests covering all vault operations" />
          <DetailRow label="Fuzz Tests" value="1000 runs per test (deposit/redeem roundtrip, multi-depositor, harvest fees)" />
          <DetailRow label="Invariant Tests" value="256 runs, depth 128 (solvency, share accounting, total assets consistency)" />
          <DetailRow label="Subgraph Tests" value="7 Matchstick tests (entity creation, aggregation, balance tracking)" />
        </div>
        <CodeBlock>{`# Run contract tests
cd contracts && forge test -vvv

# Run subgraph tests
cd subgraph && npx graph test`}</CodeBlock>
      </Section>

      <Section id="links" title="Links">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <LinkCard
            title="ERC-4626 Standard"
            href="https://eips.ethereum.org/EIPS/eip-4626"
            description="Tokenized vault standard specification"
          />
          <LinkCard
            title="OpenZeppelin v5"
            href="https://docs.openzeppelin.com/contracts/5.x/"
            description="Smart contract library"
          />
          <LinkCard
            title="The Graph"
            href="https://thegraph.com/docs/en/"
            description="Indexing protocol documentation"
          />
          <LinkCard
            title="ZeroDev"
            href="https://docs.zerodev.app/"
            description="Account abstraction SDK"
          />
        </div>
      </Section>
    </div>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20 space-y-3">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      <div className="text-base text-foreground/90 leading-relaxed space-y-3">
        {children}
      </div>
    </section>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="text-sm text-muted-foreground shrink-0">{label}</span>
      <span className="text-sm font-medium text-right">{value}</span>
    </div>
  );
}

function CodeBlock({ children }: { children: string }) {
  return (
    <pre className="mt-3 rounded-lg border bg-muted/40 p-4 overflow-x-auto">
      <code className="text-sm font-mono leading-relaxed">{children}</code>
    </pre>
  );
}

function LinkCard({
  title,
  href,
  description,
}: {
  title: string;
  href: string;
  description: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-start justify-between rounded-lg border p-4 hover:bg-muted/40 transition-colors group"
    >
      <div>
        <div className="font-medium">{title}</div>
        <div className="text-sm text-muted-foreground mt-0.5">{description}</div>
      </div>
      <ExternalLink className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity" />
    </a>
  );
}
