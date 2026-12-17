import { html } from "./utils-dom.js";
import { CATEGORIES } from "./config.js";
import { selectField } from "./components-select.js";
import { challengeCard } from "./components-cards.js";
import { getAllChallenges, queryChallenges, submissionCount } from "./state-store.js";

const STATUSES = [{ value: "all", label: "All statuses" }, "Open", "In Progress", "Completed", "Cancelled"];
const SORTS = [
  { value: "newest", label: "Newest" }, { value: "oldest", label: "Oldest" }, { value: "reward", label: "Highest reward" },
  { value: "submissions", label: "Most solutions" }, { value: "deadline", label: "Deadline soonest" },
];
const REWARDS = [{ value: "all", label: "Any reward" }, { value: "with", label: "Has a reward" }, { value: "escrowed", label: "Escrowed on-chain" }];

/** Banner explaining which data source is active. */
export function modeBanner(ctx) {
  const { chain } = ctx;
  if (chain.status === "error")
    return html`<div class="mode-banner err" role="alert"><span>⚠</span><div><b>Couldn't read the contract.</b> ${chain.error} Showing local challenges only. <a href="#/network">Check network settings</a>.</div></div>`;
  if (!chain.address)
    return html`<div class="mode-banner"><span>ⓘ</span><div><b>Local prototype mode.</b> Challenges are stored in this browser only. Point the app at a deployed contract on the <a href="#/network">Network page</a> to publish on QMS Testnet.</div></div>`;
  return html`<div class="mode-banner ok"><span>⛓</span><div><b>Connected to QMS Testnet.</b> Showing contract <code>${chain.address.slice(0, 8)}…${chain.address.slice(-4)}</code> alongside any local challenges.</div></div>`;
}

export function renderMarketplace(ctx, f) {
  return html`<div class="wrap">
    <div class="page-head">
      <div><div class="kicker">Explore opportunities</div><h1>Open challenges.</h1><p>Search problems, filter by status and reward, and submit an approach worth considering.</p></div>
      <button class="btn btn-primary" data-action="publish">+ Publish a challenge</button>
    </div>
    <div id="modeBanner">${modeBanner(ctx)}</div>
    <div class="toolbar" id="toolbar">
      <div class="search"><input id="searchBox" type="search" placeholder="Search titles and descriptions…" value="${f.search}" aria-label="Search challenges" autocomplete="off" /></div>
      <div class="toolbar-row">
        ${selectField({ name: "category", label: "Category", ariaLabel: "Filter by category", options: [{ value: "all", label: "All" }, ...CATEGORIES], value: f.category })}
        ${selectField({ name: "status", label: "Status", ariaLabel: "Filter by status", options: STATUSES, value: f.status })}
        ${selectField({ name: "reward", label: "Reward", ariaLabel: "Filter by reward", options: REWARDS, value: f.reward })}
        ${selectField({ name: "sort", label: "Sort", ariaLabel: "Sort challenges", options: SORTS, value: f.sort })}
      </div>
      <button type="button" class="toggle-chip" id="hasSubs" aria-pressed="${f.hasSubmissions}">Only challenges with solutions</button>
    </div>
    <div id="results">${renderResults(ctx, f)}</div>
  </div>`;
}

export function renderResults(ctx, f) {
  if (ctx.chain.status === "loading" && !getAllChallenges().length)
    return html`<div class="grid">${[1, 2, 3].map(() => html`<div class="skeleton"></div>`)}</div>`;
  const list = queryChallenges(getAllChallenges(), f, submissionCount);
  const filtered = f.search || f.category !== "all" || f.status !== "all" || f.reward !== "all" || f.hasSubmissions;
  return html`<div class="result-meta"><span>${list.length} ${list.length === 1 ? "challenge" : "challenges"}${ctx.chain.status === "loading" ? " · syncing with QMS Testnet…" : ""}</span>
      ${ctx.chain.address ? html`<button class="btn btn-sm" data-action="refresh-chain">↻ Refresh from chain</button>` : ""}</div>
    <div class="grid">${list.length ? list.map((c) => challengeCard(c, ctx.wallet))
      : html`<div class="empty"><h3>${filtered ? "No challenges match your filters" : "No challenges yet"}</h3>
          <p>${filtered ? "Try a different search or clear the filters." : "Publish the first optimization challenge."}</p>
          ${filtered ? html`<button class="btn" data-action="reset-filters">Clear filters</button>` : html`<button class="btn btn-primary" data-action="publish">Publish a challenge</button>`}</div>`}</div>`;
}
