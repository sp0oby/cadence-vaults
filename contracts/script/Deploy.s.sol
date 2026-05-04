// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import { Script, console2 } from "forge-std/Script.sol";
import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import { YieldVault } from "../src/YieldVault.sol";
import { MockYieldStrategy } from "../src/MockYieldStrategy.sol";
import { MockERC20 } from "../test/mocks/MockERC20.sol";

/// @title Deploy
/// @notice Sepolia deployment script.
/// @dev Sepolia doesn't have a canonical USDC/WETH that supports minting freely,
///      so we deploy our own MockERC20s to give the demo realistic UX without
///      gating users behind faucets. Logs all addresses for the frontend config.
contract Deploy is Script {
    // Deployment config
    uint256 internal constant INITIAL_APR_BPS = 500; // 5% APR
    uint256 internal constant PERFORMANCE_FEE_BPS = 1_000; // 10% of yield
    uint256 internal constant MAX_DEPOSIT_LIMIT_WETH = 10_000 ether;
    uint256 internal constant MAX_DEPOSIT_LIMIT_USDC = 10_000_000e6;
    uint256 internal constant YIELD_RESERVOIR_WETH = 100 ether;
    uint256 internal constant YIELD_RESERVOIR_USDC = 100_000e6;

    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(deployerKey);
        address feeRecipient = vm.envOr("FEE_RECIPIENT", deployer);

        console2.log("Deployer:", deployer);
        console2.log("Fee recipient:", feeRecipient);

        vm.startBroadcast(deployerKey);

        // ── Deploy mock underlying tokens ───────────────────────────────
        MockERC20 mockWETH = new MockERC20("Mock Wrapped Ether", "mWETH", 18);
        MockERC20 mockUSDC = new MockERC20("Mock USD Coin", "mUSDC", 6);

        // Mint generous initial supply to deployer (for funding reservoirs and demo)
        mockWETH.mint(deployer, 1_000 ether);
        mockUSDC.mint(deployer, 1_000_000e6);

        // ── Deploy WETH vault ───────────────────────────────────────────
        YieldVault wethVault = new YieldVault(
            IERC20(address(mockWETH)),
            "Yield Vault Mock WETH",
            "yvmWETH",
            deployer,
            feeRecipient,
            MAX_DEPOSIT_LIMIT_WETH
        );
        MockYieldStrategy wethStrategy =
            new MockYieldStrategy(IERC20(address(mockWETH)), address(wethVault), INITIAL_APR_BPS, deployer);
        wethVault.setStrategy(wethStrategy);
        wethVault.setPerformanceFeeBps(PERFORMANCE_FEE_BPS);

        // Fund yield reservoir
        mockWETH.approve(address(wethStrategy), YIELD_RESERVOIR_WETH);
        wethStrategy.fund(YIELD_RESERVOIR_WETH);

        // ── Deploy USDC vault ───────────────────────────────────────────
        YieldVault usdcVault = new YieldVault(
            IERC20(address(mockUSDC)),
            "Yield Vault Mock USDC",
            "yvmUSDC",
            deployer,
            feeRecipient,
            MAX_DEPOSIT_LIMIT_USDC
        );
        MockYieldStrategy usdcStrategy =
            new MockYieldStrategy(IERC20(address(mockUSDC)), address(usdcVault), INITIAL_APR_BPS, deployer);
        usdcVault.setStrategy(usdcStrategy);
        usdcVault.setPerformanceFeeBps(PERFORMANCE_FEE_BPS);

        mockUSDC.approve(address(usdcStrategy), YIELD_RESERVOIR_USDC);
        usdcStrategy.fund(YIELD_RESERVOIR_USDC);

        vm.stopBroadcast();

        // ── Log all deployed addresses ──────────────────────────────────
        console2.log("");
        console2.log("=== Deployment complete ===");
        console2.log("MockWETH:       ", address(mockWETH));
        console2.log("MockUSDC:       ", address(mockUSDC));
        console2.log("WETH Vault:     ", address(wethVault));
        console2.log("WETH Strategy:  ", address(wethStrategy));
        console2.log("USDC Vault:     ", address(usdcVault));
        console2.log("USDC Strategy:  ", address(usdcStrategy));
    }
}
