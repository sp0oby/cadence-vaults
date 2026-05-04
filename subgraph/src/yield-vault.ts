import { BigInt, Bytes, Address, ethereum } from "@graphprotocol/graph-ts";

import {
  Deposit as DepositEvent,
  Withdraw as WithdrawEvent,
  Harvested as HarvestedEvent,
  Transfer as TransferEvent,
} from "../generated/WETHVault/YieldVault";

import {
  Vault,
  Deposit,
  Withdraw,
  Harvest,
  UserVaultBalance,
  VaultDayData,
} from "../generated/schema";

const ZERO = BigInt.zero();
const ONE = BigInt.fromI32(1);
const ADDRESS_ZERO = Address.zero();
const SECONDS_PER_DAY = 86400;

function loadOrCreateVault(address: Bytes): Vault {
  let vault = Vault.load(address);
  if (vault === null) {
    vault = new Vault(address);
    vault.asset = Bytes.empty();
    vault.totalDeposited = ZERO;
    vault.totalWithdrawn = ZERO;
    vault.totalHarvested = ZERO;
    vault.totalFeesPaid = ZERO;
    vault.depositCount = ZERO;
    vault.withdrawCount = ZERO;
    vault.harvestCount = ZERO;
    vault.save();
  }
  return vault;
}

function loadOrCreateUserBalance(
  user: Bytes,
  vaultAddress: Bytes
): UserVaultBalance {
  let id = user.concat(vaultAddress);
  let balance = UserVaultBalance.load(id);
  if (balance === null) {
    balance = new UserVaultBalance(id);
    balance.user = user;
    balance.vault = vaultAddress;
    balance.shares = ZERO;
    balance.totalDeposited = ZERO;
    balance.totalWithdrawn = ZERO;
    balance.depositCount = ZERO;
    balance.withdrawCount = ZERO;
    balance.lastActivity = ZERO;
    balance.save();
  }
  return balance;
}

function loadOrCreateDayData(
  vaultAddress: Bytes,
  timestamp: BigInt
): VaultDayData {
  let dayId = timestamp.toI32() / SECONDS_PER_DAY;
  let id = vaultAddress.concat(
    Bytes.fromByteArray(Bytes.fromI32(dayId))
  );
  let dayData = VaultDayData.load(id);
  if (dayData === null) {
    dayData = new VaultDayData(id);
    dayData.vault = vaultAddress;
    dayData.date = dayId * SECONDS_PER_DAY;
    dayData.dailyDeposited = ZERO;
    dayData.dailyWithdrawn = ZERO;
    dayData.dailyHarvested = ZERO;
    dayData.depositCount = ZERO;
    dayData.withdrawCount = ZERO;
    dayData.harvestCount = ZERO;
    dayData.save();
  }
  return dayData;
}

export function handleDeposit(event: DepositEvent): void {
  let vaultAddress = changetype<Bytes>(event.address);

  let entity = new Deposit(
    event.transaction.hash.concatI32(event.logIndex.toI32())
  );
  entity.vault = vaultAddress;
  entity.sender = event.params.sender;
  entity.owner = event.params.owner;
  entity.assets = event.params.assets;
  entity.shares = event.params.shares;
  entity.blockNumber = event.block.number;
  entity.blockTimestamp = event.block.timestamp;
  entity.transactionHash = event.transaction.hash;
  entity.save();

  let vault = loadOrCreateVault(vaultAddress);
  vault.totalDeposited = vault.totalDeposited.plus(event.params.assets);
  vault.depositCount = vault.depositCount.plus(ONE);
  vault.save();

  let userBalance = loadOrCreateUserBalance(event.params.owner, vaultAddress);
  userBalance.totalDeposited = userBalance.totalDeposited.plus(
    event.params.assets
  );
  userBalance.depositCount = userBalance.depositCount.plus(ONE);
  userBalance.lastActivity = event.block.timestamp;
  userBalance.save();

  let dayData = loadOrCreateDayData(vaultAddress, event.block.timestamp);
  dayData.dailyDeposited = dayData.dailyDeposited.plus(event.params.assets);
  dayData.depositCount = dayData.depositCount.plus(ONE);
  dayData.save();
}

export function handleWithdraw(event: WithdrawEvent): void {
  let vaultAddress = changetype<Bytes>(event.address);

  let entity = new Withdraw(
    event.transaction.hash.concatI32(event.logIndex.toI32())
  );
  entity.vault = vaultAddress;
  entity.sender = event.params.sender;
  entity.receiver = event.params.receiver;
  entity.owner = event.params.owner;
  entity.assets = event.params.assets;
  entity.shares = event.params.shares;
  entity.blockNumber = event.block.number;
  entity.blockTimestamp = event.block.timestamp;
  entity.transactionHash = event.transaction.hash;
  entity.save();

  let vault = loadOrCreateVault(vaultAddress);
  vault.totalWithdrawn = vault.totalWithdrawn.plus(event.params.assets);
  vault.withdrawCount = vault.withdrawCount.plus(ONE);
  vault.save();

  let userBalance = loadOrCreateUserBalance(event.params.owner, vaultAddress);
  userBalance.totalWithdrawn = userBalance.totalWithdrawn.plus(
    event.params.assets
  );
  userBalance.withdrawCount = userBalance.withdrawCount.plus(ONE);
  userBalance.lastActivity = event.block.timestamp;
  userBalance.save();

  let dayData = loadOrCreateDayData(vaultAddress, event.block.timestamp);
  dayData.dailyWithdrawn = dayData.dailyWithdrawn.plus(event.params.assets);
  dayData.withdrawCount = dayData.withdrawCount.plus(ONE);
  dayData.save();
}

export function handleHarvested(event: HarvestedEvent): void {
  let vaultAddress = changetype<Bytes>(event.address);

  let entity = new Harvest(
    event.transaction.hash.concatI32(event.logIndex.toI32())
  );
  entity.vault = vaultAddress;
  entity.grossYield = event.params.grossYield;
  entity.fee = event.params.fee;
  entity.netYield = event.params.netYield;
  entity.blockNumber = event.block.number;
  entity.blockTimestamp = event.block.timestamp;
  entity.transactionHash = event.transaction.hash;
  entity.save();

  let vault = loadOrCreateVault(vaultAddress);
  vault.totalHarvested = vault.totalHarvested.plus(event.params.grossYield);
  vault.totalFeesPaid = vault.totalFeesPaid.plus(event.params.fee);
  vault.harvestCount = vault.harvestCount.plus(ONE);
  vault.save();

  let dayData = loadOrCreateDayData(vaultAddress, event.block.timestamp);
  dayData.dailyHarvested = dayData.dailyHarvested.plus(event.params.netYield);
  dayData.harvestCount = dayData.harvestCount.plus(ONE);
  dayData.save();
}

export function handleTransfer(event: TransferEvent): void {
  let vaultAddress = changetype<Bytes>(event.address);
  let from = event.params.from;
  let to = event.params.to;
  let value = event.params.value;

  if (from.equals(ADDRESS_ZERO) || to.equals(ADDRESS_ZERO)) {
    return;
  }

  let senderBalance = loadOrCreateUserBalance(
    changetype<Bytes>(from),
    vaultAddress
  );
  senderBalance.shares = senderBalance.shares.minus(value);
  senderBalance.lastActivity = event.block.timestamp;
  senderBalance.save();

  let receiverBalance = loadOrCreateUserBalance(
    changetype<Bytes>(to),
    vaultAddress
  );
  receiverBalance.shares = receiverBalance.shares.plus(value);
  receiverBalance.lastActivity = event.block.timestamp;
  receiverBalance.save();
}
