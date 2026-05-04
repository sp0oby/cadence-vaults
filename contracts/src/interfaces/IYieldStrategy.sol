// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @title IYieldStrategy
/// @notice Minimal interface for yield-generating strategies pluggable into the vault.
/// @dev Strategies are responsible for deploying capital and reporting accrued yield.
///      The vault is the sole authorized caller for deposit/withdraw operations.
interface IYieldStrategy {
    /// @notice The asset this strategy manages.
    function asset() external view returns (address);

    /// @notice Total assets currently held or deployed by the strategy.
    /// @dev Must include both idle balance and any external positions.
    function totalAssets() external view returns (uint256);

    /// @notice Deploy capital from the vault into the strategy.
    /// @param amount Amount of underlying asset to deposit.
    function deposit(uint256 amount) external;

    /// @notice Pull capital from the strategy back to the vault.
    /// @param amount Amount of underlying asset to withdraw.
    /// @return withdrawn Actual amount withdrawn (may be less if losses occurred).
    function withdraw(uint256 amount) external returns (uint256 withdrawn);

    /// @notice Realize any accrued yield, transferring it to the vault.
    /// @return harvested Amount of yield harvested.
    function harvest() external returns (uint256 harvested);
}
