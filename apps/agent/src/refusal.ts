import { CELOSCAN_TX, CELO_USDT, POCKET_REGISTRY_ABI } from "@pocket/core";
import { encodeFunctionData, keccak256, toHex, type Address, type Hex } from "viem";
import type { PocketRecord } from "./types.js";

/** Altana KeyStore: KeyRevoked(address indexed user, bytes32 indexed keyId). */
export const KEYSTORE_KEY_REVOKED_TOPIC = keccak256(toHex("KeyRevoked(address,bytes32)"));
/** The wallet's own account contract: Revoked(bytes32 indexed keyHash). */
export const ACCOUNT_REVOKED_TOPIC = keccak256(toHex("Revoked(bytes32)"));

const transferAbi = [{
  type: "function", name: "transfer", stateMutability: "nonpayable",
  inputs: [{ name: "to", type: "address" }, { name: "amount", type: "uint256" }],
  outputs: [{ name: "", type: "bool" }]
}] as const;

export type RefusalCall = { to: Address; data: Hex; value: bigint };

export type RevokeEvidence = {
  transaction: Hex;
  blockNumber: bigint;
  /** The KeyStore emitted KeyRevoked(wallet, keyId) in this transaction. */
  keystoreKeyRevoked: boolean;
  /** The wallet's account contract emitted Revoked(keyHash) in this transaction. */
  accountKeyRevoked: boolean;
};

export type RefusalDeps = {
  blockNumber: () => Promise<bigint>;
  blockTimestamp: (block: bigint) => Promise<bigint>;
  /** Altana KeyStore isValidKey(wallet, keyId), read at `block`. */
  keystoreIsValid: (wallet: Address, keyId: Hex, block: bigint) => Promise<boolean>;
  /** The wallet's account contract still holds keyHash (getKey does not revert), read at `block`. */
  accountHasKey: (wallet: Address, keyHash: Hex, block: bigint) => Promise<boolean>;
  /**
   * Ask the Altana relay to prepare this batch for the session key. This is
   * Altana's quoteExecute: nothing is signed or sent, so it can never move
   * funds or burn gas. A revoked key is expected to make it throw.
   */
  quoteWithSession: (calls: readonly RefusalCall[]) => Promise<{ fee: bigint; feeToken: Address }>;
  /** Reads a revoke transaction's receipt and checks it revoked this key. */
  revokeEvidence?: (hash: Hex, wallet: Address, keyId: Hex, keyHash: Hex) => Promise<RevokeEvidence>;
};

export type RefusalVerdict =
  /** The chain no longer holds the key and the relay refused the payout. */
  | "REFUSED"
  /** The chain no longer holds the key, but the relay still quoted it (nothing was sent either way). */
  | "CHAIN_REVOKED_RELAY_QUOTED"
  /** The key is still live: there is nothing to prove, and nothing was attempted. */
  | "KEY_STILL_LIVE";

export type RefusalReceipt = {
  verdict: RefusalVerdict;
  summary: string;
  wallet: Address;
  pocketId: string;
  sessionKeyId: Hex;
  accountKeyHash: Hex;
  checkedAtBlock: string;
  checkedAt: string;
  keystoreIsValidKey: boolean;
  accountHoldsKey: boolean;
  attempted: { description: string; calls: { to: Address; selector: string }[] } | null;
  relay: { refused: boolean; answer: string } | null;
  revoke: (Omit<RevokeEvidence, "blockNumber"> & {
    blockNumber: string; url: string;
    /** The same two checks one block before the revoke: true here shows the revoke is what switched the key off. */
    keyLiveBlockBefore: { keystoreIsValidKey: boolean; accountHoldsKey: boolean };
  }) | null;
  transactionsSent: 0;
  fundsMoved: "0";
};

/**
 * The payout batch this pocket's key would sign: send the pocket's USDT amount
 * to its recipient and record it on PocketRegistry. For a USDT pocket this is
 * exactly what the runner sends; for an FX pocket it stands in for the
 * Textile legs, since a revoked key is refused before any leg is looked at.
 */
export function payoutAttempt(pocket: PocketRecord, registry: Address, nowSeconds: bigint): RefusalCall[] {
  const txRef = keccak256(toHex("pocket-revoke-proof:" + pocket.id.toString() + ":" + nowSeconds.toString()));
  return [
    {
      to: CELO_USDT,
      data: encodeFunctionData({ abi: transferAbi, functionName: "transfer", args: [pocket.recipient, pocket.amountUsdt] }),
      value: 0n
    },
    {
      to: registry,
      data: encodeFunctionData({
        abi: POCKET_REGISTRY_ABI, functionName: "markPaid",
        args: [pocket.id, CELO_USDT, pocket.amountUsdt, pocket.amountUsdt, pocket.nextDue, txRef]
      }),
      value: 0n
    }
  ];
}

function usdt(value: bigint): string {
  const whole = value / 1_000_000n;
  const frac = (value % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return whole.toString() + (frac ? "." + frac : "");
}

/**
 * Has the agent try to pay with a pocket's session key and records what the
 * chain and the Altana relay say. Never signs or sends anything: the chain is
 * read with eth_call and the relay is asked only for a quote.
 */
export async function proveRefusal(
  input: { pocket: PocketRecord; keyHash: Hex; registry: Address; revokeTx?: Hex },
  deps: RefusalDeps
): Promise<RefusalReceipt> {
  const { pocket, keyHash, registry } = input;
  const wallet = pocket.agent;
  const keyId = pocket.sessionKeyId;
  const block = await deps.blockNumber();
  const timestamp = await deps.blockTimestamp(block);
  const [keystoreIsValidKey, accountHoldsKey] = await Promise.all([
    deps.keystoreIsValid(wallet, keyId, block),
    deps.accountHasKey(wallet, keyHash, block)
  ]);

  let revoke: RefusalReceipt["revoke"] = null;
  if (input.revokeTx && deps.revokeEvidence) {
    const evidence = await deps.revokeEvidence(input.revokeTx, wallet, keyId, keyHash);
    const before = evidence.blockNumber - 1n;
    const [keystoreBefore, accountBefore] = await Promise.all([
      deps.keystoreIsValid(wallet, keyId, before),
      deps.accountHasKey(wallet, keyHash, before)
    ]);
    revoke = {
      ...evidence, blockNumber: evidence.blockNumber.toString(), url: CELOSCAN_TX + evidence.transaction,
      keyLiveBlockBefore: { keystoreIsValidKey: keystoreBefore, accountHoldsKey: accountBefore }
    };
  }

  const base = {
    wallet, pocketId: pocket.id.toString(), sessionKeyId: keyId, accountKeyHash: keyHash,
    checkedAtBlock: block.toString(), checkedAt: new Date(Number(timestamp) * 1000).toISOString(),
    keystoreIsValidKey, accountHoldsKey, revoke, transactionsSent: 0 as const, fundsMoved: "0" as const
  };

  if (keystoreIsValidKey || accountHoldsKey) {
    return {
      ...base, verdict: "KEY_STILL_LIVE", attempted: null, relay: null,
      summary: "Session key " + keyId + " is still live on " + wallet + " at block " + block.toString() +
        " (KeyStore valid: " + keystoreIsValidKey + ", account holds key: " + accountHoldsKey + "). Revoke it first; no payout was attempted."
    };
  }

  const calls = payoutAttempt(pocket, registry, timestamp);
  const attempted = {
    description: "Pay " + usdt(pocket.amountUsdt) + " USDT from " + wallet + " to " + pocket.recipient + " and mark pocket " + pocket.id.toString() + " paid, signed by the revoked session key",
    calls: calls.map((c) => ({ to: c.to, selector: c.data.slice(0, 10) }))
  };

  try {
    const quote = await deps.quoteWithSession(calls);
    return {
      ...base, verdict: "CHAIN_REVOKED_RELAY_QUOTED", attempted,
      relay: { refused: false, answer: "quoted a fee of " + quote.fee.toString() + " in " + quote.feeToken + "; nothing was signed or sent" },
      summary: "The chain no longer holds key " + keyId + " at block " + block.toString() + ", but the Altana relay still quoted the payout. Nothing was signed or sent."
    };
  } catch (error) {
    const answer = error instanceof Error ? error.message : String(error);
    return {
      ...base, verdict: "REFUSED", attempted,
      relay: { refused: true, answer },
      summary: "REFUSED: the agent tried to pay pocket " + pocket.id.toString() + " with session key " + keyId +
        " and was refused at block " + block.toString() + ". The Altana KeyStore says the key is not valid, the wallet " + wallet +
        " no longer holds it, and the Altana relay refused to prepare the payout. No transaction was sent and no funds moved."
    };
  }
}

/** Plain-language Markdown for the GitHub Actions run page. */
export function refusalMarkdown(receipt: RefusalReceipt): string {
  const yesNo = (v: boolean) => (v ? "yes" : "no");
  const lines = [
    "## Pocket revoke proof: " + receipt.verdict,
    "",
    receipt.summary,
    "",
    "| Check | Result |",
    "| --- | --- |",
    "| Wallet | `" + receipt.wallet + "` |",
    "| Pocket | #" + receipt.pocketId + " |",
    "| Session key ID (KeyStore) | `" + receipt.sessionKeyId + "` |",
    "| Key hash (wallet account) | `" + receipt.accountKeyHash + "` |",
    "| Checked at block | " + receipt.checkedAtBlock + " (" + receipt.checkedAt + ") |",
    "| KeyStore `isValidKey` | " + receipt.keystoreIsValidKey + " |",
    "| Wallet still holds the key (`getKey`) | " + yesNo(receipt.accountHoldsKey) + " |"
  ];
  if (receipt.attempted) lines.push("| Payout tried | " + receipt.attempted.description + " |");
  if (receipt.relay) lines.push("| Altana relay answer | " + (receipt.relay.refused ? "refused: " : "") + receipt.relay.answer.replace(/\|/g, "/") + " |");
  if (receipt.revoke) {
    lines.push("| Revoke transaction | [" + receipt.revoke.transaction + "](" + receipt.revoke.url + ") at block " + receipt.revoke.blockNumber + " |");
    lines.push("| KeyStore emitted KeyRevoked for this key | " + yesNo(receipt.revoke.keystoreKeyRevoked) + " |");
    lines.push("| Wallet emitted Revoked for this key | " + yesNo(receipt.revoke.accountKeyRevoked) + " |");
    lines.push("| One block before the revoke (" + (BigInt(receipt.revoke.blockNumber) - 1n).toString() + "): KeyStore valid / wallet holds key | " +
      receipt.revoke.keyLiveBlockBefore.keystoreIsValidKey + " / " + yesNo(receipt.revoke.keyLiveBlockBefore.accountHoldsKey) + " |");
  }
  lines.push("| Transactions sent | 0 |", "| Funds moved | 0 |", "");
  lines.push("Anyone can re-check this at block " + receipt.checkedAtBlock + " on Celo mainnet:", "", "```",
    "cast call 0x83b30935f36d6ccf9B1ec3b5E47F2866b97cd27c \"isValidKey(address,bytes32)(bool)\" " + receipt.wallet + " " + receipt.sessionKeyId + " --block " + receipt.checkedAtBlock + " --rpc-url https://forno.celo.org",
    "cast call " + receipt.wallet + " \"getKey(bytes32)\" " + receipt.accountKeyHash + " --block " + receipt.checkedAtBlock + " --rpc-url https://forno.celo.org   # reverts: KeyDoesNotExist",
    "```", "");
  return lines.join("\n");
}
