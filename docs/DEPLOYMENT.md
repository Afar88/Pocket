# Deploy Pocket

Pocket uses a free Render web service for the user-facing app and GitHub Actions for scheduled agent runs. The registry deployment and any wallet funding or payment remain explicit operator actions; the hosting setup does not submit mainnet transactions.

## 1. Local prerequisites

- Node.js 22 and npm
- Foundry (forge, cast)
- A Celo RPC URL
- A Celo attribution code assigned to you
- A passkey-capable browser
- An Altana wallet funded with the USDt you intend to use

Install packages and build:

    npm install
    npm run build

Run the local tests:

    npm run test:agent
    forge test

The agent tests use injected mock quote, session-check, and execution dependencies. They do not connect to Textile, Altana relay, or Celo.

## 2. Deploy the new PocketRegistry from the phone page

The v2 registry is a fresh deployment. It stores payment rules only and holds no funds. Build the branch and commit `deploy/registry.bytecode` before using the deploy page.

1. Open the GitHub Pages deploy page in the MetaMask mobile browser.
2. Connect the wallet and switch to Celo mainnet (chain ID 42220).
3. Tap **Deploy to Celo mainnet** and confirm the deployment transaction in your wallet.
4. Copy the deployed contract address from the result card. Verify the transaction and contract address on Celoscan.
5. In GitHub repository **Settings → Secrets and variables → Actions → Variables**, update `REGISTRY_ADDRESS` to the new address.
6. In Render, open the `pocket-web` service and update its `REGISTRY_ADDRESS` environment variable to the same address. Save the change, but do not assume production has updated until you intentionally deploy the web service.

Do not reuse the previous v1 registry address: the v2 Pocket ABI and storage layout are different. Deployment is an operator action from the phone page; CI does not submit this transaction.

## 3. Configure the Pocket web service on Render

Create the `pocket-web` web service from `render.yaml` on Render's **free** plan. The Blueprint contains no agent worker.

The free web service sleeps after 15 minutes without traffic. Its first request after sleeping can take about a minute while the service wakes.

Set these environment variables on `pocket-web`:

| Variable | Value |
| --- | --- |
| `CELO_RPC` | Celo RPC URL (the Blueprint supplies a public Celo RPC default) |
| `ATTRIBUTION_TAG` | Your lowercase Celo attribution code |
| `REGISTRY_ADDRESS` | The deployed PocketRegistry address |
| `AGENT_ENC_PUBLIC_KEY` | Public half of the agent encryption keypair; safe to expose to the web app |

The three values marked `sync: false` are entered in Render's environment settings. Never configure the agent encryption private key on Render: `AGENT_ENC_PRIVATE_KEY` belongs only in GitHub Actions repository secrets.

## 4. Configure the scheduled agent in GitHub Actions

The agent runs from `.github/workflows/agent.yml` after the multi-user workflow is merged. It is scheduled every 15 minutes and can also be started manually with **workflow_dispatch**. Workflow concurrency prevents overlapping runs.

In the repository's **Settings → Secrets and variables → Actions**, add these repository secrets:

| Secret | Purpose |
| --- | --- |
| `AGENT_ENC_PRIVATE_KEY` | Private half of the agent encryption keypair |
| `CELO_RPC` | Your private Celo node/RPC URL (it contains an API key, so keep it a secret). Optional: without it the agent falls back to the public Celo RPC. |
| `TEXTILE_API_KEY` | Pocket's Textile partner API key for FX quotes |

Add these repository Actions variables:

| Variable | Value |
| --- | --- |
| `ATTRIBUTION_TAG` | Your lowercase Celo attribution code |
| `REGISTRY_ADDRESS` | The deployed PocketRegistry address |

Set the secrets yourself in GitHub repository settings. Do not commit them, put them in a workflow file, or send them in a pull request or chat message.

## 5. Generate the agent encryption keypair

Generate the keypair locally with:

    npm run keygen --workspace @pocket/agent

Copy the **public** half into Render as `AGENT_ENC_PUBLIC_KEY`. Store the **private** half in the GitHub Actions repository secret `AGENT_ENC_PRIVATE_KEY`. Keep the generated private half out of the repository, Render, build logs, pull requests, and chat.

There is no agent EOA key: the payment loop acts only through each user's Altana session key, and `AGENT_ADDRESS` is just the public address of the Altana wallet that owns the ERC-8004 identity. The web app only needs the agent's public encryption key. **Users never generate, copy, or paste a session private key.**

## 6. Create a wallet and grant the agent session

1. Open the deployed Pocket site. The first visit can take about a minute if the Render free service has been sleeping.
2. Choose **Create passkey wallet**. On a later visit choose **Sign in** to recover the same wallet.
3. Confirm the address shown in the app. It is the Altana smart wallet, not the agent signing-key address.
4. Fund the wallet with only the USDt you intend to use and enough balance for Altana's relayer fees.
5. Create a pocket for a recipient address you control.
6. In the Altana wallet, approve the agent's displayed public key as the session signer. Review the requested cap, contract/function allowlist, and expiry before approving.
7. Confirm the pocket is stored in PocketRegistry. Use the Pocket UI to revoke the session when it should no longer be active.

The web app uses the configured public encryption key to protect session material for the agent. Neither the agent signing private key nor the encryption private key is shown to users.

The USDT session cap is hard-limited to 5 USDT per day by the web flow. Per-payout-token session caps are assembled from the active pocket rules. Altana relay fees also consume the session's spend allowance, so leave headroom. The agent independently checks the stored owner, session key ID, and live Keystore status before quoting or paying.

**First transaction rule:** the first transaction from a newly created Altana wallet must go through Altana's relay (for example, the first `grantSession` / `execute` flow). Do not try to initialize the wallet by sending a direct transaction from an unrelated EOA or by bypassing the relay.

## 7. Supervise the first live payment yourself

Do not enable unattended payments until you have checked the Textile and Altana open questions in `OPEN_QUESTIONS.md`.

For the first payment:

1. Confirm the scheduled agent run sees the expected due pocket.
2. For a non-USDT pocket, confirm the Textile RFQ is for Celo chain ID 42220, USDT to the pocket's selected payout token, the expected Altana smart-wallet taker, and the documented Textile reactor (or, for an Operator Vault fill, the documented VaultOrderExecutor). For a USDT pocket, confirm there is no Textile request.
3. For a converted payment, confirm the firm quote amount, output, and expiry.
4. Watch for an exact USDT approval only if the current allowance is too low. Approval, swap, payout, and markPaid belong in one Altana batch.
5. Verify the payout token transfer and PocketPaid event from the run log's Celoscan link.
6. Check the attribution entry with verifyTx; the agent logs the returned codes and whether your tag was present.
7. Confirm PocketPaid (or PocketSkipped with its reason code) and inspect the updated nextDue or one-off closed state.
8. Revoke the session from the UI and confirm subsequent runs skip the pocket.

Do not treat an agent log as proof of payment by itself. Verify the transaction receipt, recipient cNGN balance, registry events, and session status onchain.

## 8. ERC-8004 identity (one-time, from the Altana wallet)

Pocket's ERC-8004 identity is owned by the **Altana smart-account wallet** that is named on the hackathon entry, as Altana and the organizers require: never a separate empty wallet, the session key, or the relay. A passkey wallet is not auto-registered by the SDK, so the identity was created once with `client.registerAgentIdentity({ wallet, signer })` and a passkey approval (#10187, from `0x3308…d048`, tx `0x5004a780…78e7`). The wallet pays gas; the registry charges no fee. The one-time button used for this has been removed from the app.

Pocket's registry payment cutoff is set one hour before the Altana SDK key expiry. That hour is reserved for the still-valid Altana session to publish the agent-only `session_expired` skip event; payment marks are already blocked by the registry during that window.

## Safety notes

- The agent key's USDT daily cap is chosen from 1, 5, 10, 25, 50 or 100 USDT (100 is the hard maximum); relay fees count toward it.
- The Registry stores rules, not assets; the Altana wallet holds the funds.
- Pausing or deleting a pocket does not replace revoking a compromised session key.
- Revoke an affected session immediately if its session key is compromised.
- Registry deployment, wallet funding, key grants and identity registration are explicit user actions. Payouts are sent only by the scheduled agent workflow within each user's onchain key limits; build/test CI and hosting never send transactions.

## 9. Phone-only setup (no laptop needed)

Everything below runs from a phone browser and the repo's Actions tab.

1. **Deploy the v2 registry**: after confirming `deploy/registry.bytecode` is rebuilt from the v2 contract, open the GitHub Pages deploy page (`https://<owner>.github.io/<repo>/`) in the MetaMask mobile browser, connect, switch to Celo mainnet, and tap Deploy. Copy the contract address into GitHub Actions variable `REGISTRY_ADDRESS` and Render `pocket-web` `REGISTRY_ADDRESS`.
2. **Make the encryption key pair**: open the `keys.html` page linked from the deploy page, tap "Make key pair", and copy the private key straight into the GitHub secret `AGENT_ENC_PRIVATE_KEY`. Put the public key in the web service environment as `AGENT_ENC_PUBLIC_KEY`. The page makes no network calls; the pair is identical to `npm run keygen`.
3. **Agent identity**: already registered (#10187) from the Altana wallet on the entry; see section 8. Nothing to run.
