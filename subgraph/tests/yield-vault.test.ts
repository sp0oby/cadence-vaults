import {
  assert,
  describe,
  test,
  clearStore,
  beforeEach,
  newMockEvent,
} from "matchstick-as";
import { Address, BigInt, Bytes, ethereum } from "@graphprotocol/graph-ts";

import {
  Deposit as DepositEvent,
  Withdraw as WithdrawEvent,
  Harvested as HarvestedEvent,
  Transfer as TransferEvent,
} from "../generated/WETHVault/YieldVault";

import {
  handleDeposit,
  handleWithdraw,
  handleHarvested,
  handleTransfer,
} from "../src/yield-vault";

const VAULT_ADDRESS = Address.fromString(
  "0x0000000000000000000000000000000000000001"
);
const USER_A = Address.fromString(
  "0x0000000000000000000000000000000000000aaa"
);
const USER_B = Address.fromString(
  "0x0000000000000000000000000000000000000bbb"
);

function createDepositEvent(
  sender: Address,
  owner: Address,
  assets: BigInt,
  shares: BigInt
): DepositEvent {
  let event = changetype<DepositEvent>(newMockEvent());
  event.address = VAULT_ADDRESS;
  event.parameters = new Array();
  event.parameters.push(
    new ethereum.EventParam("sender", ethereum.Value.fromAddress(sender))
  );
  event.parameters.push(
    new ethereum.EventParam("owner", ethereum.Value.fromAddress(owner))
  );
  event.parameters.push(
    new ethereum.EventParam(
      "assets",
      ethereum.Value.fromUnsignedBigInt(assets)
    )
  );
  event.parameters.push(
    new ethereum.EventParam(
      "shares",
      ethereum.Value.fromUnsignedBigInt(shares)
    )
  );
  return event;
}

function createWithdrawEvent(
  sender: Address,
  receiver: Address,
  owner: Address,
  assets: BigInt,
  shares: BigInt
): WithdrawEvent {
  let event = changetype<WithdrawEvent>(newMockEvent());
  event.address = VAULT_ADDRESS;
  event.parameters = new Array();
  event.parameters.push(
    new ethereum.EventParam("sender", ethereum.Value.fromAddress(sender))
  );
  event.parameters.push(
    new ethereum.EventParam("receiver", ethereum.Value.fromAddress(receiver))
  );
  event.parameters.push(
    new ethereum.EventParam("owner", ethereum.Value.fromAddress(owner))
  );
  event.parameters.push(
    new ethereum.EventParam(
      "assets",
      ethereum.Value.fromUnsignedBigInt(assets)
    )
  );
  event.parameters.push(
    new ethereum.EventParam(
      "shares",
      ethereum.Value.fromUnsignedBigInt(shares)
    )
  );
  return event;
}

function createHarvestedEvent(
  grossYield: BigInt,
  fee: BigInt,
  netYield: BigInt,
  timestamp: BigInt
): HarvestedEvent {
  let event = changetype<HarvestedEvent>(newMockEvent());
  event.address = VAULT_ADDRESS;
  event.parameters = new Array();
  event.parameters.push(
    new ethereum.EventParam(
      "grossYield",
      ethereum.Value.fromUnsignedBigInt(grossYield)
    )
  );
  event.parameters.push(
    new ethereum.EventParam("fee", ethereum.Value.fromUnsignedBigInt(fee))
  );
  event.parameters.push(
    new ethereum.EventParam(
      "netYield",
      ethereum.Value.fromUnsignedBigInt(netYield)
    )
  );
  event.parameters.push(
    new ethereum.EventParam(
      "timestamp",
      ethereum.Value.fromUnsignedBigInt(timestamp)
    )
  );
  return event;
}

function createTransferEvent(
  from: Address,
  to: Address,
  value: BigInt
): TransferEvent {
  let event = changetype<TransferEvent>(newMockEvent());
  event.address = VAULT_ADDRESS;
  event.parameters = new Array();
  event.parameters.push(
    new ethereum.EventParam("from", ethereum.Value.fromAddress(from))
  );
  event.parameters.push(
    new ethereum.EventParam("to", ethereum.Value.fromAddress(to))
  );
  event.parameters.push(
    new ethereum.EventParam("value", ethereum.Value.fromUnsignedBigInt(value))
  );
  return event;
}

describe("YieldVault Subgraph", () => {
  beforeEach(() => {
    clearStore();
  });

  test("Deposit creates entity and updates vault aggregates", () => {
    let assets = BigInt.fromI64(1_000_000_000_000_000_000); // 1 ETH
    let shares = BigInt.fromI64(1_000_000_000_000_000_000);
    let event = createDepositEvent(USER_A, USER_A, assets, shares);
    handleDeposit(event);

    let depositId = event.transaction.hash
      .concatI32(event.logIndex.toI32())
      .toHexString();

    assert.entityCount("Deposit", 1);
    assert.fieldEquals("Deposit", depositId, "assets", assets.toString());
    assert.fieldEquals("Deposit", depositId, "shares", shares.toString());
    assert.fieldEquals(
      "Deposit",
      depositId,
      "owner",
      USER_A.toHexString()
    );

    let vaultId = changetype<Bytes>(VAULT_ADDRESS).toHexString();
    assert.entityCount("Vault", 1);
    assert.fieldEquals("Vault", vaultId, "totalDeposited", assets.toString());
    assert.fieldEquals("Vault", vaultId, "depositCount", "1");
  });

  test("Multiple deposits accumulate on vault", () => {
    let amount1 = BigInt.fromI64(1_000_000_000_000_000_000);
    let amount2 = BigInt.fromI64(2_000_000_000_000_000_000);

    let event1 = createDepositEvent(USER_A, USER_A, amount1, amount1);
    handleDeposit(event1);

    let event2 = createDepositEvent(USER_B, USER_B, amount2, amount2);
    event2.transaction.hash = Bytes.fromHexString(
      "0x0000000000000000000000000000000000000000000000000000000000000002"
    ) as Bytes;
    handleDeposit(event2);

    let vaultId = changetype<Bytes>(VAULT_ADDRESS).toHexString();
    assert.entityCount("Deposit", 2);
    assert.fieldEquals(
      "Vault",
      vaultId,
      "totalDeposited",
      amount1.plus(amount2).toString()
    );
    assert.fieldEquals("Vault", vaultId, "depositCount", "2");
  });

  test("Withdraw creates entity and updates vault aggregates", () => {
    let assets = BigInt.fromI64(500_000_000_000_000_000);
    let shares = BigInt.fromI64(500_000_000_000_000_000);
    let event = createWithdrawEvent(USER_A, USER_A, USER_A, assets, shares);
    handleWithdraw(event);

    let withdrawId = event.transaction.hash
      .concatI32(event.logIndex.toI32())
      .toHexString();

    assert.entityCount("Withdraw", 1);
    assert.fieldEquals("Withdraw", withdrawId, "assets", assets.toString());

    let vaultId = changetype<Bytes>(VAULT_ADDRESS).toHexString();
    assert.fieldEquals("Vault", vaultId, "totalWithdrawn", assets.toString());
    assert.fieldEquals("Vault", vaultId, "withdrawCount", "1");
  });

  test("Harvest creates entity and updates vault aggregates", () => {
    let gross = BigInt.fromI64(100_000_000_000_000_000);
    let fee = BigInt.fromI64(10_000_000_000_000_000);
    let net = BigInt.fromI64(90_000_000_000_000_000);
    let ts = BigInt.fromI32(1700000000);

    let event = createHarvestedEvent(gross, fee, net, ts);
    handleHarvested(event);

    assert.entityCount("Harvest", 1);

    let vaultId = changetype<Bytes>(VAULT_ADDRESS).toHexString();
    assert.fieldEquals("Vault", vaultId, "totalHarvested", gross.toString());
    assert.fieldEquals("Vault", vaultId, "totalFeesPaid", fee.toString());
    assert.fieldEquals("Vault", vaultId, "harvestCount", "1");
  });

  test("Transfer between users updates share balances", () => {
    let value = BigInt.fromI64(500_000_000_000_000_000);

    let depositEvent = createDepositEvent(USER_A, USER_A, value, value);
    handleDeposit(depositEvent);

    let mintEvent = createTransferEvent(Address.zero(), USER_A, value);
    handleTransfer(mintEvent);

    let transferEvent = createTransferEvent(USER_A, USER_B, value);
    handleTransfer(transferEvent);

    let senderBalanceId = changetype<Bytes>(USER_A)
      .concat(changetype<Bytes>(VAULT_ADDRESS))
      .toHexString();
    let receiverBalanceId = changetype<Bytes>(USER_B)
      .concat(changetype<Bytes>(VAULT_ADDRESS))
      .toHexString();

    assert.fieldEquals(
      "UserVaultBalance",
      receiverBalanceId,
      "shares",
      value.toString()
    );
  });

  test("Deposit updates UserVaultBalance tracking", () => {
    let assets = BigInt.fromI64(2_000_000_000_000_000_000);
    let shares = BigInt.fromI64(2_000_000_000_000_000_000);
    handleDeposit(createDepositEvent(USER_A, USER_A, assets, shares));

    let balanceId = changetype<Bytes>(USER_A)
      .concat(changetype<Bytes>(VAULT_ADDRESS))
      .toHexString();

    assert.entityCount("UserVaultBalance", 1);
    assert.fieldEquals(
      "UserVaultBalance",
      balanceId,
      "totalDeposited",
      assets.toString()
    );
    assert.fieldEquals("UserVaultBalance", balanceId, "depositCount", "1");
  });

  test("VaultDayData aggregates daily activity", () => {
    let assets = BigInt.fromI64(1_000_000_000_000_000_000);
    let event = createDepositEvent(USER_A, USER_A, assets, assets);
    handleDeposit(event);

    assert.entityCount("VaultDayData", 1);
  });
});
