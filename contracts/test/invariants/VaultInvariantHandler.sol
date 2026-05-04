// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import { Test } from "forge-std/Test.sol";
import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import { YieldVault } from "../../src/YieldVault.sol";
import { MockYieldStrategy } from "../../src/MockYieldStrategy.sol";
import { MockERC20 } from "../mocks/MockERC20.sol";

/// @title VaultInvariantHandler
/// @notice Bounded actor that drives randomized vault interactions for invariant testing.
/// @dev Without a handler, Foundry's invariant runner would call any function with any args,
///      including reverting paths that don't exercise interesting state. This handler
///      narrows the call space to legal sequences.
contract VaultInvariantHandler is Test {
    YieldVault public immutable vault;
    MockYieldStrategy public immutable strategy;
    MockERC20 public immutable asset;

    address[] public actors;
    mapping(address => bool) internal _isActor;

    uint256 public ghost_totalDeposited;
    uint256 public ghost_totalWithdrawn;

    constructor(YieldVault _vault, MockYieldStrategy _strategy, MockERC20 _asset, address[] memory _actors) {
        vault = _vault;
        strategy = _strategy;
        asset = _asset;
        actors = _actors;
        for (uint256 i = 0; i < _actors.length; i++) {
            _isActor[_actors[i]] = true;
        }
    }

    function deposit(uint256 actorSeed, uint256 amount) external {
        address actor = _pickActor(actorSeed);
        amount = bound(amount, 1e18, 1_000e18);
        asset.mint(actor, amount);

        vm.startPrank(actor);
        asset.approve(address(vault), amount);
        try vault.deposit(amount, actor) {
            ghost_totalDeposited += amount;
        } catch {
            // Reverts (e.g. paused) are acceptable - just don't record the deposit.
        }
        vm.stopPrank();
    }

    function withdraw(uint256 actorSeed, uint256 sharesPct) external {
        address actor = _pickActor(actorSeed);
        uint256 shares = vault.balanceOf(actor);
        if (shares == 0) return;
        sharesPct = bound(sharesPct, 1, 100);
        uint256 sharesToBurn = (shares * sharesPct) / 100;
        if (sharesToBurn == 0) return;

        vm.prank(actor);
        try vault.redeem(sharesToBurn, actor, actor) returns (uint256 assets) {
            ghost_totalWithdrawn += assets;
        } catch {}
    }

    function deployToStrategy() external {
        try vault.deployIdleToStrategy() {} catch {}
    }

    function harvest(address harvester) external {
        if (!vault.hasRole(vault.HARVESTER_ROLE(), harvester)) return;
        vm.prank(harvester);
        try vault.harvest() {} catch {}
    }

    function timeWarp(uint256 elapsed) external {
        elapsed = bound(elapsed, 1 hours, 30 days);
        skip(elapsed);
    }

    function _pickActor(uint256 seed) internal view returns (address) {
        return actors[seed % actors.length];
    }
}
