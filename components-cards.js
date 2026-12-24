import { html } from "./utils-dom.js";
import { shortAddr, fmtDay, timeAgo } from "./utils-format.js";
import { STATUS, rewardLabel, isMyChallenge, submissionCount, isEscrowed } from "./state-store.js";

const STATUS_CLASS = { [STATUS.OPEN]: "open", [STATUS.IN_PROGRESS]: "progress", [STATUS.COMPLETED]: "done", [STATUS.CANCELLED]: "cancelled" };

export const statusBadge = (s) => html`<span class="badge ${STATUS_CLASS[s] || ""}">${s === STATUS.COMPLETED ? "✓ " : ""}${s}</span>`;

export const sourceBadge = (c) =>
  c.sample ? html`<span class="badge sample" title="Example data seeded on first run. Delete it any time.">Sample</span>`
  : c.source === "chain" ? html`<span class="badge chain" title="Read from the TaskMarketplace contract on QMS Testnet">⛓ On-chain</span>`
  : html`<span class="badge localsrc" title="Stored only in this browser. Not a blockchain record.">Local</span>`;

export const subBadge = (status) => html`<span class="badge ${status}">${{ pending: "Pending", shortlisted: "Shortlisted", rejected: "Rejected", accepted: "✓ Accepted" }[status] || status}</span>`;

export function deadlineLabel(c) {
  if (!c.deadline) return "No deadline";
  const passed = Date.parse(`${c.deadline}T23:59:59`) < Date.now();
  return `${passed ? "Ended" : "Due"} ${fmtDay(c.deadline + "T12:00:00")}`;
}

export const canSubmit = (c, wallet) =>
  (c.status === STATUS.OPEN || c.status === STATUS.IN_PROGRESS) &&
  !(c.source === "chain" && isMyChallenge(c, wallet)) &&
  !(c.source === "chain" && c.deadlineTs && c.deadlineTs * 1000 < Date.now());

/** One marketplace card. `wallet` is the connected address or "". */
export function challengeCard(c, wallet) {
  const n = submissionCount(c.key);
  const mine = isMyChallenge(c, wallet);
  return html`<article class="task-card" data-action="details" data-key="${c.key}" tabindex="0" aria-label="Open details: ${c.title}">
    <div class="task-top">
      <span class="task-category">${c.category}</span>
      <span style="display:flex;gap:6px;flex-wrap:wrap">${sourceBadge(c)}${c.status === STATUS.OPEN ? "" : statusBadge(c.status)}</span>
    </div>
    <h3>${c.title}</h3>
    <p class="desc">${c.description}</p>
    <div class="meta">
      <span class="reward">${rewardLabel(c)}${isEscrowed(c) ? html` <span title="Locked in the contract">🔒</span>` : ""}</span>
      <span>${deadlineLabel(c)}</span>
      <span><b>${n}</b> ${n === 1 ? "solution" : "solutions"}</span>
    </div>
    <div class="task-actions">
      ${canSubmit(c, wallet) ? html`<button class="btn btn-sm btn-primary" data-action="submit-solution" data-key="${c.key}">Submit solution</button>` : ""}
      <button class="btn btn-sm" data-action="view-solutions" data-key="${c.key}">${mine ? "Review" : "View"} solutions (${n})</button>
    </div>
  </article>`;
}

export const tile = (value, label) => html`<div class="tile"><b>${value}</b><span>${label}</span></div>`;

export function whoLabel(item, wallet, kind = "solver") {
  if (item.source === "local") return "You (this browser)";
  const addr = item[kind];
  return wallet && addr.toLowerCase() === wallet.toLowerCase() ? `You (${shortAddr(addr)})` : shortAddr(addr);
}

export { timeAgo };
