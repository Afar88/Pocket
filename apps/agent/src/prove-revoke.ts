/**
 * Revoke proof: the agent loads the sealed session key a pocket was approved
 * with, tries to pay with it, and records that the chain and the Altana relay
 * refuse it. Read-only: the chain is read with eth_call and the relay is only
 * asked for a quote, so this never signs or sends a transaction.
 *
 * Env: AGENT_ENC_PRIVATE_KEY, REGISTRY_ADDRESS, ATTRIBUTION_TAG, CELO_RPC (optional),
 *      POCKET_ID (required), SOURCE_BLOCK (optional: read the pocket as it was at
 *      this block, for a pocket whose key was cleared), REVOKE_TX (optional: the
 *      revoke transaction to check against this key),
 *      PROOF_OUT (optional, default revoke-proof.json).
 */
import { appendFileSync, writeFileSync } from "node:fs";
import { createPublicClient, getAddress, http, type Address, type Hex } from "viem";
import { celo } from "viem/chains";
import { accountHasKey as sdkAccountHasKey, keyHashForSessionOrKey } from "@altananetwork/sdk";
import {
  ALTANA_KEYSTORE, ALTANA_KEYSTORE_ABI, CELO_RPC_DEFAULT, CELO_USDT, POCKET_REGISTRY_ABI
} from "@pocket/core";
import { assertAttributionTag } from "./config.js";
import { createAltana, openPocketSession } from "./altana.js";
import { ACCOUNT_REVOKED_TOPIC, KEYSTORE_KEY_REVOKED_TOPIC, proveRefusal, refusalMarkdown, type RevokeEvidence } from "./refusal.js";
import type { PocketRecord } from "./types.js";

function required(name: string): string {
  const value = (process.env[name] ?? "").trim();
  if (!value) throw new Error(name + " is required.");
  return value;
}

const pad32 = (hex: string) => ("0x" + hex.slice(2).toLowerCase().padStart(64, "0")) as Hex;

async function main() {
  const encPrivateKey = required("AGENT_ENC_PRIVATE_KEY");
  if (!/^0x[0-9a-fA-F]{64}$/.test(encPrivateKey)) throw new Error("AGENT_ENC_PRIVATE_KEY must be a 32-byte 0x-prefixed X25519 private key.");
  const registry = getAddress(required("REGISTRY_ADDRESS"));
  const attributionTag = process.env.ATTRIBUTION_TAG ?? "";
  assertAttributionTag(attributionTag);
  const pocketId = BigInt(required("POCKET_ID"));
  const sourceBlockRaw = (process.env.SOURCE_BLOCK ?? "").trim();
  const sourceBlock = sourceBlockRaw ? BigInt(sourceBlockRaw) : undefined;
  const revokeTxRaw = (process.env.REVOKE_TX ?? "").trim();
  if (revokeTxRaw && !/^0x[0-9a-fA-F]{64}$/.test(revokeTxRaw)) throw new Error("REVOKE_TX must be a 0x-prefixed transaction hash.");
  const out = (process.env.PROOF_OUT ?? "").trim() || "revoke-proof.json";

  const publicClient = createPublicClient({ chain: celo, transport: http((process.env.CELO_RPC ?? "").trim() || CELO_RPC_DEFAULT) });
  if ((await publicClient.getChainId()) !== 42220) throw new Error("The revoke proof runs on Celo mainnet (42220) only.");

  const p = await publicClient.readContract({
    address: registry, abi: POCKET_REGISTRY_ABI, functionName: "getPocket", args: [pocketId],
    ...(sourceBlock !== undefined ? { blockNumber: sourceBlock } : {})
  });
  const pocket: PocketRecord = { id: pocketId, ...p };
  if (pocket.agent === "0x0000000000000000000000000000000000000000" || pocket.encryptedSessionKey === "0x") {
    throw new Error("Pocket " + pocketId.toString() + " holds no session key" + (sourceBlock !== undefined ? " at block " + sourceBlock.toString() : "") +
      ". Pick a pocket that still holds the key, or set SOURCE_BLOCK to a block before its access was cleared.");
  }

  // Unseal only; deliberately no live-key check, since this key is expected to be revoked.
  const session = openPocketSession({ encPrivateKey: encPrivateKey as Hex }, pocket);
  const keyHash = keyHashForSessionOrKey(session) as Hex;
  const { client } = createAltana({ attributionTag } as Parameters<typeof createAltana>[0]);

  const receipt = await proveRefusal({ pocket, keyHash, registry, revokeTx: revokeTxRaw ? (revokeTxRaw as Hex) : undefined }, {
    blockNumber: () => publicClient.getBlockNumber(),
    blockTimestamp: async (block) => (await publicClient.getBlock({ blockNumber: block })).timestamp,
    keystoreIsValid: (wallet: Address, keyId: Hex, block: bigint) => publicClient.readContract({
      address: ALTANA_KEYSTORE, abi: ALTANA_KEYSTORE_ABI, functionName: "isValidKey", args: [wallet, keyId], blockNumber: block
    }),
    accountHasKey: async (wallet: Address, hash: Hex, block: bigint) => {
      // The SDK reads at "latest"; pin the read to the proof block instead.
      const pinned = { ...publicClient, readContract: (args: Parameters<typeof publicClient.readContract>[0]) =>
        publicClient.readContract({ ...args, blockTag: undefined, blockNumber: block } as never) };
      return sdkAccountHasKey(pinned as never, wallet, hash);
    },
    // quoteExecute: the relay prepares the intent and returns a fee. Nothing is signed or sent.
    quoteWithSession: async (calls) => {
      const quote = await client.quoteExecute({ session, calls: [...calls], chainId: 42220, feeToken: CELO_USDT });
      return { fee: quote.fee, feeToken: quote.feeToken };
    },
    revokeEvidence: async (hash: Hex, wallet: Address, keyId: Hex, accountKeyHash: Hex): Promise<RevokeEvidence> => {
      const r = await publicClient.getTransactionReceipt({ hash });
      if (r.status !== "success") throw new Error("Revoke transaction " + hash + " did not succeed.");
      const keystoreKeyRevoked = r.logs.some((l) => l.address.toLowerCase() === ALTANA_KEYSTORE.toLowerCase() &&
        l.topics[0] === KEYSTORE_KEY_REVOKED_TOPIC && l.topics[1] === pad32(wallet) && l.topics[2]?.toLowerCase() === keyId.toLowerCase());
      const accountKeyRevoked = r.logs.some((l) => l.address.toLowerCase() === wallet.toLowerCase() &&
        l.topics[0] === ACCOUNT_REVOKED_TOPIC && l.topics[1]?.toLowerCase() === accountKeyHash.toLowerCase());
      return { transaction: hash, blockNumber: r.blockNumber, keystoreKeyRevoked, accountKeyRevoked };
    }
  });

  writeFileSync(out, JSON.stringify(receipt, null, 2) + "\n");
  const markdown = refusalMarkdown(receipt);
  console.log(markdown);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
  if (receipt.verdict === "KEY_STILL_LIVE") process.exitCode = 2;
}

main().catch((error) => {
  console.error("Revoke proof stopped:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
