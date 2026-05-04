// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import { ERC4626 } from "@openzeppelin/contracts/token/ERC20/extensions/ERC4626.sol";
import { ERC20 } from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { IERC20Metadata } from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import { SafeERC20 } from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import { AccessControl } from "@openzeppelin/contracts/access/AccessControl.sol";
import { Pausable } from "@openzeppelin/contracts/utils/Pausable.sol";
import { ReentrancyGuard } from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import { Math } from "@openzeppelin/contracts/utils/math/Math.sol";

import { IYieldStrategy } from "./interfaces/IYieldStrategy.sol";

/// @title YieldVault
/// @notice ERC-4626 compliant yield vault with pluggable strategies, role-based access control,
///         and inflation-attack protection via virtual offset.
/// @dev Key design decisions:
///      - Inherits OpenZeppelin's ERC4626 v5+, which includes virtual offset by default.
///      - Strategy is upgradeable by governance but funds always remain custodied by the vault
///        (strategy only holds positions, vault holds liquidity buffer).
///      - Performance fee is denominated in basis points and capped to prevent governance abuse.
///      - SafeERC20 used throughout to handle non-standard tokens (e.g. USDT).
///      - Checks-Effects-Interactions enforced; reentrancy guard layered as defense-in-depth.
contract YieldVault is ERC4626, AccessControl, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;
    using Math for uint256;

    // ─────────────────────────────────────────────────────────────────────────────
    // Roles
    // ─────────────────────────────────────────────────────────────────────────────

    /// @notice Can update strategy, set fees, and pause the vault.
    bytes32 public constant GOVERNOR_ROLE = keccak256("GOVERNOR_ROLE");

    /// @notice Can pause the vault in an emergency (subset of GOVERNOR_ROLE powers).
    bytes32 public constant GUARDIAN_ROLE = keccak256("GUARDIAN_ROLE");

    /// @notice Can call harvest() to realize yield.
    bytes32 public constant HARVESTER_ROLE = keccak256("HARVESTER_ROLE");

    // ─────────────────────────────────────────────────────────────────────────────
    // Constants
    // ─────────────────────────────────────────────────────────────────────────────

    /// @notice Basis points denominator. 10_000 = 100%.
    uint256 public constant BPS_DENOMINATOR = 10_000;

    /// @notice Maximum performance fee (20%). Hard-capped to prevent governance abuse.
    uint256 public constant MAX_PERFORMANCE_FEE_BPS = 2_000;

    /// @notice Maximum deposit limit per transaction. Prevents single-tx domination.
    uint256 public immutable MAX_DEPOSIT_LIMIT;

    // ─────────────────────────────────────────────────────────────────────────────
    // State
    // ─────────────────────────────────────────────────────────────────────────────

    /// @notice The active yield-generating strategy. Address(0) means idle vault.
    IYieldStrategy public strategy;

    /// @notice Performance fee in basis points, charged on harvested yield.
    uint256 public performanceFeeBps;

    /// @notice Recipient of performance fees.
    address public feeRecipient;

    /// @notice Cumulative yield harvested across the vault's lifetime (gross).
    uint256 public totalYieldHarvested;

    /// @notice Last block timestamp at which harvest was successfully called.
    uint64 public lastHarvestAt;

    // ─────────────────────────────────────────────────────────────────────────────
    // Events
    // ─────────────────────────────────────────────────────────────────────────────

    event StrategyUpdated(address indexed previousStrategy, address indexed newStrategy);
    event PerformanceFeeUpdated(uint256 previousFeeBps, uint256 newFeeBps);
    event FeeRecipientUpdated(address indexed previousRecipient, address indexed newRecipient);
    event Harvested(uint256 grossYield, uint256 fee, uint256 netYield, uint64 timestamp);
    event EmergencyWithdraw(address indexed strategy, uint256 amount);

    // ─────────────────────────────────────────────────────────────────────────────
    // Errors
    // ─────────────────────────────────────────────────────────────────────────────

    error ZeroAddress();
    error FeeExceedsCap(uint256 requested, uint256 cap);
    error DepositLimitExceeded(uint256 requested, uint256 limit);
    error StrategyAssetMismatch(address strategyAsset, address vaultAsset);
    error NoStrategySet();

    // ─────────────────────────────────────────────────────────────────────────────
    // Constructor
    // ─────────────────────────────────────────────────────────────────────────────

    /// @param _asset           Underlying ERC20 (e.g. WETH, USDC).
    /// @param _name            Vault share token name.
    /// @param _symbol          Vault share token symbol.
    /// @param _governor        Initial holder of GOVERNOR_ROLE and DEFAULT_ADMIN_ROLE.
    /// @param _feeRecipient    Initial fee recipient.
    /// @param _maxDepositLimit Max deposit allowed in a single tx (in asset units).
    constructor(
        IERC20 _asset,
        string memory _name,
        string memory _symbol,
        address _governor,
        address _feeRecipient,
        uint256 _maxDepositLimit
    )
        ERC4626(_asset)
        ERC20(_name, _symbol)
    {
        if (_governor == address(0) || _feeRecipient == address(0)) revert ZeroAddress();

        _grantRole(DEFAULT_ADMIN_ROLE, _governor);
        _grantRole(GOVERNOR_ROLE, _governor);
        _grantRole(GUARDIAN_ROLE, _governor);
        _grantRole(HARVESTER_ROLE, _governor);

        feeRecipient = _feeRecipient;
        MAX_DEPOSIT_LIMIT = _maxDepositLimit;

        emit FeeRecipientUpdated(address(0), _feeRecipient);
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // ERC4626 overrides
    // ─────────────────────────────────────────────────────────────────────────────

    /// @notice Decimal offset that buffers the virtual share/asset against inflation attacks.
    /// @dev OpenZeppelin ERC4626 v5 mitigates the inflation attack via virtual shares/assets.
    ///      The default offset of 0 leaves a small but real attack surface for low-decimal tokens
    ///      (e.g. USDC has 6 decimals → an attacker can still inflate share price meaningfully).
    ///      Returning 6 means 1 share unit = 1e6 underlying-decimal units of asset, which
    ///      makes the attack uneconomical (attacker would need to donate 1e6+ assets to inflate
    ///      a single share). This is the pattern used by Yearn V3 and Morpho's vaults.
    function _decimalsOffset() internal pure override returns (uint8) {
        return 6;
    }

    /// @notice Total assets under management = idle balance + strategy holdings.
    /// @dev This is the source of truth for share-price calculations.
    function totalAssets() public view override returns (uint256) {
        uint256 idle = IERC20(asset()).balanceOf(address(this));
        if (address(strategy) == address(0)) return idle;
        return idle + strategy.totalAssets();
    }

    /// @notice Maximum deposit a user can make. Returns 0 when paused.
    function maxDeposit(address) public view override returns (uint256) {
        if (paused()) return 0;
        return MAX_DEPOSIT_LIMIT;
    }

    /// @notice Maximum mint a user can request. Returns 0 when paused.
    function maxMint(address) public view override returns (uint256) {
        if (paused()) return 0;
        return convertToShares(MAX_DEPOSIT_LIMIT);
    }

    /// @inheritdoc ERC4626
    function deposit(uint256 assets, address receiver)
        public
        override
        nonReentrant
        whenNotPaused
        returns (uint256)
    {
        if (assets > MAX_DEPOSIT_LIMIT) revert DepositLimitExceeded(assets, MAX_DEPOSIT_LIMIT);
        return super.deposit(assets, receiver);
    }

    /// @inheritdoc ERC4626
    function mint(uint256 shares, address receiver) public override nonReentrant whenNotPaused returns (uint256) {
        uint256 assets = previewMint(shares);
        if (assets > MAX_DEPOSIT_LIMIT) revert DepositLimitExceeded(assets, MAX_DEPOSIT_LIMIT);
        return super.mint(shares, receiver);
    }

    /// @inheritdoc ERC4626
    /// @dev Withdrawals pull from idle buffer first; strategy is unwound only if needed.
    function withdraw(uint256 assets, address receiver, address owner)
        public
        override
        nonReentrant
        returns (uint256)
    {
        _ensureLiquidity(assets);
        return super.withdraw(assets, receiver, owner);
    }

    /// @inheritdoc ERC4626
    function redeem(uint256 shares, address receiver, address owner) public override nonReentrant returns (uint256) {
        uint256 assets = previewRedeem(shares);
        _ensureLiquidity(assets);
        return super.redeem(shares, receiver, owner);
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // Strategy lifecycle
    // ─────────────────────────────────────────────────────────────────────────────

    /// @notice Update the active strategy. Withdraws everything from the old one first.
    /// @dev Asset mismatch is the most common foot-gun here, so we check it explicitly.
    function setStrategy(IYieldStrategy newStrategy) external onlyRole(GOVERNOR_ROLE) {
        if (address(newStrategy) == address(0)) revert ZeroAddress();
        if (newStrategy.asset() != asset()) revert StrategyAssetMismatch(newStrategy.asset(), asset());

        address oldStrategy = address(strategy);
        if (oldStrategy != address(0)) {
            uint256 deployed = IYieldStrategy(oldStrategy).totalAssets();
            if (deployed > 0) {
                IYieldStrategy(oldStrategy).withdraw(deployed);
            }
        }

        strategy = newStrategy;
        emit StrategyUpdated(oldStrategy, address(newStrategy));
    }

    /// @notice Push idle vault balance into the strategy.
    /// @dev Anyone can call — there's no privilege risk and it benefits depositors.
    function deployIdleToStrategy() external whenNotPaused {
        if (address(strategy) == address(0)) revert NoStrategySet();
        uint256 idle = IERC20(asset()).balanceOf(address(this));
        if (idle == 0) return;
        IERC20(asset()).safeIncreaseAllowance(address(strategy), idle);
        strategy.deposit(idle);
    }

    /// @notice Realize yield from the strategy and route fees.
    /// @dev Fee is computed on gross yield, transferred in the same tx. CEI enforced.
    function harvest() external onlyRole(HARVESTER_ROLE) whenNotPaused returns (uint256 netYield) {
        if (address(strategy) == address(0)) revert NoStrategySet();

        uint256 gross = strategy.harvest();
        if (gross == 0) {
            lastHarvestAt = uint64(block.timestamp);
            emit Harvested(0, 0, 0, lastHarvestAt);
            return 0;
        }

        uint256 fee = gross.mulDiv(performanceFeeBps, BPS_DENOMINATOR);
        netYield = gross - fee;

        // Effects
        totalYieldHarvested += gross;
        lastHarvestAt = uint64(block.timestamp);

        // Interactions
        if (fee > 0) {
            IERC20(asset()).safeTransfer(feeRecipient, fee);
        }

        emit Harvested(gross, fee, netYield, lastHarvestAt);
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // Governance
    // ─────────────────────────────────────────────────────────────────────────────

    function setPerformanceFeeBps(uint256 newFeeBps) external onlyRole(GOVERNOR_ROLE) {
        if (newFeeBps > MAX_PERFORMANCE_FEE_BPS) revert FeeExceedsCap(newFeeBps, MAX_PERFORMANCE_FEE_BPS);
        emit PerformanceFeeUpdated(performanceFeeBps, newFeeBps);
        performanceFeeBps = newFeeBps;
    }

    function setFeeRecipient(address newRecipient) external onlyRole(GOVERNOR_ROLE) {
        if (newRecipient == address(0)) revert ZeroAddress();
        emit FeeRecipientUpdated(feeRecipient, newRecipient);
        feeRecipient = newRecipient;
    }

    function pause() external onlyRole(GUARDIAN_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(GOVERNOR_ROLE) {
        _unpause();
    }

    /// @notice Emergency: pull all assets from strategy back to vault.
    /// @dev Use when strategy is compromised. Does not pause deposits/withdrawals.
    function emergencyWithdrawFromStrategy() external onlyRole(GUARDIAN_ROLE) {
        if (address(strategy) == address(0)) revert NoStrategySet();
        uint256 deployed = strategy.totalAssets();
        if (deployed == 0) return;
        uint256 withdrawn = strategy.withdraw(deployed);
        emit EmergencyWithdraw(address(strategy), withdrawn);
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // Internal
    // ─────────────────────────────────────────────────────────────────────────────

    /// @dev Pulls from strategy if idle balance is insufficient to cover a withdrawal.
    function _ensureLiquidity(uint256 assets) internal {
        uint256 idle = IERC20(asset()).balanceOf(address(this));
        if (idle >= assets) return;
        if (address(strategy) == address(0)) return; // super.withdraw will revert with insufficient
        uint256 shortfall = assets - idle;
        strategy.withdraw(shortfall);
    }

    // Solidity requires this for ERC20/AccessControl supportsInterface conflict
    function supportsInterface(bytes4 interfaceId) public view override(AccessControl) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
