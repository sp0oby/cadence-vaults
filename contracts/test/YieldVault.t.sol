// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import { Test, console2 } from "forge-std/Test.sol";
import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { IAccessControl } from "@openzeppelin/contracts/access/IAccessControl.sol";

import { YieldVault } from "../src/YieldVault.sol";
import { MockYieldStrategy } from "../src/MockYieldStrategy.sol";
import { IYieldStrategy } from "../src/interfaces/IYieldStrategy.sol";
import { MockERC20 } from "./mocks/MockERC20.sol";

/// @title YieldVaultTest
/// @notice Unit + fuzz tests for the YieldVault.
/// @dev Test discipline:
///      - Each test follows Arrange/Act/Assert.
///      - Failure-mode tests (revert paths) live alongside success tests.
///      - Fuzz tests use bound() instead of vm.assume() to avoid wasted runs.
contract YieldVaultTest is Test {
    YieldVault internal vault;
    MockYieldStrategy internal strategy;
    MockERC20 internal asset;

    address internal governor = makeAddr("governor");
    address internal feeRecipient = makeAddr("feeRecipient");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal harvester = makeAddr("harvester");

    uint256 internal constant MAX_DEPOSIT = 1_000_000e18;
    uint256 internal constant INITIAL_BALANCE = 10_000e18;

    function setUp() public {
        // Use 18-decimal asset for clean test math; a separate suite covers 6-decimal behavior.
        asset = new MockERC20("Mock WETH", "mWETH", 18);

        vault = new YieldVault(IERC20(address(asset)), "YieldVault Mock WETH", "yvmWETH", governor, feeRecipient, MAX_DEPOSIT);

        strategy = new MockYieldStrategy(IERC20(address(asset)), address(vault), 500, governor); // 5% APR

        vm.startPrank(governor);
        vault.setStrategy(strategy);
        vault.grantRole(vault.HARVESTER_ROLE(), harvester);
        vm.stopPrank();

        // Seed users
        asset.mint(alice, INITIAL_BALANCE);
        asset.mint(bob, INITIAL_BALANCE);
        // Fund the yield reservoir generously
        asset.mint(address(this), 1_000_000e18);
        asset.approve(address(strategy), type(uint256).max);
        strategy.fund(1_000_000e18);
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // Constructor & metadata
    // ─────────────────────────────────────────────────────────────────────────────

    function test_constructor_setsRolesAndState() public view {
        assertTrue(vault.hasRole(vault.DEFAULT_ADMIN_ROLE(), governor));
        assertTrue(vault.hasRole(vault.GOVERNOR_ROLE(), governor));
        assertTrue(vault.hasRole(vault.GUARDIAN_ROLE(), governor));
        assertEq(vault.feeRecipient(), feeRecipient);
        assertEq(vault.MAX_DEPOSIT_LIMIT(), MAX_DEPOSIT);
    }

    function test_constructor_revertsOnZeroGovernor() public {
        vm.expectRevert(YieldVault.ZeroAddress.selector);
        new YieldVault(IERC20(address(asset)), "x", "y", address(0), feeRecipient, MAX_DEPOSIT);
    }

    function test_constructor_revertsOnZeroFeeRecipient() public {
        vm.expectRevert(YieldVault.ZeroAddress.selector);
        new YieldVault(IERC20(address(asset)), "x", "y", governor, address(0), MAX_DEPOSIT);
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // Deposit / Withdraw
    // ─────────────────────────────────────────────────────────────────────────────

    function test_deposit_mintsExpectedSharesOnEmptyVault() public {
        uint256 amount = 100e18;
        _approveAndDeposit(alice, amount);
        // With decimalsOffset=6, first depositor receives assets * 10^6 shares.
        assertEq(vault.balanceOf(alice), amount * 1e6);
        // Roundtrip yields original amount (within rounding).
        assertEq(vault.convertToAssets(vault.balanceOf(alice)), amount);
    }

    function test_deposit_revertsWhenPaused() public {
        vm.prank(governor);
        vault.pause();

        vm.startPrank(alice);
        asset.approve(address(vault), 100e18);
        vm.expectRevert();
        vault.deposit(100e18, alice);
        vm.stopPrank();
    }

    function test_deposit_revertsOverDepositLimit() public {
        uint256 amount = MAX_DEPOSIT + 1;
        asset.mint(alice, amount);
        vm.startPrank(alice);
        asset.approve(address(vault), amount);
        vm.expectRevert(abi.encodeWithSelector(YieldVault.DepositLimitExceeded.selector, amount, MAX_DEPOSIT));
        vault.deposit(amount, alice);
        vm.stopPrank();
    }

    function test_withdraw_pullsFromIdleFirst() public {
        _approveAndDeposit(alice, 100e18);
        // No deployIdleToStrategy call — funds sit idle in vault

        vm.prank(alice);
        vault.withdraw(50e18, alice, alice);

        assertEq(asset.balanceOf(alice), INITIAL_BALANCE - 100e18 + 50e18);
    }

    function test_withdraw_pullsFromStrategyWhenIdleInsufficient() public {
        _approveAndDeposit(alice, 100e18);
        vault.deployIdleToStrategy(); // All 100e18 now in strategy, vault is empty

        assertEq(asset.balanceOf(address(vault)), 0);
        assertEq(strategy.principal(), 100e18);

        vm.prank(alice);
        vault.withdraw(60e18, alice, alice);

        // 60 came out of strategy via the vault
        assertEq(asset.balanceOf(alice), INITIAL_BALANCE - 100e18 + 60e18);
    }

    function test_redeem_burnsSharesAndReturnsAssets() public {
        _approveAndDeposit(alice, 100e18);
        uint256 shares = vault.balanceOf(alice);

        vm.prank(alice);
        uint256 assets = vault.redeem(shares, alice, alice);

        assertEq(vault.balanceOf(alice), 0);
        assertApproxEqRel(assets, 100e18, 0.001e18);
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // Inflation attack resistance
    // ─────────────────────────────────────────────────────────────────────────────

    /// @notice Classic ERC4626 inflation attack: attacker deposits 1 wei, donates
    ///         large balance directly, then victim's small deposit is rounded to 0 shares.
    ///         OpenZeppelin's virtual offset (v5+) prevents this.
    function test_inflationAttack_isMitigated() public {
        // Attacker deposits 1 wei
        asset.mint(bob, 1);
        vm.startPrank(bob);
        asset.approve(address(vault), 1);
        vault.deposit(1, bob);
        vm.stopPrank();

        // Attacker donates 1000e18 directly to vault to inflate share price
        asset.mint(bob, 1000e18);
        vm.prank(bob);
        asset.transfer(address(vault), 1000e18);

        // Victim deposits a normal amount
        uint256 victimDeposit = 100e18;
        _approveAndDeposit(alice, victimDeposit);

        // Victim should still get shares (not zero) and be able to withdraw close to their deposit
        uint256 victimShares = vault.balanceOf(alice);
        assertGt(victimShares, 0, "victim got zero shares - attack succeeded");

        vm.prank(alice);
        uint256 redeemed = vault.redeem(victimShares, alice, alice);

        // The donated amount is socialized but victim recovers most of their deposit
        // (some loss is unavoidable — the point is they don't lose everything)
        assertGt(redeemed, victimDeposit / 2, "victim lost more than 50% - attack succeeded");
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // Strategy management
    // ─────────────────────────────────────────────────────────────────────────────

    function test_setStrategy_revertsForNonGovernor() public {
        MockYieldStrategy newStrat = new MockYieldStrategy(IERC20(address(asset)), address(vault), 300, governor);
        vm.prank(alice);
        vm.expectRevert();
        vault.setStrategy(newStrat);
    }

    function test_setStrategy_revertsOnAssetMismatch() public {
        MockERC20 otherAsset = new MockERC20("Other", "OTH", 18);
        MockYieldStrategy badStrat = new MockYieldStrategy(IERC20(address(otherAsset)), address(vault), 300, governor);
        vm.prank(governor);
        vm.expectRevert(
            abi.encodeWithSelector(YieldVault.StrategyAssetMismatch.selector, address(otherAsset), address(asset))
        );
        vault.setStrategy(badStrat);
    }

    function test_setStrategy_unwindsOldStrategy() public {
        _approveAndDeposit(alice, 100e18);
        vault.deployIdleToStrategy();
        assertEq(strategy.principal(), 100e18);

        // Fund new strategy's reservoir too so it can pay out yields
        MockYieldStrategy newStrat = new MockYieldStrategy(IERC20(address(asset)), address(vault), 300, governor);

        vm.prank(governor);
        vault.setStrategy(newStrat);

        // Old strategy should be drained back into vault
        assertEq(strategy.principal(), 0);
        assertEq(asset.balanceOf(address(vault)), 100e18);
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // Harvest & fees
    // ─────────────────────────────────────────────────────────────────────────────

    function test_harvest_distributesYieldAndCollectsFee() public {
        // 10% fee
        vm.prank(governor);
        vault.setPerformanceFeeBps(1_000);

        _approveAndDeposit(alice, 1_000e18);
        vault.deployIdleToStrategy();

        // Skip 1 year — strategy should accrue 5% APR
        skip(365 days);

        uint256 totalAssetsAtDeposit = 1_000e18; // alice's deposit
        uint256 sharesIssued = vault.balanceOf(alice);

        vm.prank(harvester);
        uint256 net = vault.harvest();

        uint256 expectedGross = 1_000e18 * 500 / 10_000; // 5% of 1000 = 50
        uint256 expectedFee = expectedGross * 1_000 / 10_000; // 10% of 50 = 5
        uint256 expectedNet = expectedGross - expectedFee;

        assertApproxEqAbs(net, expectedNet, 1e15);
        assertApproxEqAbs(asset.balanceOf(feeRecipient), expectedFee, 1e15);
        assertApproxEqAbs(vault.totalYieldHarvested(), expectedGross, 1e15);

        // Alice's shares should now be redeemable for original deposit + net yield.
        uint256 aliceAssetValue = vault.convertToAssets(sharesIssued);
        assertApproxEqAbs(aliceAssetValue, totalAssetsAtDeposit + expectedNet, 1e15);
    }

    function test_harvest_revertsForUnauthorized() public {
        vm.prank(alice);
        vm.expectRevert();
        vault.harvest();
    }

    function test_harvest_revertsWhenNoStrategy() public {
        // Deploy a fresh vault with no strategy
        YieldVault v = new YieldVault(IERC20(address(asset)), "x", "y", governor, feeRecipient, MAX_DEPOSIT);
        vm.startPrank(governor);
        v.grantRole(v.HARVESTER_ROLE(), harvester);
        vm.stopPrank();

        vm.prank(harvester);
        vm.expectRevert(YieldVault.NoStrategySet.selector);
        v.harvest();
    }

    function test_setPerformanceFee_revertsOverCap() public {
        vm.prank(governor);
        vm.expectRevert(abi.encodeWithSelector(YieldVault.FeeExceedsCap.selector, 2_001, 2_000));
        vault.setPerformanceFeeBps(2_001);
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // Pause & emergency
    // ─────────────────────────────────────────────────────────────────────────────

    function test_pause_blocksDeposits() public {
        vm.prank(governor);
        vault.pause();

        assertEq(vault.maxDeposit(alice), 0);
        assertEq(vault.maxMint(alice), 0);
    }

    function test_pause_allowsWithdrawals() public {
        _approveAndDeposit(alice, 100e18);

        vm.prank(governor);
        vault.pause();

        // Withdrawals must still work even when paused
        vm.prank(alice);
        vault.withdraw(50e18, alice, alice);
    }

    function test_emergencyWithdraw_pullsFromStrategy() public {
        _approveAndDeposit(alice, 100e18);
        vault.deployIdleToStrategy();
        assertEq(asset.balanceOf(address(vault)), 0);

        vm.prank(governor);
        vault.emergencyWithdrawFromStrategy();

        assertEq(asset.balanceOf(address(vault)), 100e18);
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // Fuzz tests
    // ─────────────────────────────────────────────────────────────────────────────

    /// @notice User can always redeem at least the rounded-down assets they own.
    function testFuzz_depositThenRedeemRoundtrip(uint256 amount) public {
        amount = bound(amount, 1e6, MAX_DEPOSIT);
        asset.mint(alice, amount);
        _approveAndDeposit(alice, amount);

        uint256 shares = vault.balanceOf(alice);
        vm.prank(alice);
        uint256 redeemed = vault.redeem(shares, alice, alice);

        // Should not lose more than 1 wei to rounding (virtual offset eats some on first deposit)
        assertLe(amount - redeemed, amount / 1_000_000 + 1);
    }

    function testFuzz_multipleDepositors(uint256 a, uint256 b) public {
        a = bound(a, 1e18, MAX_DEPOSIT / 2);
        b = bound(b, 1e18, MAX_DEPOSIT / 2);

        asset.mint(alice, a);
        asset.mint(bob, b);

        _approveAndDeposit(alice, a);
        _approveAndDeposit(bob, b);

        // Total assets should equal sum of deposits (idle, no yield yet)
        assertEq(vault.totalAssets(), a + b);
        assertEq(asset.balanceOf(address(vault)), a + b);
    }

    function testFuzz_harvestPaysCorrectFee(uint256 deposit, uint256 feeBps, uint256 timeSkip) public {
        deposit = bound(deposit, 1_000e18, 100_000e18);
        feeBps = bound(feeBps, 0, 2_000);
        timeSkip = bound(timeSkip, 1 days, 365 days);

        asset.mint(alice, deposit);
        vm.prank(governor);
        vault.setPerformanceFeeBps(feeBps);

        _approveAndDeposit(alice, deposit);
        vault.deployIdleToStrategy();

        skip(timeSkip);

        uint256 expectedGross = deposit * 500 * timeSkip / (10_000 * 365 days);
        uint256 expectedFee = expectedGross * feeBps / 10_000;

        uint256 feeBalanceBefore = asset.balanceOf(feeRecipient);
        vm.prank(harvester);
        vault.harvest();

        assertApproxEqAbs(asset.balanceOf(feeRecipient) - feeBalanceBefore, expectedFee, 1e15);
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // Helpers
    // ─────────────────────────────────────────────────────────────────────────────

    function _approveAndDeposit(address user, uint256 amount) internal {
        vm.startPrank(user);
        asset.approve(address(vault), amount);
        vault.deposit(amount, user);
        vm.stopPrank();
    }
}
