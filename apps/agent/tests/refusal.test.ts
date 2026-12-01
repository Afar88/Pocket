import { describe, expect, it, vi } from "vitest";
import { decodeFunctionData, type Hex } from "viem";
import { CELO_USDT, ERC20_ABI, POCKET_REGISTRY_ABI } from "@pocket/core";
import { payoutAttempt, proveRefusal, refusalMarkdown, type RefusalDeps } from "../src/refusal.js";
import type { PocketRecord } from "../src/types.js";

const wallet = "0x3308329dc148d7bA1c49cAfF58FDf81DBdFcd048" as const;
const registry = "0xB46f314B52511224bC1efD48636e1428B1585766" as const;
const keyId = ("0x" + "27".repeat(32)) as Hex;
const keyHash = ("0x" + "15".repeat(32)) as Hex;
const revokeTx = ("0x" + "72".repeat(32)) as Hex;

function pocket(overrides: Partial<PocketRecord> = {}): PocketRecord {
  return {
    id: 1n, owner: wallet, recipient: "0x2222222222222222222222222222222222222222",
    amountUsdt: 400_000n, payoutToken: CELO_USDT, period: 0n, nextDue: 0n, label: "Test", note: "",
    paused: false, closed: true, deleted: false, agent: wallet, sessionKeyId: keyId, sessionExpiry: 2_000_000_000n,
    usdtDailyCap: 50_000_000n, payoutDailyCap: 50_000_000n, minOutPerUsdt: 0n, lastSkippedDue: 0n, lastSkippedReason: 0,
    encryptedSessionKey: ("0x" + "c".repeat(96)) as Hex, serializedSession: "{}", ...overrides
  };
}

function deps(overrides: Partial<RefusalDeps> = {}): RefusalDeps {
  return {
    blockNumber: async () => 84_242_082n,
    blockTimestamp: async () => 1_796_100_000n,
    keystoreIsValid: async () => false,
    accountHasKey: async () => false,
    quoteWithSession: vi.fn(async () => { throw new Error("Key hash " + keyHash + " is unknown."); }),
    revokeEvidence: async (hash) => ({ transaction: hash, blockNumber: 84_066_088n, keystoreKeyRevoked: true, accountKeyRevoked: true }),
    ...overrides
  };
}

describe("revoke proof", () => {
  it("records a refusal when the chain dropped the key and the relay refuses it", async () => {
    // Live one block before the revoke (84_066_087), gone at the proof block.
    const live = async (_w: unknown, _k: unknown, block: bigint) => block === 84_066_087n;
    const receipt = await proveRefusal({ pocket: pocket(), keyHash, registry, revokeTx }, deps({ keystoreIsValid: live, accountHasKey: live }));
    expect(receipt.verdict).toBe("REFUSED");
    expect(receipt.keystoreIsValidKey).toBe(false);
    expect(receipt.accountHoldsKey).toBe(false);
    expect(receipt.relay).toEqual({ refused: true, answer: "Key hash " + keyHash + " is unknown." });
    expect(receipt.revoke?.keystoreKeyRevoked).toBe(true);
    expect(receipt.revoke?.url).toContain(revokeTx);
    expect(receipt.revoke?.keyLiveBlockBefore).toEqual({ keystoreIsValidKey: true, accountHoldsKey: true });
    expect(receipt.transactionsSent).toBe(0);
    expect(receipt.fundsMoved).toBe("0");
    expect(receipt.checkedAtBlock).toBe("84242082");
    expect(refusalMarkdown(receipt)).toContain("REFUSED");
  });

  it("reads both chain checks at the same pinned block", async () => {
    const keystoreIsValid = vi.fn(async () => false);
    const accountHasKey = vi.fn(async () => false);
    await proveRefusal({ pocket: pocket(), keyHash, registry }, deps({ keystoreIsValid, accountHasKey }));
    expect(keystoreIsValid).toHaveBeenCalledWith(wallet, keyId, 84_242_082n);
    expect(accountHasKey).toHaveBeenCalledWith(wallet, keyHash, 84_242_082n);
  });

  it("attempts nothing when the key is still live", async () => {
    const quoteWithSession = vi.fn(async () => ({ fee: 1n, feeToken: CELO_USDT }));
    const receipt = await proveRefusal({ pocket: pocket(), keyHash, registry }, deps({ keystoreIsValid: async () => true, quoteWithSession }));
    expect(receipt.verdict).toBe("KEY_STILL_LIVE");
    expect(receipt.attempted).toBeNull();
    expect(quoteWithSession).not.toHaveBeenCalled();
  });

  it("treats a key the wallet still holds as live even if the KeyStore dropped it", async () => {
    const receipt = await proveRefusal({ pocket: pocket(), keyHash, registry }, deps({ accountHasKey: async () => true }));
    expect(receipt.verdict).toBe("KEY_STILL_LIVE");
  });

  it("says so plainly if the relay still quotes a key the chain dropped", async () => {
    const receipt = await proveRefusal({ pocket: pocket(), keyHash, registry }, deps({ quoteWithSession: async () => ({ fee: 5_000n, feeToken: CELO_USDT }) }));
    expect(receipt.verdict).toBe("CHAIN_REVOKED_RELAY_QUOTED");
    expect(receipt.relay?.refused).toBe(false);
    expect(receipt.transactionsSent).toBe(0);
  });

  it("tries the pocket's payout: its USDT amount to its recipient, then markPaid", () => {
    const calls = payoutAttempt(pocket(), registry, 1_796_100_000n);
    expect(calls).toHaveLength(2);
    expect(calls[0]!.to).toBe(CELO_USDT);
    const transfer = decodeFunctionData({ abi: ERC20_ABI, data: calls[0]!.data });
    expect(transfer.functionName).toBe("transfer");
    expect(transfer.args).toEqual(["0x2222222222222222222222222222222222222222", 400_000n]);
    expect(calls[1]!.to).toBe(registry);
    expect(decodeFunctionData({ abi: POCKET_REGISTRY_ABI, data: calls[1]!.data }).functionName).toBe("markPaid");
    expect(calls.every((c) => c.value === 0n)).toBe(true);
  });
});
