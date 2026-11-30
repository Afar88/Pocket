import type { Address, Hex } from "viem";

export const CELO_CHAIN_ID = 42220;
export const CELO_RPC_DEFAULT = "https://forno.celo.org";
/** Block each known PocketRegistry was deployed in. History scans start here instead of block 0. */
export const REGISTRY_DEPLOY_BLOCKS: Readonly<Record<string, bigint>> = {
  // v2 registry, tx 0xa75213bc20550cbc165a8408e1c6ab944b51a7c258a445c9d32482354e0a9265
  "0xb46f314b52511224bc1efd48636e1428b1585766": 83_819_136n
};
export const CELOSCAN_TX = "https://celoscan.io/tx/";
export const CELOSCAN_ADDRESS = "https://celoscan.io/address/";

export const CELO_USDT = "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e" as Address;
export const TEXTILE_REACTOR = "0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3" as Address;
// UniswapX verifies a taker's order through canonical Permit2: that is the
// contract whose msg.sender calls the wallet's ERC-1271 isValidSignature, so it
// must be an approved signature checker on the session key.
export const PERMIT2 = "0x000000000022D473030F116dDEE9F6B43aC78BA3" as Address;
/** Textile Operator Vault fills: approve USDT to this executor and call fill((bytes,bytes)). Source: docs.textilecredit.com/protocol/address-book.html (Celo). */
export const TEXTILE_VAULT_EXECUTOR = "0x01b006d5c687bde182aa36F542f1f014144742e2" as Address;
// Off-chain proof-of-control reads call isValidSignature via eth_call with no
// `from`, so msg.sender is address(0). Approving the zero address as a checker
// lets any read-only verifier validate the session's signatures; it cannot move
// funds. Textile's verifier reads this way.
export const OPEN_SIGNATURE_CHECKER = "0x0000000000000000000000000000000000000000" as Address;
/** Every ERC-1271 checker the session approves: settlement contracts plus the open reader. */
export const SIGNATURE_CHECKERS = [TEXTILE_REACTOR, TEXTILE_VAULT_EXECUTOR, PERMIT2, OPEN_SIGNATURE_CHECKER] as const;

/** EIP-712 challenge Textile accepts as takerProof (docs: "Proof of control"). */
export const TEXTILE_TAKER_TYPES = { TakerControl: [
  { name: "taker", type: "address" }, { name: "chainId", type: "uint256" },
  { name: "nonce", type: "bytes32" }, { name: "issuedAt", type: "uint256" }
] } as const;

/** A proof signed by the wallet owner; a nonceSecret stretches validity to ~12h. */
export type TextileTakerProof = { nonce: Hex; issuedAt: number; signature: Hex; nonceSecret?: Hex };

/** Textile honours a verified nonce-secret proof for about 12h; refresh at 11h. */
export const TEXTILE_PROOF_MAX_AGE_MS = 11 * 60 * 60 * 1000;
export const ERC8004_IDENTITY_REGISTRY = "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432" as Address;
/**
 * Pocket's agent on the ERC-8004 identity registry. Registered 2026-11-30 from
 * the Altana smart-account wallet named on the Loops entry, via
 * registerAgentIdentity (tx 0x5004a7802c4620ce994ece1b6d415bbd2d03ed6992da0e6625d2dcd4902b78e7).
 */
export const POCKET_AGENT_ID = 10187n;
export const POCKET_AGENT_ADDRESS = "0x3308329dc148d7bA1c49cAfF58FDf81DBdFcd048" as Address;
export const POCKET_AGENT_REGISTERED_BLOCK = 84149263n;
/** First registration (2026-11-25, plain wallet). Payouts before the block above carry pocket_agent_10132. */
export const POCKET_LEGACY_AGENT_ID = 10132n;
export const POCKET_LEGACY_AGENT_ADDRESS = "0x700E4d3Dd9379fA164AD3E0DeD8fe0731b02f2aE" as Address;
/** The agent identity a payout at this block was made under. */
export function pocketAgentAt(blockNumber: bigint): { id: bigint; address: Address } {
  return blockNumber < POCKET_AGENT_REGISTERED_BLOCK
    ? { id: POCKET_LEGACY_AGENT_ID, address: POCKET_LEGACY_AGENT_ADDRESS }
    : { id: POCKET_AGENT_ID, address: POCKET_AGENT_ADDRESS };
}
export const ERC8004_OWNER_OF_ABI = [{
  type: "function", name: "ownerOf", stateMutability: "view",
  inputs: [{ name: "tokenId", type: "uint256" }],
  outputs: [{ name: "", type: "address" }]
}] as const;
export const ALTANA_KEYSTORE = "0x83b30935f36d6ccf9B1ec3b5E47F2866b97cd27c" as Address;

export type PocketCurrency = {
  code: string; name: string; symbol: string; address: Address; decimals: number; isUsdt: boolean;
  /** False when Textile has no seller for it (no ask, no volume), so new pockets can't use it. */
  payable?: boolean;
};

/** Highest USDT a session key may spend per day, shared by all its pockets. */
export const MAX_USDT_DAILY_CAP = "100";
/** Daily-limit choices offered when granting a key. */
export const USDT_DAILY_CAP_CHOICES = ["1", "5", "10", "25", "50", "100"] as const;

export const POCKET_CURRENCIES: readonly PocketCurrency[] = [
  { code: "USD", name: "US Dollar", symbol: "USDT", address: CELO_USDT, decimals: 6, isUsdt: true },
  { code: "NGN", name: "Nigerian Naira", symbol: "cNGN", address: "0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f" as Address, decimals: 6, isUsdt: false },
  { code: "ARS", name: "Argentine Peso", symbol: "wARS", address: "0x0DC4F92879B7670e5f4e4e6e3c801D229129D90D" as Address, decimals: 18, isUsdt: false },
  { code: "BRL", name: "Brazilian Real", symbol: "wBRL", address: "0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0" as Address, decimals: 18, isUsdt: false },
  { code: "MXN", name: "Mexican Peso", symbol: "wMXN", address: "0x337E7456B420bD3481e7FA61fA9850343d610d34" as Address, decimals: 18, isUsdt: false },
  { code: "COP", name: "Colombian Peso (wrapped)", symbol: "wCOP", address: "0x8a1D45e102e886510e891d2Ec656a708991e2D76" as Address, decimals: 18, isUsdt: false },
  { code: "COPM", name: "Colombian Peso", symbol: "COPM", address: "0xC92E8Fc2947E32F2B574CCA9F2F12097A71d5606" as Address, decimals: 18, isUsdt: false },
  { code: "IDR", name: "Indonesian Rupiah", symbol: "IDRX", address: "0x18Bc5bcC660cf2B9cE3cd51a404aFe1a0cBD3C22" as Address, decimals: 2, isUsdt: false },
  { code: "GBP", name: "British Pound", symbol: "VGBP", address: "0x7aE4265eCfc1F31bc0e112DfcFE3D78E01f4BB7f" as Address, decimals: 18, isUsdt: false, payable: false },
  { code: "CHF", name: "Swiss Franc", symbol: "VCHF", address: "0xc5eBeA9984c485EC5D58cA5a2D376620d93aF871" as Address, decimals: 18, isUsdt: false, payable: false }
] as const;

export function currencyByToken(address: string): PocketCurrency | undefined {
  return POCKET_CURRENCIES.find((currency) => currency.address.toLowerCase() === address.toLowerCase());
}

export const ERC20_ABI = [
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ name: "account", type: "address" }], outputs: [{ name: "", type: "uint256" }] },
  { type: "function", name: "decimals", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint8" }] },
  { type: "function", name: "allowance", stateMutability: "view", inputs: [{ name: "owner", type: "address" }, { name: "spender", type: "address" }], outputs: [{ name: "", type: "uint256" }] },
  { type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ name: "spender", type: "address" }, { name: "amount", type: "uint256" }], outputs: [{ name: "", type: "bool" }] },
  { type: "function", name: "transfer", stateMutability: "nonpayable", inputs: [{ name: "to", type: "address" }, { name: "amount", type: "uint256" }], outputs: [{ name: "", type: "bool" }] }
] as const;

export const ALTANA_KEYSTORE_ABI = [{
  type: "function", name: "isValidKey", stateMutability: "view",
  inputs: [{ name: "user", type: "address" }, { name: "keyId", type: "bytes32" }], outputs: [{ name: "", type: "bool" }]
}] as const;

export const ALTANA_SPEND_INFOS_ABI = [{
  type: "function", name: "spendInfos", stateMutability: "view",
  inputs: [{ name: "keyHash", type: "bytes32" }],
  outputs: [{
    name: "results", type: "tuple[]", components: [
      { name: "token", type: "address" }, { name: "period", type: "uint8" },
      { name: "limit", type: "uint256" }, { name: "spent", type: "uint256" },
      { name: "lastUpdated", type: "uint256" }, { name: "currentSpent", type: "uint256" },
      { name: "current", type: "uint256" }
    ]
  }]
}] as const;

export const POCKET_REGISTRY_ABI = [
  { type: "function", name: "pocketCount", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint256" }] },
  {
    type: "function", name: "getPocket", stateMutability: "view", inputs: [{ name: "pocketId", type: "uint256" }],
    outputs: [{ name: "pocket", type: "tuple", components: [
      { name: "owner", type: "address" }, { name: "recipient", type: "address" },
      { name: "amountUsdt", type: "uint256" }, { name: "payoutToken", type: "address" },
      { name: "period", type: "uint64" }, { name: "nextDue", type: "uint64" },
      { name: "label", type: "string" }, { name: "note", type: "string" },
      { name: "paused", type: "bool" }, { name: "closed", type: "bool" }, { name: "deleted", type: "bool" },
      { name: "agent", type: "address" }, { name: "sessionKeyId", type: "bytes32" },
      { name: "sessionExpiry", type: "uint64" }, { name: "usdtDailyCap", type: "uint128" },
      { name: "payoutDailyCap", type: "uint128" }, { name: "minOutPerUsdt", type: "uint128" },
      { name: "lastSkippedDue", type: "uint64" }, { name: "lastSkippedReason", type: "uint8" }, { name: "encryptedSessionKey", type: "bytes" },
      { name: "serializedSession", type: "string" }
    ] }]
  },
  {
    type: "function", name: "getLastPayment", stateMutability: "view", inputs: [{ name: "pocketId", type: "uint256" }],
    outputs: [{ name: "payment", type: "tuple", components: [
      { name: "payoutToken", type: "address" }, { name: "usdtSpent", type: "uint256" },
      { name: "amountOut", type: "uint256" }, { name: "txRef", type: "bytes32" }, { name: "timestamp", type: "uint64" }
    ] }]
  },
  {
    type: "function", name: "createPocket", stateMutability: "nonpayable",
    inputs: [
      { name: "recipient", type: "address" }, { name: "amountUsdt", type: "uint256" },
      { name: "payoutToken", type: "address" }, { name: "payoutDailyCap", type: "uint128" },
      { name: "period", type: "uint64" }, { name: "firstDue", type: "uint64" }, { name: "label", type: "string" },
      { name: "note", type: "string" }, { name: "minOutPerUsdt", type: "uint128" }
    ], outputs: [{ name: "pocketId", type: "uint256" }]
  },
  {
    type: "function", name: "updatePocket", stateMutability: "nonpayable",
    inputs: [
      { name: "pocketId", type: "uint256" }, { name: "recipient", type: "address" },
      { name: "amountUsdt", type: "uint256" }, { name: "payoutToken", type: "address" },
      { name: "payoutDailyCap", type: "uint128" }, { name: "period", type: "uint64" }, { name: "firstDue", type: "uint64" },
      { name: "label", type: "string" }, { name: "note", type: "string" }
    ], outputs: []
  },
  { type: "function", name: "setMinRate", stateMutability: "nonpayable", inputs: [{ name: "pocketId", type: "uint256" }, { name: "minOutPerUsdt", type: "uint128" }], outputs: [] },
  { type: "function", name: "pausePocket", stateMutability: "nonpayable", inputs: [{ name: "pocketId", type: "uint256" }, { name: "paused", type: "bool" }], outputs: [] },
  { type: "function", name: "deletePocket", stateMutability: "nonpayable", inputs: [{ name: "pocketId", type: "uint256" }], outputs: [] },
  {
    type: "function", name: "approveAgent", stateMutability: "nonpayable",
    inputs: [
      { name: "pocketId", type: "uint256" }, { name: "agent", type: "address" },
      { name: "sessionKeyId", type: "bytes32" }, { name: "sessionExpiry", type: "uint64" },
      { name: "usdtDailyCap", type: "uint128" }, { name: "payoutDailyCap", type: "uint128" },
      { name: "encryptedSessionKey", type: "bytes" }, { name: "serializedSession", type: "string" }
    ], outputs: []
  },
  {
    type: "function", name: "markPaid", stateMutability: "nonpayable",
    inputs: [
      { name: "pocketId", type: "uint256" }, { name: "payoutToken", type: "address" },
      { name: "usdtSpent", type: "uint256" }, { name: "amountOut", type: "uint256" },
      { name: "dueAt", type: "uint64" }, { name: "txRef", type: "bytes32" }
    ], outputs: []
  },
  { type: "function", name: "skipPocket", stateMutability: "nonpayable", inputs: [{ name: "pocketId", type: "uint256" }, { name: "reasonCode", type: "uint8" }], outputs: [] },
  { type: "event", name: "PocketCreated", anonymous: false, inputs: [
    { name: "pocketId", type: "uint256", indexed: true }, { name: "owner", type: "address", indexed: true },
    { name: "recipient", type: "address", indexed: true }, { name: "amountUsdt", type: "uint256", indexed: false },
    { name: "payoutToken", type: "address", indexed: false }, { name: "payoutDailyCap", type: "uint128", indexed: false }, { name: "period", type: "uint64", indexed: false },
    { name: "nextDue", type: "uint64", indexed: false }, { name: "label", type: "string", indexed: false },
    { name: "note", type: "string", indexed: false }
  ]},
  { type: "event", name: "PocketPaid", anonymous: false, inputs: [
    { name: "pocketId", type: "uint256", indexed: true }, { name: "payoutToken", type: "address", indexed: true },
    { name: "usdtSpent", type: "uint256", indexed: false }, { name: "amountOut", type: "uint256", indexed: false },
    { name: "txRef", type: "bytes32", indexed: false }, { name: "timestamp", type: "uint64", indexed: false },
    { name: "nextDue", type: "uint64", indexed: false }
  ]},
  { type: "event", name: "PocketSkipped", anonymous: false, inputs: [
    { name: "pocketId", type: "uint256", indexed: true }, { name: "reasonCode", type: "uint8", indexed: false },
    { name: "dueAt", type: "uint64", indexed: false }, { name: "timestamp", type: "uint64", indexed: false }
  ]}
] as const;

export const POCKET_CREATED_EVENT = POCKET_REGISTRY_ABI.find((item) => item.type === "event" && item.name === "PocketCreated")!;
export const POCKET_PAID_EVENT = POCKET_REGISTRY_ABI.find((item) => item.type === "event" && item.name === "PocketPaid")!;
export const POCKET_SKIPPED_EVENT = POCKET_REGISTRY_ABI.find((item) => item.type === "event" && item.name === "PocketSkipped")!;
