import { html } from "./utils-dom.js";
import { QMS_TESTNET } from "./config.js";
import { getAllChallenges, STATUS } from "./state-store.js";
import { challengeCard } from "./components-cards.js";

const CHIPS_A = ["EVM-compatible", "QMS Testnet", "Chain ID 19480", "Escrow contract", "Open → In Progress → Completed", "QUBO-ready", "Proof-of-useful-work", "10 s blocks", "Post-quantum finality"];
const CHIPS_B = ["Publish", "Compare", "Settle", "Wallet-signed", "Explorer-verifiable", "Local mode", "On-chain mode", "Vehicle routing", "Portfolio optimization", "Scheduling"];

const ticker = (items, cls = "") => {
  const row = items.map((t, i) => html`<span class="chip ${i % 4 === 2 ? "dark" : ""}">${t}</span>`);
  return html`<div class="ticker ${cls}" aria-hidden="true">${row}${row}</div>`;
};

export function renderHome(ctx) {
  const featured = getAllChallenges().filter((c) => c.status === STATUS.OPEN).slice(0, 3);
  return html`<div class="wrap">
    <section class="hero">
      <div class="eyebrow"><span class="dot" data-bind="dot"></span> QMS Testnet · Chain ID ${QMS_TESTNET.chainId}</div>
      <h1>Turn complex problems into <span class="grad">better outcomes.</span></h1>
      <p class="lead">Publish an optimization challenge, compare the approaches solvers propose, and settle the reward through an escrow contract on QMS Testnet.</p>
      <div class="hero-cta">
        <button class="btn btn-primary btn-lg" data-action="publish">Publish a challenge <span class="arrow">↗</span></button>
        <a class="btn btn-lg" href="#/marketplace">Explore marketplace <span class="arrow">→</span></a>
      </div>
      <p class="hero-note">An independent prototype exploring useful computation applications on QMS.</p>

      <div class="stat-row" aria-label="Live QMS Testnet status">
        <div class="stat"><b data-bind="block">—</b><span><i class="dot wait" data-bind="dot2"></i>Live block</span></div>
        <div class="stat"><b data-bind="latency">—</b><span>RPC latency</span></div>
        <div class="stat"><b>${QMS_TESTNET.chainId}</b><span>QMS chain ID</span></div>
      </div>

      <div class="orb-scene">
        <canvas id="orb" role="img" aria-label="Decorative rotating wireframe sphere"></canvas>
        <div class="float-card fc1"><i>🔒</i><div><small>Escrow</small><strong>Reward locked in contract</strong></div></div>
        <div class="float-card fc2"><i>⇄</i><div><small>Workflow</small><strong>Publish · Submit · Review</strong></div></div>
        <div class="float-card fc3"><i>✓</i><div><small>Lifecycle</small><strong>Open → Completed</strong></div></div>
      </div>
      <div class="tickers">${ticker(CHIPS_A)}${ticker(CHIPS_B, "rev")}</div>
    </section>

    <section class="section">
      <div class="sec-head"><div><div class="kicker">How it works</div><h2>Publish. Compare. Settle.</h2></div></div>
      <div class="feature-grid">
        <div class="feature"><span class="num">01</span><h3>Clients publish</h3><p>Describe the objective, data and constraints. Optionally lock the reward in escrow so solvers know it's real.</p></div>
        <div class="feature"><span class="num">02</span><h3>Solvers propose</h3><p>Browse open challenges and submit an approach with supporting notes and a link to your work.</p></div>
        <div class="feature"><span class="num">03</span><h3>Rewards release</h3><p>Shortlist, then accept the best solution. For escrowed challenges the contract pays the solver directly.</p></div>
      </div>
      <div class="dark-card">
        <div class="kicker">Honest by design</div>
        <h3>Every record says where it lives.</h3>
        <p>Challenges are tagged <b>⛓ On-chain</b> when they come from the contract on QMS Testnet, and <b>Local</b> when they are stored only in your browser. Local actions are never presented as blockchain transactions.</p>
        <a class="btn btn-primary" href="#/network">See what's live <span class="arrow">→</span></a>
      </div>
    </section>

    <section class="section">
      <div class="sec-head"><div><div class="kicker">Open now</div><h2>Latest challenges.</h2></div><a class="btn" href="#/marketplace">View all <span class="arrow">→</span></a></div>
      <div class="grid">${featured.length ? featured.map((c) => challengeCard(c, ctx.wallet)) : html`<div class="empty"><h3>No open challenges yet</h3><p>Be the first to publish one.</p><button class="btn btn-primary" data-action="publish">Publish a challenge</button></div>`}</div>
    </section>
  </div>`;
}
