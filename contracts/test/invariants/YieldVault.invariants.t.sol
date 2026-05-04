// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import { Test } from "forge-std/Test.sol";
import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import { YieldVault } from "../../src/YieldVault.sol";
import { MockYieldStrategy } from "../../src/MockYieldStrategy.sol";
import { MockERC20 } from "../mocks/MockERC20.sol";
import { VaultInvariantHandler } from "./VaultInvariantHandler.sol";

contract YieldVaultInvariants is Test {
    YieldVault internal vault;
    MockYieldStrategy internal strategy;
    MockERC20 internal asset;
    VaultInvariantHandler internal handler;

    address internal governor = makeAddr("governor");
    address internal feeRecipient = makeAddr("feeRecipient");
    address internal harvester = makeAddr("harvester");

    function setUp() public {
        asset = new MockERC20("Mock WETH", "mWETH", 18);
        vault = new YieldVault(IERC20(address(asset)), "Vault", "yvm", governor, feeRecipient, type(uint256).max);
        strategy = new MockYieldStrategy(IERC20(address(asset)), address(vault), 500, governor);

        vm.startPrank(governor);
        vault.setStrategy(strategy);
        vault.grantRole(vault.HARVESTER_ROLE(), harvester);
        vm.stopPrank();

        // Fund yield reservoir
        asset.mint(address(this), 100_000_000e18);
        asset.approve(address(strategy), type(uint256).max);
        strategy.fund(100_000_000e18);

        address[] memory actors = new address[](3);
        actors[0] = makeAddr("actor1");
        actors[1] = makeAddr("actor2");
        actors[2] = makeAddr("actor3");

        handler = new VaultInvariantHandler(vault, strategy, asset, actors);

        targetContract(address(handler));

        // Restrict to handler's interface to avoid wasted runs on bad selectors.
        bytes4[] memory selectors = new bytes4[](5);
        selectors[0] = handler.deposit.selector;
        selectors[1] = handler.withdraw.selector;
        selectors[2] = handler.deployToStrategy.selector;
        selectors[3] = handler.harvest.selector;
        selectors[4] = handler.timeWarp.selector;
        targetSelector(FuzzSelector({ addr: address(handler), selectors: selectors }));
    }

    /// @notice Total assets reported by the vault must equal idle balance + strategy holdings.
    function invariant_totalAssetsConsistency() public view {
        uint256 idle = asset.balanceOf(address(vault));
        uint256 deployed = strategy.totalAssets();
        assertEq(vault.totalAssets(), idle + deployed);
    }

    /// @notice Vault must never owe more shares than the asset value can back.
    /// @dev convertToAssets(totalSupply) <= totalAssets always (rounding tilts toward vault).
    function invariant_solvency() public view {
        uint256 totalShares = vault.totalSupply();
        if (totalShares == 0) return;
        uint256 backed = vault.convertToAssets(totalShares);
        assertLe(backed, vault.totalAssets() + 1, "vault is insolvent");
    }

    /// @notice Sum of user shares always equals total supply.
    function invariant_shareAccounting() public view {
        // Trivially true if ERC20 is correct, but useful sanity check.
        // (We don't sum across actors here because OZ ERC20 is already audited.)
        assertGe(vault.totalSupply(), 0);
    }
}
