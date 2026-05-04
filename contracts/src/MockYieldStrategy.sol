// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { SafeERC20 } from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";

import { IYieldStrategy } from "./interfaces/IYieldStrategy.sol";

/// @title MockYieldStrategy
/// @notice Simulated yield strategy for testnet demos.
/// @dev Accrues yield linearly at a fixed APR. In production this would be
///      replaced by an Aave/Morpho/Compound adapter. The accrual model uses
///      simple interest: `yield = principal * apr * elapsed / (BPS * SECONDS_PER_YEAR)`.
///      Yield must be funded externally (in production, by the underlying protocol;
///      here, by anyone calling `fund()`).
contract MockYieldStrategy is IYieldStrategy, Ownable {
    using SafeERC20 for IERC20;

    uint256 public constant BPS_DENOMINATOR = 10_000;
    uint256 public constant SECONDS_PER_YEAR = 365 days;

    IERC20 public immutable underlying;
    address public immutable vault;

    /// @notice Annualized yield rate in basis points (e.g. 500 = 5% APR).
    uint256 public aprBps;

    /// @notice Principal currently deployed (excludes pending yield reservoir).
    uint256 public principal;

    /// @notice Last timestamp at which yield was settled into `accruedYield`.
    uint64 public lastAccrualAt;

    /// @notice Yield accrued but not yet harvested.
    uint256 public accruedYield;

    /// @notice External funding pool used to pay out simulated yield.
    uint256 public yieldReservoir;

    event YieldFunded(address indexed funder, uint256 amount);
    event AprUpdated(uint256 previousBps, uint256 newBps);

    error OnlyVault();
    error InsufficientReservoir(uint256 requested, uint256 available);

    modifier onlyVault() {
        if (msg.sender != vault) revert OnlyVault();
        _;
    }

    constructor(IERC20 _underlying, address _vault, uint256 _aprBps, address _owner) Ownable(_owner) {
        underlying = _underlying;
        vault = _vault;
        aprBps = _aprBps;
        lastAccrualAt = uint64(block.timestamp);
    }

    /// @inheritdoc IYieldStrategy
    function asset() external view override returns (address) {
        return address(underlying);
    }

    /// @inheritdoc IYieldStrategy
    /// @dev Includes principal + accrued yield (settled and pending) so the vault
    ///      sees a smoothly increasing share price between harvests.
    function totalAssets() external view override returns (uint256) {
        return principal + accruedYield + _pendingYield();
    }

    /// @inheritdoc IYieldStrategy
    function deposit(uint256 amount) external override onlyVault {
        _accrue();
        underlying.safeTransferFrom(msg.sender, address(this), amount);
        principal += amount;
    }

    /// @inheritdoc IYieldStrategy
    /// @dev Withdraws from principal first; if requested amount exceeds principal,
    ///      we cap at principal. Yield must be harvested separately.
    function withdraw(uint256 amount) external override onlyVault returns (uint256 withdrawn) {
        _accrue();
        withdrawn = amount > principal ? principal : amount;
        principal -= withdrawn;
        underlying.safeTransfer(vault, withdrawn);
    }

    /// @inheritdoc IYieldStrategy
    function harvest() external override onlyVault returns (uint256 harvested) {
        _accrue();
        harvested = accruedYield;
        if (harvested == 0) return 0;
        if (harvested > yieldReservoir) revert InsufficientReservoir(harvested, yieldReservoir);

        accruedYield = 0;
        yieldReservoir -= harvested;
        underlying.safeTransfer(vault, harvested);
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // Reservoir management (testnet only)
    // ─────────────────────────────────────────────────────────────────────────────

    /// @notice Top up the yield reservoir. Anyone can fund.
    function fund(uint256 amount) external {
        underlying.safeTransferFrom(msg.sender, address(this), amount);
        yieldReservoir += amount;
        emit YieldFunded(msg.sender, amount);
    }

    function setApr(uint256 newAprBps) external onlyOwner {
        _accrue();
        emit AprUpdated(aprBps, newAprBps);
        aprBps = newAprBps;
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // Internal
    // ─────────────────────────────────────────────────────────────────────────────

    function _accrue() internal {
        uint256 pending = _pendingYield();
        if (pending > 0) {
            // Cap accrual to whatever the reservoir can actually pay.
            // This keeps `totalAssets()` honest and prevents a runaway claim.
            if (pending > yieldReservoir - accruedYield) {
                pending = yieldReservoir > accruedYield ? yieldReservoir - accruedYield : 0;
            }
            accruedYield += pending;
        }
        lastAccrualAt = uint64(block.timestamp);
    }

    function _pendingYield() internal view returns (uint256) {
        if (principal == 0 || aprBps == 0) return 0;
        uint256 elapsed = block.timestamp - lastAccrualAt;
        return (principal * aprBps * elapsed) / (BPS_DENOMINATOR * SECONDS_PER_YEAR);
    }
}
