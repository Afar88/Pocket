# Pocket

## For the judges

**What it is:** Pocket is self-custodial recurring payments for AI agents. An owner grants a scoped agent key with a passkey, sets a pocket ("pay mama 5 USDT in cNGN every week"), and a hosted agent pays it on schedule — from the owner's own Altana wallet, through Textile FX, with every payment logged onchain. No server holds keys; the owner can revoke anytime.

**Track:** Agents Open for Business — Stablecoin Corridors (Textile FX) + Altana agentic wallets.

**Proof: real mainnet payments from a named user's wallet to two different people in two currencies, all tagged `celo_35b1e46e453d` and `pocket_agent_10187`:**

| Pocket | User wallet | Payment | When (WAT) | Transaction | Receipt |
| --- | --- | --- | --- | --- | --- |
| #11 "Detty December" (her sister Suzie) | `0x631b…F165` | 2 USDT → 3,483.56 wARS via Textile FX | 2026-11-30 20:30 | [View](https://celoscan.io/tx/0xe2cf1b5640dfd414d0f131ed613c5b6e657fad118429fc67f8e862af6399bf0f) | [Open](https://pocket-web.onrender.com/r/11/0xe2cf1b5640dfd414d0f131ed613c5b6e657fad118429fc67f8e862af6399bf0f) |
| #12 "Data subscription" (another recipient) | `0x631b…F165` | 2 USDT → 2,895.11 cNGN via Textile FX | 2026-11-30 21:05 | [View](https://celoscan.io/tx/0xc806c3381663c1f71e83ea89f02bb3c875549be80ace6979a4abcfef8e51b549) | [Open](https://pocket-web.onrender.com/r/12/0xc806c3381663c1f71e83ea89f02bb3c875549be80ace6979a4abcfef8e51b549) |

Each one is a single Altana batch: the transfer (and Textile swap) plus `PocketRegistry.markPaid`, signed by the pocket's session key and sent by the Pocket agent.

**Revoke proof: a revoked key can't pay.** Session key `0x27f5…a1d4` on the Altana wallet `0x3308…d048` paid pocket #1 ([tx](https://celoscan.io/tx/0x0019bcdbb6169ec3e32f7e7cca60cd18cccb745cbe98cfc20000921a5f22695d), 0.4 USDT, 2026-11-27 01:15 WAT). The owner revoked it in the app ([revoke tx](https://celoscan.io/tx/0x7243b9e27a91e54e6febdab2ba6d2460faff5582f7c310f3e016d208391932f0), 2026-11-29 16:40 WAT, block 84066088: the KeyStore emits `KeyRevoked` and the wallet emits `Revoked`). On 2026-12-01 the agent loaded that same key and tried to pay pocket #1 with it ([Revoke proof run](https://github.com/Afar88/Pocket/actions/runs/46697975543)): at block 84243683 the KeyStore says the key is not valid, the wallet no longer holds it, and the Altana relay refused to prepare the payout ("Key hash 0x1506…041b is unknown"). **0 transactions sent, 0 funds moved.** One block before the revoke, the same two checks still showed the key live. Access was switched back on with a new key ([grant tx](https://celoscan.io/tx/0x3ccb8436dfb1c1bb1592d58379dbd04df857043a6f4b84c7debdc50f2248887f), 2026-11-29 17:27 WAT), which has paid pockets #4 and #13 since. The run is read-only (it only reads the chain and asks the relay for a quote); its receipt is [`docs/proof/revoke-proof.json`](docs/proof/revoke-proof.json), and the run page lists `cast call` lines anyone can re-run at the same block.

**Contracts and identity:**
- [PocketRegistry (Celo mainnet)](https://celoscan.io/address/0xb46f314b52511224bc1efd48636e1428b1585766) — `0xb46f314b52511224bc1efd48636e1428b1585766`
- **ERC-8004 agent ID:** `10187`, registered from the Altana wallet `0x3308329dc148d7bA1c49cAfF58FDf81DBdFcd048` ([tx](https://celoscan.io/tx/0x5004a7802c4620ce994ece1b6d415bbd2d03ed6992da0e6625d2dcd4902b78e7)).
- Every payment tx carries the attribution tag `celo_35b1e46e453d` alongside `altana` and `pocket_agent_10187`.

**Try it in 2 minutes:** Open [Pocket](https://pocket-web.onrender.com) on your phone, create a passkey wallet, fund it with USDT, tap Grant agent key, create a pocket ≥ $1, and watch the next agent run pay it.

## Why I built it

People abroad want to send money home on a schedule without handing custody to anyone. A session key with onchain caps, an allowlist, and an expiry does exactly that — the agent can only ever do what the owner granted, and the owner can pull the plug from their phone.

## How to use it

1. Open https://pocket-web.onrender.com and create a passkey wallet on Celo.
2. Fund it with USDT and tap **Grant agent key** (chooses caps, allowlist, expiry — one-time ~8.5 CELO key registration).
3. Create a pocket: recipient, USDT amount, payout currency, schedule.
4. The agent pays on schedule; receipts verify themselves onchain. Revoke the key anytime from the same page.
5. **Nothing to refresh.** Textile quotes use Pocket's partner API key (`TEXTILE_API_KEY` repository secret), so there's no signature to renew.

### Daily payout cap

Each pocket has a **daily payout cap in the receiver's currency**. It must be **at least what one payout delivers**, or the payout is skipped:
- **USDT pocket:** cap ≥ the USDT amount (1 USDT pocket → cap of at least 1 USDT). These pay 1:1 with no swap, so the card shows "Rate: 1:1, no swap" and there's no rate floor.
- **Other currencies (cNGN, wARS, wBRL, wMXN, wCOP, IDRX):** cap ≥ USDT amount × rate. Example: 1 USDT at ~1,442 cNGN needs a cap of at least 1,442 cNGN; set ~10% higher for rate moves. The form's tip shows the live figure.

**Currencies pause and resume by themselves:** Textile sometimes has no buyers for a currency (zero bid, or no ticker at all). When that happens the app marks it **"Paused · no buyers right now"**: it's greyed out in the currency picker for new pockets, and any existing pocket paying out in it shows a calm notice ("Colombian Peso is paused on Textile. Payments will retry automatically when buyers return."). The app re-checks every 20 seconds while the page is open and visible (one call to `/api/rates/status`, which shares one Textile fetch per 10 seconds across all visitors) and switches the currency back on as soon as a maker bids again; no stale "last trade" rate is ever shown as usable. `/api/rates?currency=XXX` now returns `available: true` with the live `bid`, or `available: false, reason: "no_buyers"` (plus `lastPrice` when there is one). If Textile's feed itself is down, the app treats it as "can't check right now" and doesn't pause anything. USDT payouts never touch Textile, so they're always available. The agent already skips a due payout with no Textile quote and retries it on its next run, so nothing is lost while a currency is paused.

**Agent runs and network blips:** the Pocket agent workflow caches npm packages between runs and retries the install (npm's own download retries, then up to 3 attempts of `npm ci`), so a brief npm registry outage doesn't skip a payout check.

**Cold starts:** the web app runs on Render's free plan, which sleeps after about 15 idle minutes and shows a "Service waking up" screen for up to a minute. A `keep-warm` GitHub Action pings it every 10 minutes to keep it awake; if you still see that screen, wait a moment and it loads.

### Agent identity (ERC-8004)

Following the organizers' guidance, Pocket's ERC-8004 identity **#10187** is registered **from the Altana smart-account wallet named on the entry** (`0x3308…d048`), using the SDK's `registerAgentIdentity` with a passkey approval ([tx](https://celoscan.io/tx/0x5004a7802c4620ce994ece1b6d415bbd2d03ed6992da0e6625d2dcd4902b78e7), 2026-11-30 15:47 WAT). Users never register anything: the agent stamps `pocket_agent_10187` plus the app tag `celo_35b1e46e453d` on every payout from any user's wallet.

### How much to fund (learned from real wallets)

Altana charges every action a relay fee, and it checks that the wallet can cover its **worst-case quote**, not just the fee it ends up charging. Two test wallets hit this, so fund with headroom:

| Step | Charged (typical) | Must be in the wallet first |
| --- | --- | --- |
| First action (activates the passkey wallet: registers its passkey key in Altana's KeyStore) | **~8.5–9.1 CELO** keystore fee | until then the app shows "Not active yet" |
| Grant a brand-new agent key | another **~8.5–9 CELO** keystore fee | ~9 CELO plus USDT for the relay fee |
| Give agent access to a pocket | ~0.09–0.11 USDT (non-USDT pockets also re-approve Textile checkers) | **~0.25 USDT** (the quote ceiling; 0.346 USDT was refused on a busy day, 0.354 passed) |
| Create, edit, pause or delete a pocket | ~0.005 USDT | ~0.02 USDT |
| Each payout | pocket amount + ~0.01–0.02 USDT fee | pocket amount **+ 0.02 USDT** (the agent skips with `insufficient_usdt` below this) |
| Send / sweep (Home → Send) | under 0.01 | the app's *Max* leaves the fee for you |

**Setup total: plan on about 18 CELO, and fund about 21 CELO for headroom.** Both real wallets paid two keystore fees within minutes of each other: 9.11 + 8.67 CELO (0x631b…F165) and 8.76 + 8.52 CELO (0x3308…d048). Re-granting a key later costs one more (8.54 CELO).

Rules of thumb:
- Keep at least **0.5 USDT** above your pocket amounts so access grants and edits never stall.
- The agent key's **daily USDT cap** limits the total paid per day (relay fees count too). Two payouts that add up past the cap on one day: the second waits for the next day.
- **Which currency pays fees:** CELO only for keystore registrations (wallet activation and each brand-new agent key). After that every fee is in USDT: pocket edits, giving access and each payout.
- If USDT runs short, your own (owner) actions fall back to paying the fee in CELO. The agent's payouts have no CELO fallback, so they always need USDT.
- Never send funds to a wallet that still says "Not active yet" (a passkey wallet can't be recovered before its first transaction; see [altana-sdk#174](https://github.com/altananetwork/altana-sdk/issues/174)).

## Screenshots

| Home (signed out) | Verified receipt (real mainnet payment) |
| --- | --- |
| ![Pocket home](docs/screenshots/home.png) | ![Receipt: 1,441 cNGN paid](docs/screenshots/receipt-paid.png) |

## What v2 does

- **Receiver chooses the currency.** The sender selects the receiver's payout token when creating or editing a pocket. USDT payouts transfer directly; other supported fiat corridors are quoted by Textile.
- **Once or recurring.** Repeat is Once, Weekly, or Monthly. A one-off pocket closes on its first successful payment and the registry refuses a second payment.
- **On-chain rules.** PocketRegistry stores the payout token, USDT amount, payout daily cap, optional minimum output rate, public note, and schedule. The registry holds no funds. Only the owner can edit rules; only the approved Altana wallet can mark or skip a due payment.
- **Rate guard.** A floor of zero disables the guard. Otherwise the registry independently checks the quoted output rate before it accepts a payment mark. A floor can be changed with `setMinRate` without changing other pocket settings.
- **Public evidence.** PocketPaid stores the last payment details and emits the output token, USDT spent, output amount, tx reference, timestamp, and next due time. PocketSkipped publishes a reason code. The app reads both event streams and each receiver receipt re-checks the Celo transaction when opened.

## How it works

```
Owner ── grant session key (passkey) ──▶ Altana wallet (caps, allowlist, expiry onchain)
Owner ── createPocket(recipient, amount, token, schedule) ──▶ PocketRegistry (Celo)
                                        │
Agent (cron ~15 min) ── due? ──▶ Textile RFQ quote (Pocket partner API key)
                                        │  rate/cap guards pass
                                        ▼
              Altana session batch: USDT approve → Textile swap → transfer → markPaid
                                        │
                                        ▼
        PocketPaid event + receipt page re-verifies the tx · attribution tag on every tx
```

- **PocketRegistry** stores rules only — it holds no funds. Owner edits; the approved Altana wallet marks or skips.
- **The agent** reads due pockets, requests firm Textile quotes with Pocket's Textile partner API key (no owner signature to renew; without the key it falls back to the owner-signed TakerControl proof, valid about 12h), and executes one atomic Altana session batch per payment.
- **The web app** is fully self-service: passkey onboarding, grant/revoke of the session key, pocket management, and verified receipts — everything works from a phone.

## Tags and the Altana relay

Pocket pays from the user's Altana smart wallet. Altana's relayer submits each on-chain transaction and pays the gas; the signer and authoriser is the user's own Altana wallet. The relayer is the outer transaction sender, not the account authorising the payment.

Every Pocket transaction carries the ERC-8021 attribution code `celo_35b1e46e453d` together with Altana's `altana` code. Agent payments also carry `pocket_agent_10187`, identifying Pocket's ERC-8004 agent.

With `@celo/attribution-tags` 0.7.0, `verifyTx` verifies the executed Altana relay intent and returns its codes plus the signing wallet as `sender`.

Example:

```ts
const result = await verifyTx({
  client,
  hash: "0xe2cf1b5640dfd414d0f131ed613c5b6e657fad118429fc67f8e862af6399bf0f"
});

// {
//   codes: ["altana", "celo_35b1e46e453d", "pocket_agent_10187"],
//   schemaId: 0,
//   sender: "0x631b80c94cfc4a750e3b0fc7672af745923ff165"
// }
```

## Supported Celo currencies

All addresses and decimals below are copied from [Textile's official Celo address book](https://docs.textilecredit.com/protocol/address-book.html) (chain ID 42220).

| Receiver currency | Token | Celo contract | Decimals |
| --- | --- | --- | ---: |
| US Dollar | USDT | `0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e` | 6 |
| Nigerian Naira | cNGN | `0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f` | 6 |
| Argentine Peso | wARS | `0x0DC4F92879B7670e5f4e4e6e3c801D229129D90D` | 18 |
| Brazilian Real | wBRL | `0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0` | 18 |
| Mexican Peso | wMXN | `0x337E7456B420bD3481e7FA61fA9850343d610d34` | 18 |
| Colombian Peso (wrapped) | wCOP | `0x8a1D45e102e886510e891d2Ec656a708991e2D76` | 18 |
| Colombian Peso | COPM | `0xC92E8Fc2947E32F2B574CCA9F2F12097A71d5606` | 18 |
| Indonesian Rupiah | IDRX | `0x18Bc5bcC660cf2B9cE3cd51a404aFe1a0cBD3C22` | 2 |
| British Pound | VGBP | `0x7aE4265eCfc1F31bc0e112DfcFE3D78E01f4BB7f` | 18 |
| Swiss Franc | VCHF | `0xc5eBeA9984c485EC5D58cA5a2D376620d93aF871` | 18 |

MiniPay shows dollars only. The currency picker does not change the sender's balance denomination: the sender funds the pocket in USDT.

## How refusals work

A due payment is not sent when a guard fails:

| Reason | Meaning |
| --- | --- |
| `rate_below_floor` | Textile's quoted output is below the pocket's minimum rate |
| `over_cap` | The quote or payment exceeds its USDT or payout daily cap |
| `no_quote` | Textile has no firm quote for the requested corridor or amount |
| `session_expired` | The pocket's approved Altana session has expired |

**Revoked key.** Every run asks the Altana KeyStore whether the pocket's session key is still valid before it builds a payment. A revoked key is refused with a `REFUSED: pocket N was not paid … No transaction was sent.` log line (`session_revoked`), and nothing is signed. Revoking in the app also clears the key from your open pockets. To show a refusal on demand, run the **Revoke proof** workflow (Actions → Revoke proof → pocket ID, optional revoke tx): it unseals the key a pocket was approved with, checks the KeyStore and the wallet at one pinned block, asks the Altana relay to quote a payout with it (nothing is signed or sent), and writes `revoke-proof.json` plus a summary on the run page.

**Not enough USDT.** Before any payout, the agent reads the paying wallet's USDT balance. If it is below the pocket amount plus a 0.02 USDT relay-fee buffer, the agent skips that pocket with a plain log line (`insufficient_usdt`: what the wallet holds and what it needs) instead of the relay's "Quote has asset deficits" error. This skip is not written on chain, because the write would need a USDT fee the wallet can't pay. The pocket stays due and retries on the next run. The web app shows the same warning on the pocket card, so you can top up before the agent runs.

The agent records at most one skip event for a due period. A skip does not advance the schedule; later runs can retry that same due payment. Pocket payment permission ends one hour before the Altana key's own expiry. During that final hour the still-valid Altana key can publish the agent-only `session_expired` skip, but cannot mark a payment. After the Altana key itself expires, the owner must grant a new session. A one-off closes only after a payment. Payment transfer and markPaid are in one Altana batch so a failed on-chain rule reverts the transfer too.

**Owner actions show their fee first.** Creating, editing, pausing or deleting a pocket, and "Give agent access", first ask Altana for a fee quote. The fee is paid in USDT by default. If the USDT quote is refused or the wallet is short, the action pays in CELO instead, and a bundle the relay refused (status 300, never broadcast) is retried once in CELO. When neither works, the app says why (the fee, the shortfall, or any extra CELO the action needs) instead of a bare relay error. Granting a brand-new agent key also needs Altana's CELO-only keystore fee (about 8.8 CELO, with 10% sent upfront and refunded). "Give agent access" reuses your existing key and doesn't pay it. For non-USDT pockets it also re-approves Textile's signature checkers on that key in the same batch, so an older key heals itself instead of needing a new one (which would cost another keystore fee). It only adds the checkers the key is actually missing, and the session it stores onchain no longer carries the old Textile proof (about 1.3 KB), and it's compressed (`z1:` + deflate, about half the size; older plain sessions still read fine). Together that took this write from about 2.9M to about 1.3M gas. Before any owner action asks for your passkey, the app also estimates its gas and stops with a plain message (no fee) if it would exceed Altana's relay limit.

**Send.** On Home, Active pocket cards show a green ✓ **Last paid** line with the amount in the receiver's currency, the date and a receipt link once the agent has paid them.

**Home** shows a balances card (USDt and CELO for fees), then *Send*, *Receive* and *Refresh*. Your short address has a *Copy* button right under the balances, and *Receive* shows the full address with a copy button. Signed out, it shows *Create passkey wallet* and *Sign in* instead. After a page refresh the wallet reopens **read-only** (your passkey isn't asked for until needed); tap *Unlock with passkey* to make changes again. *Send* opens a sheet that moves USDT or CELO straight out of your wallet, signed with your passkey. It uses no agent key or keystore, so it costs only a small relay fee. *Max* asks Altana for its worst-case fee on a 1-unit send and fills in the balance minus that fee. A CELO send pays its fee in USDT when the USDT covers it, so all the CELO can go; otherwise each asset pays its own fee. To empty a wallet, tap *Send everything*: it quotes the fee on a 1-unit version, then moves all USDT and CELO in one batch (fee in USDT when it covers it, otherwise in CELO), leaving only the unused part of the fee ceiling as dust. Relay refusals show as a short plain message.

## Project layout

- `contracts/` — PocketRegistry and Foundry tests
- `packages/core/` — Celo addresses, currency list, ABIs, and session permissions
- `apps/agent/` — Textile RFQ client and Altana session runner
- `apps/web/` — passkey wallet, pocket controls, activity, and receiver receipts
- `deploy/` — phone-friendly registry deployment page and compiled creation bytecode
- `docs/` — deployment guide and integration notes

## Build and tests

    npm install
    npm test

`npm test` works straight after `npm install`, offline and with no secrets: it builds the shared `@pocket/core` package first, runs the agent tests, then runs the contract tests if Foundry (`forge`) is installed and skips them if not. `npm run build` builds everything (core, agent, web app).

Agent tests mock Textile quotes, Altana sessions, and transaction execution. These commands must not send Celo transactions.

Dependency security: viem, ws and fflate were bumped, vitest was upgraded to 4.x, and `postcss` is pinned via an npm `overrides` entry in the root `package.json`. `npm audit` is clean (0 vulnerabilities).

## Mainnet safeguards

- Celo mainnet only (chain ID 42220).
- The agent key's USDT daily cap is picked from 1, 5, 10, 25, 50 or 100 USDT (100 is the hard maximum); relay fees count toward it.
- The session call allowlist only permits transfer on the selected payout tokens, USDT approve to Textile when conversion is needed, and PocketRegistry mark/skip methods.
- The Textile swap must go to one of two documented Celo contracts with its own selectors: the reactor (`execute`, `executeBatch`) or, for Operator Vault fills, the VaultOrderExecutor `0x01b006d5c687bde182aa36F542f1f014144742e2` (`fill`). The exact USDT approval goes to whichever of the two the swap calls. Quote expiry is checked again before execution and the one permitted 502 retry uses a fresh nonce/signature.
- Never commit signing keys, session private keys, or environment secrets. Only the scheduled agent workflow sends payouts, within each user's onchain key limits; build/test CI never deploys or pays.
- Scheduled checks run about every 15 minutes. A late run still considers overdue pockets due.
