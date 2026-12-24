import { html } from "./utils-dom.js";
import { QMS_TESTNET } from "./config.js";
import { getAllChallenges, getAllSubmissions, STATUS } from "./state-store.js";
import { formatUnits } from "./utils-format.js";
import { challengeCard } from "./components-cards.js";

export function renderHome(ctx) {
  // numbers come only from records read off the contract; shown as dashes until a contract is set and loaded
  const onchain = getAllChallenges().filter((c) => c.source === "chain");
  const done = onchain.filter((c) => c.status === STATUS.COMPLETED);
  const paid = done.reduce((t, c) => t + BigInt(c.rewardWei || "0"), 0n);
  const wallets = new Set([...onchain.map((c) => c.creator), ...getAllSubmissions().filter((x) => x.source === "chain").map((x) => x.solver)].map((a) => String(a).toLowerCase()));
  const has = !!ctx.chain?.address && onchain.length > 0;
  const paidTxt = Number(formatUnits(paid.toString())).toLocaleString(undefined, { maximumFractionDigits: 4 });
  const featured = getAllChallenges().filter((c) => c.status === STATUS.OPEN).slice(0, 3);
  return html`<div class="wrap">
    <section class="hero">
      <div class="hero-text">
        <h1>Turn complex problems into <span class="grad">better outcomes.</span></h1>
        <p class="lead">Publish an optimization challenge, compare the approaches solvers propose, and settle the reward through an escrow contract on QMS Testnet.</p>
        <div class="hero-cta">
          <button class="btn btn-primary btn-lg" data-action="publish">Publish a challenge <span class="arrow">↗</span></button>
          <a class="btn btn-lg" href="#/marketplace">Explore marketplace <span class="arrow">→</span></a>
        </div>
      </div>
      <figure class="land">
        <canvas id="landscape" role="img" aria-label="Decorative animation: solvers descending a cost landscape"></canvas>
        <figcaption>Illustration: solvers descending a random cost landscape.</figcaption>
      </figure>
    </section>

    <div class="status-strip" aria-label="Live QMS Testnet status">
      <span><i class="dot wait" data-bind="dot"></i>QMS Testnet</span>
      <span>Block <b data-bind="block">—</b></span>
      <span>RPC <b data-bind="latency">—</b></span>
      <span>Chain <b>${QMS_TESTNET.chainId}</b></span>
    </div>
    <div class="status-strip activity" aria-label="Activity read from the contract">
      <span><em>On the contract</em></span>
      <span>Challenges <b>${has ? onchain.length : "—"}</b></span>
      <span>Completed <b>${has ? done.length : "—"}</b></span>
      <span>Paid out <b>${has ? paidTxt + " QMS" : "—"}</b></span>
      <span>Wallets <b>${has ? wallets.size : "—"}</b></span>
    </div>

    <section class="section">
      <div class="sec-head"><div><div class="kicker">Lifecycle</div><h2>Publish. Compare. Settle.</h2></div></div>
      <ol class="flow">
        <li><span class="flow-dot"></span><b>Open</b><small>Client publishes the challenge, optionally locking the reward in escrow.</small></li>
        <li><span class="flow-dot"></span><b>In Progress</b><small>Solvers submit approaches; the client shortlists the promising ones.</small></li>
        <li><span class="flow-dot"></span><b>Completed</b><small>The client accepts one solution; escrow pays the solver directly.</small></li>
      </ol>
      <ol class="steps">
        <li><span>01</span><div><h3>Clients publish</h3><p>Describe the objective, data and constraints. Lock the reward so solvers know it is real.</p></div></li>
        <li><span>02</span><div><h3>Solvers propose</h3><p>Browse open challenges and submit an approach with notes and a link to your work.</p></div></li>
        <li><span>03</span><div><h3>Rewards release</h3><p>Shortlist, then accept the best solution. The contract pays the solver.</p></div></li>
      </ol>
    </section>

    <section class="section">
      <div class="sec-head"><div><div class="kicker">Honest by design</div><h2>Every record says where it lives.</h2></div></div>
      <div class="compare">
        <div class="compare-col"><span class="tag">Local</span><h3>Stored in your browser</h3><p>Nothing is sent anywhere. Good for trying the flow. Never presented as a blockchain transaction.</p></div>
        <div class="compare-col on"><span class="tag">⛓ On-chain</span><h3>Read from the contract</h3><p>Created through your wallet on QMS Testnet and verifiable on the explorer.</p></div>
      </div>
      <a class="btn" href="#/network" style="margin-top:18px">See what's live <span class="arrow">→</span></a>
    </section>

    <section class="section">
      <div class="sec-head"><div><div class="kicker">Open now</div><h2>Latest challenges.</h2></div><a class="btn" href="#/marketplace">View all <span class="arrow">→</span></a></div>
      <div class="grid">${featured.length ? featured.map((c) => challengeCard(c, ctx.wallet)) : html`<div class="empty"><h3>No open challenges yet</h3><p>Be the first to publish one.</p><button class="btn btn-primary" data-action="publish">Publish a challenge</button></div>`}</div>
    </section>

    <section class="section">
      <div class="sec-head"><div><div class="kicker">Use cases</div><h2>Problems worth solving.</h2></div><p>From a family food budget to a delivery route. If it has a best answer, it fits.</p></div>
      <div class="cases">
        <div class="case"><span class="ico">₦</span><h3>Budgets</h3><p>Stretch a weekly food or ad budget as far as it will go.</p></div>
        <div class="case"><span class="ico">⇄</span><h3>Routes</h3><p>Plan the shortest way to reach every stop.</p></div>
        <div class="case"><span class="ico">▦</span><h3>Schedules</h3><p>Fit classes, shifts or deliveries into the time you have.</p></div>
        <div class="case"><span class="ico">✦</span><h3>Ideas</h3><p>Get several good options and pick your favourite.</p></div>
      </div>
    </section>

    <section class="section">
      <div class="sec-head"><div><div class="kicker">Questions</div><h2>Good to know.</h2></div></div>
      <div class="faq">
        <details><summary>Do I need a wallet?</summary><p>Only for on-chain challenges. A Local challenge works without one and stays in your browser.</p></details>
        <details><summary>What does it cost?</summary><p>Reading is free. Publishing on-chain costs a little test QMS for gas, and escrow rewards are locked in the contract until you accept a solution or cancel.</p></details>
        <details><summary>Is the money real?</summary><p>No. Everything runs on QMS Testnet, so the tokens have no real value. Use a fresh wallet and never share your recovery phrase.</p></details>
        <details><summary>Who picks the winner?</summary><p>The client who published the challenge. They shortlist, then accept one solution and the contract pays that solver.</p></details>
        <details><summary>Is it audited?</summary><p>No. TaskMarket is an independent testnet prototype and has not been audited.</p></details>
      </div>
    </section>

    <section class="section">
      <div class="cta">
        <h2>Have a problem to solve?</h2>
        <p>Publish a challenge in a minute, or pick one and send your solution.</p>
        <div class="hero-cta"><button class="btn btn-primary btn-lg" data-action="publish">Publish a challenge <span class="arrow">↗</span></button><a class="btn btn-lg" href="#/marketplace">Browse challenges</a></div>
      </div>
    </section>
  </div>`;
}
