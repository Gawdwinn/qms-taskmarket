import { html } from "./utils-dom.js";
import { QMS_TESTNET } from "./config.js";
import { shortAddr } from "./utils-format.js";
import { addressUrl } from "./services-chain.js";

/** What is real vs planned. Keep this table truthful: it is the honesty contract of the app. */
const STATUS_ROWS = [
  ["Marketplace (publish, browse, search, filter)", "Implemented", "Works in local mode and against the contract."],
  ["Lifecycle: Open → In Progress → Completed", "Implemented", "Shortlisting moves a challenge to In Progress; accepting completes it."],
  ["Client & solver dashboards", "Implemented", "Counts derive from the same records as the marketplace."],
  ["Wallet connection (EIP-1193 / EIP-6963)", "Implemented", "Adds/switches to QMS Testnet using the values in the QMS docs. Exercised against a mock wallet; try it with your own wallet."],
  ["Live block, latency, chain-ID check", "Implemented", "Read straight from the public QMS Testnet RPC."],
  ["TaskMarketplace escrow contract", "Implemented · testnet", "contracts/TaskMarketplace.sol is deployed on QMS Testnet by the project author. Testnet prototype: not audited."],
  ["On-chain challenge, submission, accept", "Implemented · testnet", "Publish, submit and accept-and-pay have been run on QMS Testnet. Cancel & refund has so far only been tested against a mock."],
  ["Native QMS useful-work marketplace (QUBO jobs)", "Planned by QMS (v2)", "Per the QMS docs, client problems on the protocol marketplace arrive in QMS v2. This app does not use it yet."],
  ["Backend / shared off-chain storage", "Not built", "Local challenges live in your browser only. On-chain challenges are shared."],
];

export function renderNetwork(ctx) {
  const t = QMS_TESTNET;
  return html`<div class="wrap">
    <div class="page-head"><div><div class="kicker">Network</div><h1>QMS Testnet.</h1>
      <p>Everything this app knows about the network comes from the official QMS docs. Nothing is invented.</p></div></div>
    <div class="split" style="margin-top:0">
      <div class="panel"><h3>Live status</h3><p>Read from the public RPC every few seconds.</p>
        <dl class="dl">
          <dt>Status</dt><dd data-bind="statusText">Checking…</dd>
          <dt>Latest block</dt><dd data-bind="block">—</dd>
          <dt>RPC latency</dt><dd data-bind="latency">—</dd>
          <dt>Chain ID</dt><dd data-bind="chainText">${t.chainId} (expected)</dd>
        </dl></div>
      <div class="panel"><h3>Network details</h3><p>Same five values any wallet asks for.</p>
        <dl class="dl">
          <dt>Name</dt><dd>${t.name}</dd><dt>Chain ID</dt><dd>${t.chainId} (${t.chainIdHex})</dd>
          <dt>RPC</dt><dd>${t.rpcUrl}</dd><dt>Symbol</dt><dd>${t.currency.symbol}</dd>
          <dt>Explorer</dt><dd><a href="${t.explorerUrl}" target="_blank" rel="noopener noreferrer">${t.explorerUrl}</a></dd>
          <dt>Faucet</dt><dd><a href="${t.faucetUrl}" target="_blank" rel="noopener noreferrer">${t.faucetUrl}</a></dd>
        </dl></div>
    </div>

    <div class="panel" style="margin-top:16px"><h3>Marketplace contract</h3>
      <p>Paste the address of your deployed <code>TaskMarketplace</code>. It is checked on QMS Testnet before it is used, and saved in this browser only. To make it permanent for every visitor, set it in <code>config.js</code>.</p>
      <div class="addr-row"><input id="contractInput" type="text" spellcheck="false" autocomplete="off" placeholder="0x…" value="${ctx.chain.address}" aria-label="Contract address" />
        <button class="btn btn-primary" data-action="save-contract">Verify &amp; use</button>
        ${ctx.chain.address ? html`<button class="btn" data-action="clear-contract">Disconnect</button>` : ""}</div>
      <p id="contractMsg" class="field-error" role="alert" hidden></p>
      ${ctx.chain.address ? html`<p class="notice">Using <a href="${addressUrl(ctx.chain.address)}" target="_blank" rel="noopener noreferrer">${shortAddr(ctx.chain.address)}</a> · ${ctx.chain.status === "ok" ? "reading successfully" : ctx.chain.status === "loading" ? "loading…" : "read failed"}</p>` : html`<p class="notice warn">No contract configured. The app is running in local prototype mode.</p>`}
    </div>

    <div class="panel" style="margin-top:16px"><h3>What's implemented, and what isn't</h3>
      <table class="status-table"><tbody>${STATUS_ROWS.map(([a, b, c]) => html`<tr><td>${a}</td><td><span class="badge ${b.startsWith("Implemented") ? "open" : b.startsWith("Wired") || b.startsWith("Written") ? "progress" : "localsrc"}">${b}</span><br /><span style="font-size:13px">${c}</span></td></tr>`)}</tbody></table>
    </div>
  </div>`;
}
