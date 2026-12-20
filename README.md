> **Flat layout:** this copy keeps every file in one folder so it can be uploaded from a phone. `utils-dom.js` = `src/utils/dom.js`, and so on. The full project with tests is in qms-taskmarket.zip.

# QMS TaskMarket

An optimization-challenge marketplace for **QMS Testnet** (chain ID 19480). Clients publish a problem and can lock the reward in an escrow contract. Solvers submit approaches. The client shortlists, then accepts one, and the contract pays the solver.

Built for the QMS Network Builder Program. No framework, no build step, no runtime dependencies: plain ES modules, deployable to Vercel as a static site.

---

## Live deployment (QMS Testnet)

| | |
|---|---|
| Live app | https://qms-taskmarket.vercel.app |
| Network | QMS Testnet, chain ID 19480 |
| Contract | [`0xcCdE64031D8aF5FcfAED1ccD60Fa24808a0a1D78`](https://testnet.qmsscan.io/address/0xcCdE64031D8aF5FcfAED1ccD60Fa24808a0a1D78) |
| Deployment tx | [`0xd35f9433b9cdc88b0564ba9b16ef4be61fc76df058290b5d0ed40d530a627f80`](https://testnet.qmsscan.io/tx/0xd35f9433b9cdc88b0564ba9b16ef4be61fc76df058290b5d0ed40d530a627f80) |
| Compiler | Solidity 0.8.34, Via IR, deployed through Remix with an injected wallet |

**Browser warning:** MetaMask may show a warning on this demo because it is hosted on a shared `vercel.app` subdomain. This is an independent, open-source testnet prototype. Please use a test-only wallet with no real funds.

---

## What is real and what isn't

| Area | Status |
|---|---|
| Marketplace: publish, browse, search, filter, sort | **Implemented**, tested in a browser |
| Lifecycle Open → In Progress → Completed (+ Cancelled on-chain) | **Implemented** |
| Client and solver dashboards | **Implemented** |
| Live block / latency / chain-ID from the public QMS RPC | **Implemented** |
| Wallet connect (EIP-1193 + EIP-6963), add/switch to QMS Testnet | **Implemented**, used with MetaMask on QMS Testnet |
| `TaskMarketplace.sol` (escrow, accept, refund) | **Deployed on QMS Testnet. Not audited.** |
| On-chain publish, submit and accept-and-pay | **Run on QMS Testnet** (publish, submit from a second wallet, accept; escrow paid to the solver) |
| On-chain cancel and refund | **Run on QMS Testnet** (escrowed challenge cancelled, reward refunded) | **Wired; so far only tested against a mock** |
| QMS's native proof-of-useful-work marketplace (QUBO jobs) | **Not used.** The QMS docs place client job submission in QMS v2 |
| Shared backend | **Not built.** Local-mode challenges live in one browser; on-chain ones are shared |

Publishing is on-chain by default, with or without escrow. A **Local** switch saves a challenge in the browser only. Every record is badged **Local**, **⛓ On-chain** or **Sample**, and local actions are never presented as blockchain transactions.

This is a testnet prototype and has not been audited. Do not use it with real funds.

---

## Run locally

```bash
node scripts/serve.mjs        # http://localhost:5173  (any static server works)
node tests/run.mjs            # 46 unit tests, no dependencies
node tests/e2e.mjs            # 29 browser journeys (needs Playwright + the server running)
```

Node 18+. The unit tests need nothing installed. The end-to-end tests need Playwright with Chromium (`npm i -D playwright`; the script currently resolves it from a global install path, so edit the `createRequire(...)` line at the top if yours differs).

## Deploy to Vercel

1. Push this folder to your GitHub repo (replace the old single-file site).
2. In Vercel, import the repo. Framework preset **Other**, no build command, output directory = repo root.
3. `vercel.json` already sets security headers and a Content-Security-Policy that allows only this origin, Google Fonts and `https://rpc.testnet.qms.finance`.

If you add a second RPC or an analytics script, extend `connect-src` / `script-src` in `vercel.json`, or the browser will block it.

---

## Deploy the contract (this is the step that makes it "on-chain")

The QMS docs (docs.qms.finance → *For developers → Deploy a smart contract*) describe standard EVM tooling. Compile for the EVM version the docs specify (Prague/Cancun).

**Easiest: Remix** (remix.ethereum.org)
1. Create `TaskMarketplace.sol`, paste `contracts/TaskMarketplace.sol`.
2. Compiler 0.8.24 or newer, EVM version per the QMS docs. Compile. Fix anything it reports.
3. Turn **Via IR** on if you get a "stack too deep" error. *Deploy & Run* → Environment *Injected Provider* (this must be inside the MetaMask app browser on a phone) → your wallet on QMS Testnet (add it from the app's Network page). Get test QMS from the faucet at `https://faucet.testnet.qms.finance`.
4. Deploy. Copy the contract address and the transaction hash.
5. Check it on `https://testnet.qmsscan.io`.

**Then point the app at it**
- Quick: open the app → **Network** → paste the address → *Verify & use*. (Stored in your browser only.)
- Permanent for every visitor: set `DEPLOYED_CONTRACT.address` in `config.js` and redeploy.

### Verify on a real network (do this before claiming integration)
- [x] Contract compiles (needs Via IR) and deploys
- [x] Publish an escrowed challenge: tx confirms on QMSScan
- [x] Submit a solution from a **second** wallet
- [x] Accept: solver is paid from escrow
- [ ] Cancel a fresh challenge: refund arrives.
- [ ] Try cancelling after a shortlist: the app shows the contract's revert reason.
- [ ] Save QMSScan links and screenshots for your submission.

If any step fails against the real network, tell me the exact error and I'll fix it. The mock tests can't catch real-network quirks (RPC rate limits, wallet-specific behavior, gas estimation differences).

---

## Architecture

```
index.html                 shell: nav, #app, modal root, toasts
src/
  config.js                QMS Testnet values (from the official docs), categories, limits, contract address
  main.js                  router (#/ #/marketplace #/dashboard #/network), event wiring, live network polling
  actions.js               every user journey (publish, submit, review, cancel, wallet, contract setup)
  state/
    store.js               data layer: local records + remote (chain) records, lifecycle, search/filter, dashboards
    app.js                 shared UI context
  services/
    chain.js               JSON-RPC (batched), wallet (EIP-1193/6963), network switch/add, tx send, receipt polling
    contract.js            TaskMarketplace bindings: read-all-from-chain, publish/submit/review/cancel
    abi.js                 ~100-line ABI encoder/decoder (no dependency)
  utils/
    keccak.js              Keccak-256 (verified against published vectors)
    validate.js            input normalisation + validation (same rules for local and on-chain)
    dom.js                 escaping html`` templates, modal, toasts
    format.js              units, dates
  components/              cards, modals, custom select, tx bar, landscape canvas
  pages/                   home, marketplace, dashboard, network
  styles/                  base.css, components.css
contracts/TaskMarketplace.sol
tests/run.mjs              unit tests
tests/e2e.mjs              browser journeys (mock wallet + mock RPC backed by a JS model of the contract)
scripts/serve.mjs          dev server
```

**Data model.** Each challenge and submission carries `source: "local" | "chain"` and a namespaced key (`local:<uuid>`, `chain:<id>`, `chain:<cid>:<sid>`), so the two sources can never collide. Local data is stored under `qmsTaskMarket.v2`. The original prototype's three localStorage keys are migrated once on first load and left untouched.

**Lifecycle.** Open → (client shortlists a submission) In Progress → (client accepts) Completed. Rejecting the last shortlisted submission returns it to Open. On-chain challenges can also be Cancelled (refund).

**Contract rules (TaskMarketplace.sol).**
- Escrowed challenges require a future deadline.
- The creator cannot submit to their own challenge.
- Only the creator can shortlist, reject, accept or cancel.
- Accepting pays the full escrow to the solver. State changes happen before the transfer, and a reentrancy guard is used.
- Solver protection: after a shortlist, the creator cannot cancel until the deadline + 7 days.
- Size caps on all text, and a cap of 200 submissions per challenge.
- It has no `receive`/`fallback`, so stray transfers revert.

**Network details** come straight from the QMS docs: chain 19480 (0x4c18), RPC `https://rpc.testnet.qms.finance`, explorer `https://testnet.qmsscan.io`, symbol QMS (18 decimals), ~10 s probabilistic blocks. Transactions follow the docs' guidance: gas limit = estimate + 20%, `maxFeePerGas` = 2 × base fee + priority fee. Please re-check `config.js` against the docs before submitting, since testnet endpoints can change.

## Known limitations (be upfront about these in your application)

- **Not audited.** Treat the contract as a prototype, testnet only.
- **Content is public and permanent on-chain**, and costs gas per byte. Don't put secrets in challenge data. For large data, link to it.
- **Reads are O(n) RPC calls** (batched, capped at 150 challenges). Fine for a demo; a real deployment would add an indexer or events.
- **Pull vs push payments.** A solver address that rejects incoming QMS (a contract without a payable fallback) makes `accept` revert; the creator then picks another submission. No funds are lost.
- **Local mode is per-browser.** There's no backend, so local challenges aren't shared and can be cleared with site data.
- **Mobile wallets.** Wallet extensions don't inject into ordinary mobile browsers. On a phone, open the site inside your wallet app's built-in browser.
- **"Disconnect"** only forgets the wallet inside the app; revoke site access in your wallet to fully disconnect.
- **No file uploads.** Submissions are text plus an optional link.

## Ideas that would deepen the QMS angle

The brief asked for a meaningful use of QMS rather than just a wallet connection. Today the QMS-specific parts are the network integration and the escrow contract on QMS Testnet. Strong next steps, once the contract is live:

1. **QUBO-formulated challenges.** Add a structured "QUBO" category where clients upload a matrix and solvers must return a bitstring. The contract (or an off-chain verifier) can check the objective value, so acceptance becomes objectively verifiable instead of a judgment call. This is the natural fit with QMS's useful-work focus.
2. **Auto-accept by threshold.** Client sets a target objective value; the first verified solution beating it is paid automatically.
3. **v2 bridge.** When QMS v2 opens client job submission, route verified-QUBO challenges to the protocol marketplace instead of this app-layer contract.

## License

MIT
