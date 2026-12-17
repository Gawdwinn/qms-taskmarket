import { html } from "./utils-dom.js";
import { fmtDay } from "./utils-format.js";
import { clientStats, solverStats, rewardLabel, STATUS, submissionCount } from "./state-store.js";
import { tile, statusBadge, sourceBadge, subBadge } from "./components-cards.js";

export function renderDashboard(ctx, tab) {
  return html`<div class="wrap">
    <div class="page-head">
      <div><div class="kicker">Dashboard</div><h1>${tab === "client" ? "Your challenges." : "Your solutions."}</h1>
        <p>${ctx.wallet ? "Showing on-chain records for your connected wallet, plus local records from this browser." : "Showing records stored in this browser. Connect a wallet to include your on-chain activity."}</p></div>
      <div class="tabs" role="tablist" aria-label="Dashboard view">
        <button role="tab" data-action="dash-tab" data-tab="client" aria-selected="${tab === "client"}">Client</button>
        <button role="tab" data-action="dash-tab" data-tab="solver" aria-selected="${tab === "solver"}">Solver</button>
      </div>
    </div>
    ${tab === "client" ? client(ctx) : solver(ctx)}
  </div>`;
}

function client(ctx) {
  const s = clientStats(ctx.wallet);
  return html`<div class="stat-grid">
      ${tile(s.total, "Challenges")}${tile(s.open, "Open")}${tile(s.inProgress, "In progress")}
      ${tile(s.completed, "Completed")}${tile(s.submissions, "Solutions received")}${tile(s.accepted, "Accepted")}
    </div>
    <div class="list">${s.mine.length ? s.mine.map((c) => html`<div class="row">
      <div><h4>${c.title}</h4>
        <div class="sub">${sourceBadge(c)}${statusBadge(c.status)}<span class="reward">${rewardLabel(c)}</span><span><b>${submissionCount(c.key)}</b> solutions</span><span>${c.category}</span></div></div>
      <div class="actions">
        <button class="btn btn-sm" data-action="view-solutions" data-key="${c.key}">Review solutions</button>
        ${c.source === "local" ? html`<button class="btn btn-sm" data-action="edit" data-key="${c.key}">Edit</button><button class="btn btn-sm btn-danger" data-action="delete" data-key="${c.key}">Delete</button>`
          : c.status === STATUS.OPEN || c.status === STATUS.IN_PROGRESS ? html`<button class="btn btn-sm btn-danger" data-action="cancel-chain" data-key="${c.key}">Cancel &amp; refund</button>` : ""}
      </div></div>`)
      : html`<div class="empty"><h3>You haven't published a challenge yet</h3><p>Describe an optimization problem and let solvers propose approaches.</p><button class="btn btn-primary" data-action="publish">Publish a challenge</button></div>`}</div>`;
}

function solver(ctx) {
  const s = solverStats(ctx.wallet);
  return html`<div class="stat-grid">
      ${tile(s.available, "Available challenges")}${tile(s.submitted, "Submitted")}${tile(s.pending, "Pending / shortlisted")}
      ${tile(s.accepted, "Accepted")}${tile(s.rejected, "Rejected")}${tile(s.completed, "Challenges won")}
    </div>
    <div class="list">${s.mySubs.length ? s.mySubs.slice().sort((a, b) => b.submittedAt - a.submittedAt).map((sub) => {
      const c = s.challengeOf.get(sub.challengeKey);
      return html`<div class="row">
        <div><h4>${c ? c.title : "Deleted challenge"}</h4>
          <div class="sub">${c ? sourceBadge(c) : ""}${subBadge(sub.status)}${c ? html`<span class="reward">${rewardLabel(c)}</span>` : ""}<span>Submitted ${fmtDay(sub.submittedAt)}</span></div></div>
        <div class="actions">${c ? html`<button class="btn btn-sm" data-action="view-solutions" data-key="${c.key}">Open</button>` : ""}</div></div>`;
    })
      : html`<div class="empty"><h3>No submissions yet</h3><p>Find a challenge that fits your skills and submit an approach.</p><a class="btn btn-primary" href="#/marketplace">Browse challenges</a></div>`}</div>`;
}
